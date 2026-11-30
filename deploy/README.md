# deploy —— 服务器部署资产

这里放**服务器侧**真正会用到的东西。完整步骤与边界见 [`../docs/deployment.md`](../docs/deployment.md)。

| 文件 | 用途 | 安装位置 |
|---|---|---|
| `server-bootstrap.sh` | 一次性初始化：用户、目录、数据库、MySQL 低内存配置、环境变量 | 服务器上 `bash server-bootstrap.sh` |
| `release.sh` | 发布 / 回滚：解包、切换 `current`、装配置、重启、健康检查 | 发布包内，服务器上执行 |
| `trailmark.service` | systemd 单元 | `/etc/systemd/system/trailmark.service` |
| `nginx-trailmark.conf` | 8080 独立站点 | `/etc/nginx/sites-available/trailmark` |
| `nginx-trailmark-proxy.conf` | `/api` 反代公共头 | `/etc/nginx/snippets/trailmark-proxy.conf` |

`release.sh` 会从发布包里的 `deploy/` 目录自动安装后四个文件（内容没变则跳过），
所以日常发布只需要上传一个 tar.gz。

## 红线

- 不改 `shiwen.service`、`/opt/shiwen`、`sites-available/shiwen`。
- 不改 nginx 的 80 / 443 站点；履痕只占用 8080。
- 动 nginx 前必须 `nginx -t`，只 `reload` 不 `restart`。
- 发布前后都看一眼 `systemctl is-active shiwen`。
