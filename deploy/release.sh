#!/usr/bin/env bash
# 履痕 TrailMark —— 服务器发布 / 回滚
#
# 用法（在服务器上，root）：
#   bash release.sh /root/trailmark-release.tar.gz
#   bash release.sh /root/release-dir          # 目录里需有 footprint-backend.jar 与 frontend/
#   bash release.sh --rollback                 # 切回上一个 release 并重启
#
# 做的事：解包到 /opt/trailmark/releases/<时间戳> → 原子切换 current 符号链接 →
# 首次补齐 systemd / nginx 配置 → 重启服务 → 健康检查。失败自动回滚。
set -euo pipefail

APP_USER="trailmark"
APP_ROOT="/opt/trailmark"
RELEASES="$APP_ROOT/releases"
CURRENT="$APP_ROOT/current"
ENV_FILE="/etc/trailmark/trailmark.env"
HEALTH_URL="http://127.0.0.1:8000/api/health"
SITE_NAME="trailmark"

log()  { printf '\n\033[1;32m== %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mxx %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "请用 root 执行"

# ---------- 回滚 ----------
if [ "${1:-}" = "--rollback" ]; then
    log "回滚到上一个 release"
    prev="$(readlink -f "$CURRENT.previous" 2>/dev/null || true)"
    [ -n "$prev" ] && [ -d "$prev" ] || die "没有可回滚的版本（找不到 $CURRENT.previous）"
    ln -sfn "$prev" "$CURRENT"
    systemctl restart "$SITE_NAME"
    sleep 3
    curl -fsS "$HEALTH_URL" >/dev/null && echo "rolled back to $prev" || die "回滚后健康检查仍失败"
    exit 0
fi

PKG="${1:-}"
[ -n "$PKG" ] || die "用法：bash release.sh <发布包.tar.gz|目录>  或  bash release.sh --rollback"

# ---------- 准备发布目录 ----------
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$RELEASES/$STAMP"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

log "准备 $TARGET"
install -d -m 0750 -o "$APP_USER" -g "$APP_USER" "$TARGET"

if [ -d "$PKG" ]; then
    cp -a "$PKG/." "$TARGET/"
elif [ -f "$PKG" ]; then
    tar -xzf "$PKG" -C "$TARGET"
else
    die "找不到发布包：$PKG"
fi

# 包内可能多一层目录（trailmark-release/...），把它拍平
if [ ! -f "$TARGET/footprint-backend.jar" ]; then
    inner="$(find "$TARGET" -maxdepth 2 -name footprint-backend.jar -printf '%h\n' | head -1)"
    [ -n "$inner" ] || die "发布包里没有 footprint-backend.jar"
    if [ "$inner" != "$TARGET" ]; then
        shopt -s dotglob
        mv "$inner"/* "$TARGET/"
        shopt -u dotglob
        rmdir "$inner" || true
    fi
fi
[ -f "$TARGET/footprint-backend.jar" ] || die "缺少 footprint-backend.jar"
[ -d "$TARGET/frontend" ] || die "缺少 frontend/（前端构建产物）"
chown -R "$APP_USER:$APP_USER" "$TARGET"

# nginx 以 www-data 身份读取前端产物，releases 这一层必须可穿越
chmod 0755 "$RELEASES" "$TARGET"
if [ -d "$TARGET/frontend" ]; then
    chmod -R a+rX "$TARGET/frontend"
fi

# ---------- 首次补齐配置 ----------
install_conf() {
    local src="$1" dest="$2"
    [ -f "$src" ] || return 0
    if [ -f "$dest" ] && cmp -s "$src" "$dest"; then
        echo "unchanged: $dest"
    else
        install -m 0644 "$src" "$dest"
        echo "installed: $dest"
        return 1
    fi
}

log "nginx 与 systemd 配置"
if [ -d "$TARGET/deploy" ]; then
    cp -a "$TARGET/deploy" "$WORK/deploy"
fi
nginx_changed=0
if [ -f "$WORK/deploy/nginx-trailmark-proxy.conf" ]; then
    install_conf "$WORK/deploy/nginx-trailmark-proxy.conf" "/etc/nginx/snippets/trailmark-proxy.conf" || nginx_changed=1
fi
if [ -f "$WORK/deploy/nginx-trailmark.conf" ]; then
    install_conf "$WORK/deploy/nginx-trailmark.conf" "/etc/nginx/sites-available/trailmark" || nginx_changed=1
    [ -L "/etc/nginx/sites-enabled/trailmark" ] || ln -s /etc/nginx/sites-available/trailmark /etc/nginx/sites-enabled/trailmark
fi
if [ "$nginx_changed" -eq 1 ]; then
    nginx -t || die "nginx 配置校验失败，未 reload"
    systemctl reload nginx
    echo "nginx reloaded"
fi

unit_changed=0
if [ -f "$WORK/deploy/trailmark.service" ]; then
    install_conf "$WORK/deploy/trailmark.service" "/etc/systemd/system/trailmark.service" || unit_changed=1
fi
[ "$unit_changed" -eq 1 ] && systemctl daemon-reload
systemctl enable "$SITE_NAME" >/dev/null 2>&1 || true

# ---------- 切换符号链接（原子） ----------
# 首次部署时 bootstrap 会建一个空的 current 目录；换成符号链接前先移开
if [ -d "$CURRENT" ] && [ ! -L "$CURRENT" ]; then
    if rmdir "$CURRENT" 2>/dev/null; then
        echo "removed empty bootstrap dir: $CURRENT"
    else
        die "$CURRENT 是非空的真实目录，请先备份并移走，再重新发布"
    fi
fi

PREV="$(readlink -f "$CURRENT" 2>/dev/null || true)"
if [ -n "$PREV" ] && [ -d "$PREV" ]; then
    ln -sfn "$PREV" "$CURRENT.previous"
fi

log "切换 current -> $TARGET"
ln -sfn "$TARGET" "$CURRENT.next"
mv -Tf "$CURRENT.next" "$CURRENT"

# ---------- 重启与健康检查 ----------
log "重启 $SITE_NAME"
systemctl restart "$SITE_NAME"

for i in $(seq 1 40); do
    if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
        echo "backend ready after ${i}s"
        break
    fi
    if ! systemctl is-active --quiet "$SITE_NAME"; then
        warn "服务已退出，最近日志："
        journalctl -u "$SITE_NAME" -n 40 --no-pager || true
        break
    fi
    sleep 1
done

if ! curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
    warn "健康检查失败，自动回滚"
    if [ -n "$PREV" ] && [ -d "$PREV" ]; then
        ln -sfn "$PREV" "$CURRENT"
        systemctl restart "$SITE_NAME"
        sleep 3
    fi
    die "发布失败，已回滚到 ${PREV:-无}"
fi

# ---------- 对外入口检查 ----------
log "对外检查 http://127.0.0.1:8080"
if curl -fsS -o /dev/null -H 'Host: localhost' "http://127.0.0.1:8080/" ; then
    echo "nginx 8080 ok"
else
    warn "nginx 8080 未返回 200，请检查 sites-enabled/trailmark 与安全组"
fi

log "完成：$TARGET"
echo "  健康：$(curl -fsS "$HEALTH_URL")"
echo "  诗词应用（应保持 active）：$(systemctl is-active shiwen || true)"
