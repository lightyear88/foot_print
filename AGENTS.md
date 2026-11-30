# AGENTS.md · 接手须知

> 这份文件是给**下一个接手的人或 AI**看的操作手册。开始改代码之前先读完这里，
> 再按下面的顺序读文件。目标是：不需要问任何人，也能安全地改、验证、写日志、提交、发布。

---

## 0. 三条底线

1. **不改契约**：响应字段一律 `snake_case`，错误一律 `{"detail": "..."}`，坐标口径、
   分类 `value`、路由权限、导入导出格式都不能顺手改。见「硬性规则」。
2. **不改别人的服务**：这台服务器上还跑着用户的诗词 App（`shiwen.service`、nginx 的
   `/etc/nginx/sites-available/shiwen`）。履痕只用自己的用户、库、端口、站点文件。
3. **不写没记录的改动**：任何用户可见的变化，都要同步进 [`CHANGELOG.md`](CHANGELOG.md)。

---

## 1. 60 秒认识这个项目

| | |
|---|---|
| 名称 | 履痕 TrailMark（旅途足迹记录与地图可视化） |
| 前端 | React 18 + TypeScript 5 + Vite 6 + Tailwind 3 + Leaflet + ECharts |
| 后端 | Spring Boot 3.5 + Spring Security + MyBatis-Plus 3.5 + MySQL 8，JWT |
| 仓库 | <https://github.com/lightyear88/foot_print> |
| 本地目录 | `E:\wb\task\foot_print`（Windows，开发机） |
| 线上 | <http://47.119.35.43:8080>（阿里云 Ubuntu 24.04，详见 `docs/deployment.md`） |
| 版本 | 根目录 `VERSION`，当前以 `CHANGELOG.md` 顶部为准 |

本地开发环境（这台 Windows 机器已经装好）：

```
JDK 21        E:\jdk21                    （JAVA_HOME 需临时指定）
Maven 3.9.11  E:\maven\apache-maven-3.9.11\bin\mvn.cmd
Node 22+      node / npm（PATH 中）
MySQL 8       本机 3306，库 footprint
```

---

## 2. 开工前必读（按顺序）

1. **本文件**（流程与底线）。
2. [`CHANGELOG.md`](CHANGELOG.md) 顶部的 `[Unreleased]`：现在做到哪、下一步计划什么。
3. [`README.md`](README.md)：功能、目录、API、配置、已知问题。
4. **和你改动相关的那一份**：
   - 界面 / 动效 → [`docs/design-system.md`](docs/design-system.md)
   - 地图 / 时间轴 / 统计的取舍 → [`docs/ui-review.md`](docs/ui-review.md)
   - 服务器 / 发布 → [`docs/deployment.md`](docs/deployment.md)
   - 踩过的坑 → [`docs/pitfalls.md`](docs/pitfalls.md)
5. **代码的单一数据源**（改之前先看一眼，别在组件里另抄一份）：

| 东西 | 唯一来源 |
|---|---|
| 地点分类（10 类，Emoji / 名称 / value / 颜色） | `frontend/src/lib/categories.ts` |
| 左侧停靠列几何 | `frontend/src/lib/dock.ts` |
| 折叠状态共享 store | `frontend/src/hooks/useCollapseState.ts` |
| 设计 token、动效类、Leaflet 皮肤 | `frontend/src/index.css` |
| 全屏地图浮层样式 | `frontend/src/styles/atlas.css` |
| 动效数值（JS） | `frontend/src/lib/motion.ts` |
| 坐标转换 | `backend-java/.../util/CoordTransform.java` |
| 数据库结构 | `backend-java/sql/01_schema.sql` |

---

## 3. 标准工作流

### 3.1 开始前

```powershell
cd E:\wb\task\foot_print
git status                 # 确认工作区干净；有别人的改动先问清楚
git log --oneline -5
.\start.cmd status         # 本地服务是否已在跑
```

- 从 `main` 开工。改动跨多个主题时，**一个主题一个提交**，不要混在一起。
- 先跑一遍基线，记下改之前的状态：

```powershell
powershell -File scripts\verify.ps1            # 类型检查 + 构建 + 后端单测（约 1~2 分钟）
```

### 3.2 改的时候

- 只动和任务相关的文件。看到无关的格式变化、顺手的「优化」，不要带进本次提交。
- 改动如果触碰「硬性规则」里的任何一条，先停下来确认，别猜。
- 新增依赖前先问自己：能不能用现有依赖做？必须加时，前后端分别更新锁文件并跑构建。

