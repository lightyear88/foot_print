# 更新日志

本文件记录履痕 TrailMark 的所有重要变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

维护规则写在 [AGENTS.md](AGENTS.md) 的「更新日志规则」一节。要点：

- **每次改动都要写**。没有写进本文件的改动，视为没做完。
- 未发布的改动写在 `[Unreleased]` 下，按 `新增 / 变更 / 修复 / 文档 / 工程 / 部署 / 移除` 分类。
- 发布时运行 `powershell -File scripts/release.ps1 -Version x.y.z`，它会保留历史、生成版本小节、
  同步 `VERSION`、`frontend/package.json`、`backend-java/pom.xml`，并可选打 tag。
- 只写**人话**：这一版多了什么、变了什么、修了什么。不要粘贴 commit 列表。

## [Unreleased]

### 新增

- **管理后台可直接新建账号**，并把某个账号的全部足迹、照片与行政区「复制」或「转移」到另一个账号。
  复制模式会连照片文件一起复制成新文件名，两边各自删除互不影响；转移模式改挂归属，源账号不再保留。
- 足迹接口新增同源行政区边界代理 `GET /api/geo/{adcode}`，进程内缓存 + 浏览器 7 天缓存。

### 变更

- 「添加 / 编辑足迹」弹窗重做为紧凑布局：420px 宽、定位卡、10 个紧凑分类方块、两行描述，
  新增 `Dialog` 的 `compact` 变体；标题改为「记下这一站 / 编辑足迹」。

### 修复

- **省 / 市 / 区县图层完全不渲染**：浏览器直连 DataV 边界接口返回 403，导致整层 GeoJSON 拿不到。
  改为后端代理拉取后恢复正常（省级 35、市级 198、区县 489 个多边形）。
- 行政区命中判断只检查第一个多边形，沿海岛屿 / 多段边界的标记可能漏判；改为遍历全部环。
- 管理页「总足迹」一直显示 0：它读的是从未写入的 `regions` 表，改为按足迹去重统计覆盖行政区
  （省 + 市），指标更名为「覆盖行政区」。
- **生产 jar 会把开发机的 `application-local.yml` 打进去**，导致线上读取本机数据库密码、
  用 `root` 连库失败。新增 `-Prelease` 打包配置，发布包不再包含本地配置文件。
- `deploy/release.sh` 安装 nginx / systemd 配置时用错函数参数，导致配置没有真正落盘。

### 工程

- `deploy/release.sh`：发布目录对 nginx 可读，首次部署时能正确处理空的 `current` 目录。
- `deploy/server-bootstrap.sh`：补写 `SPRING_DATASOURCE_*`，`releases/` 权限改为可穿越。
- 发布流程固定用 `-Prelease` 打包，文档与 `run.ps1` 同步。

### 计划

- 补齐 `operation_logs` 写入逻辑（AOP 切面）
- CSV 导出加 UTF-8 BOM，修 Excel 中文乱码
- 线上 HTTPS（需要域名或改用 443 路径前缀）

## [0.2.0] - 2026-11-30

界面整体重构（设计系统 + 地图 / 时间轴 / 统计三页重做），并补上工程化与线上部署。

### 新增

- **设计系统**：中性表面 + 单一靛蓝主色的视觉 token、动效 token（160 / 220 / 280ms、40ms 错峰），
  全部集中在 `frontend/src/index.css`，Tailwind 主题与之映射。
- **基础组件**：`components/ui/` 下的 Button、Field、Feedback（骨架 / 空态 / 错误态）、Dialog、
  Toasts，弹窗带焦点隔离与返回。
- **地图首页重做**：地图铺满内容区，`AtlasHeader` 悬浮概览（记录 / 省份 / 城市，可拖拽调宽、
  方向键微调、双击复位），`AtlasMapBar` 右侧操作区（搜索 / 筛选 / 地图设置互斥），
  `AtlasJournal` 最近足迹抽屉（按需加载缩略图）。
- **聚合标记四种样式**：图钉 / 叠片 / 六角 / 圆章，可在设置里预览即选即换，选择记在本机；
  分组与配色逻辑在 `lib/cluster-style.ts`。
