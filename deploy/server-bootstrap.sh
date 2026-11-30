#!/usr/bin/env bash
# 履痕 TrailMark —— 服务器一次性初始化
#
# 用法（在服务器上，root）：
#   bash server-bootstrap.sh
#
# 幂等：可以重复执行。只创建/补齐履痕自己的用户、目录、数据库与 MySQL 低内存配置，
# 不触碰同机的诗词应用（shiwen.service / /opt/shiwen / sites-available/shiwen）。
set -euo pipefail

APP_USER="trailmark"
APP_ROOT="/opt/trailmark"
ENV_DIR="/etc/trailmark"
ENV_FILE="$ENV_DIR/trailmark.env"
DB_NAME="footprint"
DB_USER="trailmark"

log() { printf '\n\033[1;32m== %s\033[0m\n' "$*"; }

# ---------- 1. 运行用户与目录 ----------
log "运行用户与目录"
if ! id "$APP_USER" >/dev/null 2>&1; then
    useradd --system --home "$APP_ROOT" --shell /usr/sbin/nologin "$APP_USER"
    echo "created user $APP_USER"
else
    echo "user $APP_USER already exists"
fi

install -d -m 0755 -o "$APP_USER" -g "$APP_USER" "$APP_ROOT"
install -d -m 0750 -o "$APP_USER" -g "$APP_USER" "$APP_ROOT/current"
install -d -m 0755 -o "$APP_USER" -g "$APP_USER" "$APP_ROOT/releases"
install -d -m 0750 -o "$APP_USER" -g "$APP_USER" "$APP_ROOT/uploads"
install -d -m 0750 -o "$APP_USER" -g "$APP_USER" "$APP_ROOT/uploads/photos"
install -d -m 0750 -o "$APP_USER" -g "$APP_USER" "$APP_ROOT/logs"
install -d -m 0750 -o root -g "$APP_USER" "$ENV_DIR"

# ---------- 2. MySQL 8 低内存配置 ----------
log "MySQL 低内存配置（不改数据目录、不影响其它库）"
cat > /etc/mysql/mysql.conf.d/zz-trailmark.cnf <<'EOF'
# 由履痕部署脚本生成：1.7G 内存的小机器，压住 MySQL 常驻内存
[mysqld]
innodb_buffer_pool_size = 128M
innodb_log_buffer_size  = 16M
max_connections         = 60
performance_schema      = OFF
mysqlx                  = OFF
EOF
systemctl restart mysql
systemctl is-active --quiet mysql && echo "mysql restarted"

# ---------- 3. 数据库与账号 ----------
log "数据库与账号"
if [ -f /root/.trailmark-dbpass ]; then
    DB_PASS="$(cat /root/.trailmark-dbpass)"
else
    DB_PASS="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)"
    printf '%s' "$DB_PASS" > /root/.trailmark-dbpass
    chmod 600 /root/.trailmark-dbpass
fi

mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL
echo "database $DB_NAME ready for $DB_USER@127.0.0.1"

# ---------- 4. 环境变量文件 ----------
log "环境变量文件 $ENV_FILE"
if [ -f "$ENV_FILE" ]; then
    echo "already exists, left untouched"
    # 补齐旧版本可能缺少的键（幂等）
    if ! grep -q '^SPRING_DATASOURCE_USERNAME=' "$ENV_FILE"; then
        {
            echo "SPRING_DATASOURCE_USERNAME=$DB_USER"
            echo "SPRING_DATASOURCE_PASSWORD=$DB_PASS"
        } >> "$ENV_FILE"
        echo "appended SPRING_DATASOURCE_* keys"
    fi
else
    SECRET="$(openssl rand -base64 48 | tr -d '\n')"
    cat > "$ENV_FILE" <<EOF
# 履痕 TrailMark 运行配置（root:trailmark 0640，不进仓库）
SERVER_PORT=8000
DB_USERNAME=$DB_USER
DB_PASSWORD=$DB_PASS
# Spring 自己的环境变量优先级最高，即使配置文件里有同名项也会被覆盖
SPRING_DATASOURCE_USERNAME=$DB_USER
SPRING_DATASOURCE_PASSWORD=$DB_PASS
SECRET_KEY=$SECRET
# 高德 Web 服务 Key；留空则地点搜索接口返回 503，其余功能正常
AMAP_KEY=
UPLOAD_DIR=$APP_ROOT/uploads/photos
FRONTEND_DIST=$APP_ROOT/current/frontend
EOF
    chown root:"$APP_USER" "$ENV_FILE"
    chmod 0640 "$ENV_FILE"
    echo "written"
fi

# ---------- 5. systemd 与 nginx ----------
log "检查 systemd / nginx（模板由 release.sh 安装）"
command -v java >/dev/null || { echo "java 未安装：apt-get install -y openjdk-21-jre-headless"; exit 1; }
java -version 2>&1 | head -2

log "完成。下一步：上传发布包后执行 release.sh"
echo "  诗词应用状态（应保持 active）：$(systemctl is-active shiwen || true)"