### 3.3 改完必须验证

| 改了什么 | 至少跑什么 |
|---|---|
| 任意前端代码 | `cd frontend; npm run build`（`tsc -b` 会挡住类型错误） |
| 界面 / 交互 / 样式 | 上面 + `npm run test:ui`（需要前端在 `http://127.0.0.1:5173`） |
| 布局 / 地图 / 时间轴细节 | 上面 + `npm run test:ui:existing` |
| 任意后端代码 | `cd backend-java` → `mvn test`（JAVA_HOME 指向 `E:\jdk21`） |
| 接口 / 认证 / 数据 | 上面 + 启动后端跑 `python scripts/smoke_test.py` |
| 部署 / 配置 | 部署后 `curl /api/health` + 登录 + 打开页面逐页点一遍 |

> **沙箱提示**：本机 DSH 会话里跑 `npm run build`、`mvn` 这类会启动子进程的命令，
> 需要一次 `danger-full-access`（完全权限）授权，否则报 `spawn EPERM`。
> 这是环境限制，不是代码问题。

### 3.4 写更新日志

**在提交代码之前**把这次改动写进 `CHANGELOG.md` 的 `[Unreleased]`：

```markdown
## [Unreleased]

### 新增
- 一句话说清用户能得到什么（中文，面向使用者，不是 commit message）

### 修复
- 修了什么现象、在什么条件下会触发
```

分类固定用：`新增 / 变更 / 修复 / 文档 / 工程 / 部署 / 移除`。同一件事只写一次，
写在最贴近用户感受的那一类里。

### 3.5 提交

提交信息用 Conventional Commits，**中文描述**，一行说清做了什么：

```
feat(map): 聚合标记支持四种样式并在本机记忆
fix(timeline): 展开卡片后重新测量曲线锚点
docs: 补充部署手册与回滚步骤
chore(release): v0.2.0
```

常用 type：`feat` `fix` `docs` `refactor` `perf` `test` `build` `chore`。

```powershell
git add -A
git commit -m "feat(map): ..."
git push origin main        # 能推就推；推不上去在交付说明里写清楚
```

### 3.6 发布（可选，但版本号必须走这里）

```powershell
powershell -File scripts\release.ps1 -Version 0.3.0 -Tag
```

它做的事：把 `[Unreleased]` 落成 `## [0.3.0] - 日期` → 同步 `VERSION`、
`frontend/package.json`、`backend-java/pom.xml` → 提交 `chore(release): v0.3.0` → 打 tag `v0.3.0`。

版本号语义（0.x 阶段）：

- **0.x.y → 0.x.(y+1)**：修 bug、补文档、小改进。
- **0.x.y → 0.(x+1).0**：新的用户可见能力、界面改版、接口新增（**兼容地**加）。
- **1.0.0**：接口与数据模型承诺稳定之后才到。

---

## 4. 硬性规则（碰了就会坏）

1. **响应字段 `snake_case`**：靠全局 `spring.jackson.property-naming-strategy: SNAKE_CASE`。
   `is_admin` / `is_active` / `is_cover` 必须显式 `@JsonProperty`（Jackson 对 `is` 前缀有特殊推断）。
2. **错误格式**：`{"detail": "..."}`。Security 的 `AuthenticationEntryPoint` 和
   `AccessDeniedHandler` 两处都要覆盖；前端读 `err.response?.data?.detail`。
3. **坐标**：数据库存 **WGS-84**，接口输出 **GCJ-02**。前端提交前转 WGS-84。
   转换必须和 `legacy/backend-python/coord_transform.py` 逐位一致（有单测断言）。
4. **分类 `value` 是数据**：`icon_type` 存英文 key，改 value 必须配 `sql/` 迁移脚本。
   未知值前端按 `check` 兜底。
5. **时间列统一 UTC**。
6. **`@RequestParam` 的下划线参数**（`page_size` / `is_cover`）必须显式写 `name`。
7. **`spring.web.resources.add-mappings=false` 不能改**，否则与 `WebMvcConfig` 的 SPA
   fallback 抢占，首页会 404。
8. **不要提交密钥**：`application-local.yml`、`DB_PASSWORD`、`SECRET_KEY`、`AMAP_KEY`
   一律走环境变量或已被 gitignore 的本地文件。
