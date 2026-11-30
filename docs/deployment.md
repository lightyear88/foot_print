# 部署手册

> 线上环境：阿里云 ECS `47.119.35.43`，Ubuntu 24.04，2 vCPU / 1.7 GB 内存 + 4 GB swap。
> 同机还跑着用户的**诗词 App**，本手册的所有操作都以「不影响它」为前提。
> 流程与边界同样写在 [AGENTS.md](../AGENTS.md#6-部署与服务器)。

---

## 1. 拓扑

```
公网 ──► :8080  nginx（站点 trailmark）
                    ├── /            → /opt/trailmark/current/frontend（静态 SPA）
                    └── /api/…       → 127.0.0.1:8000  trailmark.service（Spring Boot）
                                                        └── MySQL 127.0.0.1:3306/footprint

公网 ──► :80/:443 nginx（站点 shiwen）──► 127.0.0.1:8765 shiwen.service（诗词 App，不要动）
```

## 2. 隔离边界

| 项 | 履痕（可以改） | 诗词 App（不要改） |
|---|---|---|
| systemd | `trailmark.service` | `shiwen.service` |
| 运行用户 | `trailmark` | `shiwen` |
| 代码目录 | `/opt/trailmark` | `/opt/shiwen` |
| 本地端口 | `8000` | `8765` |
| 对外端口 | `8080` | `80` / `443` |
| nginx 站点 | `sites-available/trailmark` | `sites-available/shiwen` |
| 数据库 | `footprint`，用户 `trailmark@127.0.0.1` | 不占 MySQL |

**每次动服务器前后都确认一次**：

```bash
systemctl is-active shiwen        # 必须是 active
curl -fsS -o /dev/null -w '%{http_code}\n' https://47.119.35.43/
```

---

## 3. 目录约定

```
/opt/trailmark/
├── current -> releases/20261130-221500    # 原子切换的符号链接
├── current.previous -> releases/...       # 回滚目标
├── releases/<时间戳>/
│   ├── footprint-backend.jar
│   ├── frontend/                          # 前端构建产物（nginx root 指这里）
│   └── deploy/                            # 本仓库 deploy/ 的快照
├── uploads/photos/                        # 用户上传，唯一需要备份的运行时数据
└── logs/                                  # 后端标准输出（journald 之外的第二份）

/etc/trailmark/trailmark.env               # root:trailmark 0640，不进仓库
/etc/systemd/system/trailmark.service
/etc/nginx/sites-available/trailmark
/etc/nginx/snippets/trailmark-proxy.conf
/root/.trailmark-dbpass                    # 数据库密码原件（0600）
```

---

## 4. 首次初始化（已经做过，重装时参考）

```bash
# 1. 基础软件
apt-get update
apt-get install -y openjdk-21-jre-headless mysql-server

# 2. 用户、目录、数据库、MySQL 低内存配置、环境变量
bash server-bootstrap.sh

# 3. 发布第一版（见下一节）
```

`server-bootstrap.sh` 是幂等的：已存在的用户 / 库 / 环境变量文件不会覆盖。

> ⚠️ `sql/01_schema.sql` 开头会 `DROP TABLE`，**上线后不要再跑它**，
> 否则会清空线上数据。它只在第一次建库时用。

### 4.1 迁移开发机数据（首次上线时做过一次）

```powershell
# 本机导出（数据 only，不动服务器表结构）
$env:MYSQL_PWD = "<本机 MySQL 密码>"
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" -u root `
  --single-transaction --no-create-info --complete-insert --skip-triggers `
  --default-character-set=utf8mb4 footprint > footprint-data.sql
$env:MYSQL_PWD = $null
scp footprint-data.sql root@47.119.35.43:/root/
scp backend-java\uploads\photos\* root@47.119.35.43:/root/photos/
```

```bash
# 服务器：停服 → 清空六张表 → 导入 → 放回照片 → 启动
systemctl stop trailmark
mysql footprint <<'SQL'
SET FOREIGN_KEY_CHECKS=0;
TRUNCATE photos; TRUNCATE operation_logs; TRUNCATE markers;
TRUNCATE regions; TRUNCATE system_config; TRUNCATE users;
SET FOREIGN_KEY_CHECKS=1;
SQL
mysql --default-character-set=utf8mb4 footprint < /root/footprint-data.sql
install -m 0640 -o trailmark -g trailmark /root/photos/* /opt/trailmark/uploads/photos/
systemctl start trailmark
```

导完后核对：`SELECT COUNT(*) FROM footprint.markers;` 应与本机一致（首次迁移为 62 条）。

**内存约束**（机器只有 1.7 GB）：

- MySQL：`innodb_buffer_pool_size=128M`、`performance_schema=OFF`、`mysqlx=OFF`
- JVM：`-Xms128m -Xmx256m -XX:+UseSerialGC`
- 改完用 `free -m` 和 `systemctl status trailmark shiwen` 看实际占用。

---

## 5. 发布

### 5.1 本地打包（Windows）

```powershell
$env:JAVA_HOME='E:\jdk21'
cd E:\wb\task\foot_print

# 版本号与更新日志
powershell -File scripts\release.ps1 -Version 0.2.0 -Tag

# 构建（必须带 -Prelease：排除开发机的 application-local.yml，避免线上用本机库密码）
cd frontend; npm run build; cd ..
& 'E:\maven\apache-maven-3.9.11\bin\mvn.cmd' -B -q -f backend-java\pom.xml clean package -DskipTests -Prelease

# 组装发布包
$stage = 'E:\tmp\trailmark-release'
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path "$stage\frontend","$stage\deploy" | Out-Null
Copy-Item backend-java\target\footprint-backend.jar $stage
Copy-Item frontend\dist\* "$stage\frontend" -Recurse
Copy-Item deploy\* "$stage\deploy" -Recurse
tar -czf E:\tmp\trailmark-release.tar.gz -C $stage .
```

### 5.2 上传并发布（服务器）

```bash
scp /local/trailmark-release.tar.gz root@47.119.35.43:/root/
ssh root@47.119.35.43
bash /opt/trailmark/current/deploy/release.sh /root/trailmark-release.tar.gz
```

第一次没有 `/opt/trailmark/current`，改用任意位置的脚本：

```bash
mkdir -p /root/trailmark-deploy && tar -xzf /root/trailmark-release.tar.gz -C /root/trailmark-deploy
bash /root/trailmark-deploy/deploy/release.sh /root/trailmark-release.tar.gz
```

`release.sh` 会：解包到 `releases/<时间戳>` → 首次安装 systemd / nginx 配置 →
原子切换 `current` → 重启 → 轮询 `/api/health` → 失败自动切回上一版。

### 5.3 回滚

```bash
bash /opt/trailmark/current/deploy/release.sh --rollback
```

只切符号链接并重启，不动数据库。数据库结构变更的回滚要单独准备 SQL。

---

## 6. 日常运维

```bash
systemctl status trailmark --no-pager
journalctl -u trailmark -n 100 --no-pager
tail -f /opt/trailmark/logs/*.log        # 若配置了文件输出

curl -fsS http://127.0.0.1:8000/api/health
curl -fsS http://127.0.0.1:8080/api/health

systemctl restart trailmark
nginx -t && systemctl reload nginx
```

### 数据库备份（建议每天）

```bash
mkdir -p /opt/trailmark/backups
mysqldump --single-transaction --routines --triggers footprint \
  | gzip > /opt/trailmark/backups/footprint-$(date +%F).sql.gz

# 保留 14 天
find /opt/trailmark/backups -name 'footprint-*.sql.gz' -mtime +14 -delete
```

加进 root 的 crontab（**不要动 shiwen 的 cron**）：

```cron
15 3 * * * /usr/bin/mysqldump --single-transaction footprint | gzip > /opt/trailmark/backups/footprint-$(date +\%F).sql.gz
```

### 照片备份

`/opt/trailmark/uploads/photos/` 是唯一不可再生的运行时数据，建议一并同步到对象存储。

---

## 7. 配置项（`/etc/trailmark/trailmark.env`）

| 变量 | 说明 |
|---|---|
| `SERVER_PORT` | 后端监听端口，固定 `8000`（只绑本机由 nginx 转发） |
| `DB_USERNAME` / `DB_PASSWORD` | MySQL 账号，仅 `footprint` 库权限 |
| `SECRET_KEY` | JWT 签名密钥，`openssl rand -base64 48` 生成，**换掉会让所有已登录用户掉线** |
| `AMAP_KEY` | 高德 Web 服务 Key，留空则 `/api/search/places` 返回 503 |
| `UPLOAD_DIR` | 照片目录，`/opt/trailmark/uploads/photos` |
| `FRONTEND_DIST` | 前端产物目录，`/opt/trailmark/current/frontend` |

改完 `systemctl restart trailmark` 生效。

---

## 8. 安全清单

- [x] 数据库只监听 `127.0.0.1`，公网不可达
- [x] 应用端口 8000 只绑本机，对外只经 nginx 8080
- [x] `.env` 权限 0640，`/root/.trailmark-dbpass` 0600
- [x] systemd 沙箱：`ProtectSystem=strict`、`NoNewPrivileges`
- [ ] **改掉默认管理员密码**（`admin@footprint.com / admin123`）
- [ ] 配好 `AMAP_KEY`（不配则地点搜索不可用）
- [ ] 换成 SSH 密钥登录，关闭密码登录
- [ ] 考虑 HTTPS：8080 目前是明文 HTTP，登录令牌与密码在链路上可被嗅探。
      想上 TLS 需要域名（Let's Encrypt 不签发纯 IP 证书），或改成 443 路径前缀方案。
- [ ] 配置 `fail2ban` / 阿里云安全组只放行必要来源

---

## 9. 故障排查

| 现象 | 先看 |
|---|---|
| 8080 打不开 | `ss -lntp \| grep 8080`、`nginx -t`、阿里云安全组是否放行 8080 |
| 502 / 504 | `systemctl status trailmark`、`journalctl -u trailmark -n 50` |
| 登录 500 | 数据库连不上：`mysql -u trailmark -p footprint -e 'select 1'` |
| 页面白屏 | 浏览器控制台；确认 `/opt/trailmark/current/frontend/index.html` 存在 |
| 内存告警 | `free -m`、`ps -o rss,comm -C java`；必要时下调 `-Xmx` 与 `innodb_buffer_pool_size` |
| 诗词 App 异常 | `systemctl status shiwen`、`journalctl -u shiwen -n 50`，并检查 nginx 配置是否误改 |