- **时间轴重做**：旅程概览（真实日期范围与照片数）、月份预览、真实照片、年份直达，
  保留 S 形流水轨道与三级折叠。
- **统计页重做**：月度节奏为主图，分类构成、年度分布、省份 / 城市分层呈现，补充日期完整度说明。
- **界面回归脚本**：`npm run test:ui`（18 组隔离场景）、`test:ui:existing`（四组细节回归）、
  `test:ui:live`（真实服务只读 8 组），fixture 只存在于测试脚本。
- **一键启动**：`start.cmd` / `start.ps1` 后台启动前后端，支持 `status` / `stop` / `restart`，
  只停止自己记录且身份匹配的进程。
- **文档**：`docs/design-system.md`（界面与动效规范）、`docs/ui-review.md`（逐页复盘与验证记录）。

### 变更

- 布局从「页头 + 常驻右栏」改为全屏地图 + 悬浮层；侧边栏按「足迹 / 我的」分组并支持折叠。
- 统一交互反馈：提交期间禁用、危险操作确认、失败留在当前弹窗可重试、错误态不再伪装成空数据。
- 动效收敛：移除常驻流动、呼吸、弹跳与长入场，支持 `prefers-reduced-motion`；
  图表统一无回弹缓动。
- 登录 / 注册 / 个人中心 / 导入导出 / 系统管理统一改用新组件与状态。

### 修复

- 请求失败时页面显示为空列表或 0 的问题。
- 地图省界资源晚到后仍用旧足迹快照渲染的问题。
- 侧边栏折叠后按钮停在旧坐标、被面板压住的问题（折叠态改为模块级共享 store）。
- 时间轴展开卡片后曲线未重新贴合锚点的问题。

### 文档

- 重写 README 的功能、技术栈、结构、API、测试与已知问题章节，补充协作与更新日志入口。
- 新增 `AGENTS.md`：任何 AI / 新同学接手时的必读顺序、工作流、验证矩阵与提交规范。
- 新增 `docs/pitfalls.md`：语言、框架、坐标、布局踩过的坑。
- 新增 `docs/deployment.md` 与 `deploy/`：服务器目录约定、systemd、nginx、发布与回滚。

### 工程

- 新增 `VERSION`、`CHANGELOG.md` 与 `scripts/release.ps1`，把版本号与更新日志纳入流程。
- 新增 `scripts/verify.ps1`，一条命令跑类型检查、构建与后端测试。
- 清理仓库：删除临时日志、`.DS_Store`、构建缓存；补全 `.gitignore`；刷新 README 截图。

### 部署

- 首次部署到阿里云 Ubuntu 24.04：OpenJDK 21 + MySQL 8 + nginx（8080 反代）+ systemd，
  与同机诗词应用完全隔离（独立用户、独立库、独立端口、独立站点配置）。
- 迁移开发机数据到线上：62 条足迹、1 张照片、1 个账号、4 项系统配置；配置高德 Key 后
  地点搜索恢复可用。
- 服务器侧脚本：一次性初始化、原子切换发布目录、健康检查失败自动回滚。

## [0.1.0] - 2026-10-04

首个完整版本：Java 后端重写完成，前后端可独立构建部署。

### 新增

- **后端**：Spring Boot 3.5 + Spring Security + MyBatis-Plus + MySQL 8，JWT（HS256）认证，
  8 个业务控制器 + 健康检查，统一 `snake_case` 响应与 `{"detail": ...}` 错误格式。
- **前端**：React 18 + TypeScript 5 + Vite 6 + Tailwind 3，Leaflet 地图、ECharts 图表。
- **功能**：足迹标记 CRUD、照片上传与封面、三级行政区着色、高德 POI 搜索（带缓存）、
  时间轴、统计、个人中心、管理员面板、GeoJSON / KML / GPX 导入导出。
- **数据**：MySQL 建表脚本、Python 版 48 条存量数据、分类调整迁移脚本。
- **测试**：坐标转换一致性、JSON 字段契约、照片路径穿越防护，全接口冒烟脚本。
- **归档**：原 FastAPI + SQLite 实现移入 `legacy/backend-python/`，只读对照。