9. **`legacy/` 只读**：那里的代码是历史对照，不参与构建，不要「顺手修」。
10. **发布包必须带 `-Prelease`**：不带的话会把开发机的 `application-local.yml`
    （本机数据库密码）打进 jar，线上会用 `root` 连库并直接启动失败。见 `docs/deployment.md`。
11. **服务器上的其它服务**：见第 6 节，履痕与诗词 App 必须物理隔离（用户 / 库 / 端口 / 配置）。

---

## 5. 验证矩阵（细节）

### 前端

```powershell
cd frontend
npm run build            # tsc -b && vite build
npm run test:ui          # 18 组隔离场景（需先 npm run dev，默认 5173）
npm run test:ui:existing # 四组细节回归：停靠列 / 分类 / 时间轴 / 工具栏
npm run test:ui:live     # 真实后端只读检查（默认连 localhost:8000）
```

浏览器用本机 Chromium，可用 `CHROME` 指定可执行文件、`BASE` 指定前端地址。
截图落在 `_ui_shots/`（已 gitignore）。

### 后端

```powershell
cd backend-java
$env:JAVA_HOME='E:\jdk21'
& 'E:\maven\apache-maven-3.9.11\bin\mvn.cmd' test
python scripts\smoke_test.py    # 需服务已在 8000 跑
```

---

## 6. 部署与服务器

完整步骤见 [`docs/deployment.md`](docs/deployment.md)。这里只列**必须知道的边界**：

| 项 | 履痕 | 诗词 App（不要动） |
|---|---|---|
| 服务 | `trailmark.service` | `shiwen.service` |
| 运行用户 | `trailmark` | `shiwen` |
| 目录 | `/opt/trailmark` | `/opt/shiwen` |
| 端口 | 127.0.0.1:8000（后端） | 127.0.0.1:8765 |
| 对外 | nginx `8080` → 8000 | nginx `80/443` |
| 数据库 | `footprint` / 用户 `trailmark` | 自己不占 MySQL |
| nginx 配置 | `/etc/nginx/sites-available/trailmark` | `.../shiwen` |

**红线**：

- 不改 `shiwen.service`、`/opt/shiwen`、`sites-available/shiwen`。
- 不动 80 / 443 上已有的站点；履痕只加自己的 8080 server 块。
- 只重启自己的服务：`systemctl restart trailmark`、`nginx -t && systemctl reload nginx`。
  动 MySQL 前先确认没有别的库在依赖它（当前只有诗词 App 不用 MySQL）。
- 部署前后都确认 `systemctl is-active shiwen` 仍为 `active`。

---

## 7. 更新日志规则

- **文件**：根目录 `CHANGELOG.md`，最新在上。
- **时机**：功能/修复完成、提交之前写；发布时由 `scripts/release.ps1` 落版本。
- **一条一件**：一句话说清「用户看到什么变化」，不写实现细节、不写文件名堆砌。
- **不删历史**：已经发布的版本小节只追加更正说明，不重写。
- **和版本号对齐**：`VERSION`、`package.json`、`pom.xml` 三处必须一致，`release.ps1` 会校验。
- **不写进日志的改动**：纯内部重构且行为不变（可只在提交信息里体现）。

---

## 8. 常见坑速查

完整版在 [`docs/pitfalls.md`](docs/pitfalls.md)，先记住这几条：

- 行政地名规整必须走 `trimProvince` / `trimCity`（全量替换会把「徐州市」变「徐」）。
- 时间轴曲线控制点必须锁在锚点垂直方向，换 Catmull-Rom 会变折线。
- 测量用 `offsetTop` 不用 `getBoundingClientRect`（滚动 translate 会污染）。
- 图表要在全局和每个 series 上同时覆盖时长，否则饼图回到 1000ms 默认值。
- `curl` 测试带中文的接口用 `--data-binary @file.json`，别用命令行长参数。
- PowerShell 5.1 的 `.ps1` 若含中文，必须存成 **UTF-8 with BOM**。

---

## 9. 交接清单

一次任务结束时，工作区应当满足：

- [ ] `git status` 干净，或剩下的是明确说明过的未提交文件
- [ ] `CHANGELOG.md` 的 `[Unreleased]` 已写本次改动
- [ ] 该跑的验证跑过，结论写在交付说明里（哪条命令、什么结果）
- [ ] 新增/改变了的环境变量、端口、路径，已更新 `docs/deployment.md`
- [ ] 需要用户手动做的事（放行端口、改密码、配域名）单独列出来
- [ ] 没有把密钥、日志、截图、构建产物提交进仓库
