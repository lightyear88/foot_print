<div align="center">

# 🧭 履痕 TrailMark

**旅行足迹记录与地图可视化系统**

在地图上标记到访地点、管理照片、按时间与地域回看走过的路

[![Java](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5-6DB33F?logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-2A9138?logo=leaflet&logoColor=white)](https://leafletjs.com/)
[![version](https://img.shields.io/badge/version-0.2.0-4f46e5)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-10b981?logo=opensourceinitiative&logoColor=white)](LICENSE)

</div>

---

## 界面

界面已按统一设计系统重做：中性表面、单一靛蓝主色、克制动效。设计 token 与动效规范见
[界面与动效规范](docs/design-system.md)，逐页的取舍与验证记录见 [界面复盘](docs/ui-review.md)。
以下截图为当前界面。

<table>
<tr>
<td width="50%"><img src="docs/screenshots/map.png" alt="足迹地图"><br><sub>足迹地图 · 悬浮概览、聚合标记与行政区着色</sub></td>
<td width="50%"><img src="docs/screenshots/timeline.png" alt="时间轴"><br><sub>时间轴 · S 形流水轨道</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/stats.png" alt="足迹统计"><br><sub>足迹统计 · 月度节奏</sub></td>
<td><img src="docs/screenshots/toolbar-palette.png" alt="地图设置与调色盘"><br><sub>地图设置 · 聚合样式与调色盘</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/login.png" alt="登录"><br><sub>登录</sub></td>
<td><img src="docs/screenshots/mobile.png" alt="移动端"><br><sub>移动端 · 地图</sub></td>
</tr>
</table>

---

## 目录

- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [项目结构](#项目结构)
- [API 文档](#api-文档)
- [前端架构](#前端架构)
- [坐标系统](#坐标系统)
- [数据模型](#数据模型)
- [配置项](#配置项)
- [测试](#测试)
- [部署](#部署)
- [已知问题](#已知问题)
- [更新日志](#更新日志)
- [一起开发](#一起开发)
- [归档](#归档)

---

## 功能特性

### 地图可视化

- **地图铺满内容区**：没有独立页头或常驻右栏，信息以悬浮层呈现
- **四种底图**：高德标准 / 高德卫星 / Wikimedia 国际 / CartoDB 浅色
- **三级行政区着色**（省 / 市 / 区县），自动检测标记点所属行政区并填充，支持逐层换色
- **聚合标记**：默认深色图钉，地图设置可预览并切换叠片、六角、圆章；保留三档尺寸和自选颜色。
- **悬浮概览**：标题与记录 / 省份 / 城市三项指标合在一张卡里；拖动右下角调整宽度，
  方向键也可调节，双击恢复默认。宽度、视角与聚合样式记在本机浏览器
- **最近足迹**：按需从右侧抽屉打开最近六条真实足迹与照片，选中后定位到地图
- **地点标记**：白底圆形贴片 + 分类主题色描边，切换卫星底图时边界依然清晰
- 点击标记弹出信息卡片：色条头 + Emoji + 分类徽章 + 位置 + 描述 + 照片网格 + 操作按钮
- 点击较大的聚合时用原生地图缩放衔接标记拆分，少量或重叠点位在原地展开。

### 地点搜索

- 集成**高德地图 POI 搜索**，输入即联想
- 结果按类型置信度排序，自动过滤公交站、停车场等无关 POI
- 选中后自动填入**省 / 市**并转换为 WGS-84 入库
- 服务端带进程内缓存：高德个人 Key 有 QPS 与日调用量限制，命中缓存 1 小时、空结果 60 秒

### 标记点管理

- 完整 CRUD、访问日期、照片上传（多张 / 封面 / 全屏查看）
- 已有标记可通过逆地理编码批量补全省市信息
- 批量导入导出：GeoJSON / KML / GPX 导入，GeoJSON / CSV / KML 导出

### 十大地点分类

分类清单的**唯一数据源**是 `frontend/src/lib/categories.ts`，其余文件一律 import。
`icon_type` 存的是 value（英文键），改动 value 必须配套数据迁移。

| Emoji | 名称 | value | 主色 | 用途 |
|-------|------|-------|------|------|
| 🏙️ | 城市地标 | `city` | `#6366f1` | 著名建筑、观景台、CBD、商圈 |
| 🏛️ | 人文古迹 | `temple` | `#a855f7` | 博物馆、寺庙、古镇、遗址 |
| ⛰️ | 自然风光 | `mountain` | `#10b981` | 山岳、森林、湖泊、草原 |
| 🎡 | 主题乐园 | `theme` | `#f43f5e` | 游乐场、主题公园、动物园 |
| 🛍️ | 逛街购物 | `shopping` | `#d946ef` | 商场、步行街、市集 |
| 🍽️ | 美食探店 | `food` | `#f59e0b` | 餐厅、咖啡馆、小吃街 |
| 🏨 | 住宿体验 | `hotel` | `#0ea5e9` | 酒店、民宿、青旅、露营点 |
| 🥾 | 户外徒步 | `hiking` | `#84cc16` | 徒步、爬山、骑行路线起点 |
| 📷 | 拍照出片 | `camera` | `#8b5cf6` | 专为拍照去的机位 |
| ✅ | 到此一游 | `check` | `#3b82f6` | 顺路经过、纯记录（兜底分类） |

### 时间轴（`/timeline`）

- **旅程概览**：真实日期范围、地点 / 城市 / 月份 / 年份与照片数，无照片不虚构风景
- **S 形流水轨道**：一条蜿蜒曲线贯穿全页，月份卡片左右分列挂在曲线两侧，
  曲线通道正好落在两列之间的空隙里，不与卡片相交
- **滚动进度**：随滚动点亮已读的轨道，使用统一靛蓝色；
  未读部分为静态虚线，不播放长入场或持续装饰动画
- 视线中心附近的节点自动高亮（圆点放大 + 卡片描边点亮）
- **三级可折叠**：年份 → 月份 → 省/市 → 具体地点，支持一键展开/收起；
  年份入口固定在容器顶部，可直接跳转
- 月份未展开时也给出代表地点与说明；展开后可见日期、分类、照片并定位回地图
- 曲线锚点取自真实 DOM 测量，展开卡片、缩放窗口后自动重新贴合
- 窄屏（< 768px）自动退回单列卡片，不画曲线
- 点地点回地图定位，走一次性信箱传递（`frontend/src/lib/focus.ts`）

曲线路径算法在 `frontend/src/lib/curve.ts`：每段三次贝塞尔的两个控制点锁在锚点的
**垂直方向**上，保证曲线在每个节点竖直进出、中途横移。

### 足迹统计（`/stats`）

总览指标（省份 / 城市 / 标记点 / 照片），月度节奏为主图，分类构成、年度分布、
省份 TOP10 与到访城市排行分层呈现；补充城市 TOP1、分类数量与日期完整度。
缺失访问日期的地点不计入月度 / 年度趋势，并单独说明。

### 界面交互

- **统一设计系统**：中性表面、单一主色、统一字体层级、间距、圆角与阴影
- **克制动效**：hover 160ms、普通过渡 220ms、弹窗 / 抽屉 280ms、列表 stagger 40ms；
  支持 `prefers-reduced-motion`，同时覆盖 CSS、图表和地图定位
- **基础状态**：加载骨架、空态引导、失败重试、成功反馈和危险操作确认；
  弹窗支持焦点隔离与返回，提交期间防止重复操作

- **左侧停靠列**：菜单按钮与工具栏排在同一条纵向轨道上，
  几何约定集中在 `lib/dock.ts`；折叠状态由 `hooks/useCollapseState.ts` 统一持有，
  侧边栏与工具栏的四种展开/收起组合都不会重叠
- **地图操作区**：搜索 / 筛选 / 地图设置三个入口在右侧，同一位置互斥展开；
  地图设置分「视图」（底图 / 视图层级）与「标记」（聚合样式 / 颜色）两组
- **调色盘**：内联展开在所选行下方，15 色分三组（推荐 / 扩展 / 中性），
  顶部显示当前色与 hex，「吸管」按钮可调系统取色器取任意色
- **页面样式分层**：全屏地图浮层在 `styles/atlas.css`，时间轴在 `styles/journey.css`，
  统计在 `styles/insights.css`；展示组件为 `AtlasHeader`、`AtlasMapBar`、`AtlasJournal`

### 用户与数据

JWT 认证（注册 / 登录 / 资料与密码修改）、管理员面板（用户管理、系统配置、操作日志）、
Token 7 天过期。

数据按账号隔离：每个账号只看到自己的足迹、照片与行政区。管理员可以在「系统管理」里：

- **新建用户**：填邮箱、昵称、初始密码，可勾选设为管理员；
- **导入 / 转移足迹**：把某个账号的全部足迹、照片、行政区给到另一个账号。
  「复制」会让两边都保留（照片文件也复制成新文件名，互不影响），
  「转移」则改挂归属，源账号不再拥有。

---

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端框架 | React 18 + TypeScript 5 |
| 构建工具 | Vite 6 |
| CSS 框架 | Tailwind CSS 3 + 自定义设计 token |
| 地图 | Leaflet + leaflet.markercluster + DataV GeoJSON |
| 图表 | ECharts (echarts-for-react) |
| 图标 | lucide-react + Emoji |
| HTTP / 通知 | Axios + react-hot-toast |
| **后端** | **Spring Boot 3.5 + Spring Security + MyBatis-Plus 3.5 + MySQL 8** |
| 认证 | JWT（jjwt，HS256）+ BCrypt |
| 地图搜索 | 高德地图 Web API |
| 行政区边界 | DataV GeoJSON |
| 测试 | JUnit 5（后端）+ Playwright（界面回归） |
| 部署 | nginx 反向代理 + systemd（Ubuntu 24.04） |

后端只有一个：`backend-java/`（Spring Boot + MySQL）。
原 Python/FastAPI 版是项目的第一版实现，已整体归档到
[`legacy/backend-python/`](legacy/)，只读对照，不参与构建与部署。

---

## 快速开始

### 环境要求

| 依赖 | 版本 |
|------|------|
| JDK | 21 (LTS) |
| Maven | 3.9+ |
| MySQL | 8.0 |
| Node.js | 22+ |

### 一、初始化数据库（只需一次）

```bash
cd backend-java
.\run.ps1 init -DbPassword "你的MySQL密码"
```

`init` 会建库、建表、导入 48 条存量标记点，并生成 gitignore 掉的
`application-local.yml`。也可以手动执行：

```bash
mysql -u root -p < sql/01_schema.sql
mysql -u root -p footprint < sql/02_data.sql
```

### 二、配置密钥

真实密钥**不写进仓库**，二选一：

**方式 A：环境变量**（推荐，部署时用这个）

```powershell
$env:DB_PASSWORD = "你的MySQL密码"
$env:AMAP_KEY    = "你的高德Web服务Key"   # https://console.amap.com/dev/key/app
$env:SECRET_KEY  = "随机长串"             # openssl rand -base64 48
```

**方式 B：本地配置文件**

```powershell
cd backend-java
Copy-Item src\main\resources\application-local.yml.example src\main\resources\application-local.yml
# 编辑该文件，填入 MySQL 密码、高德 Key、JWT 密钥
```

`application-local.yml` 已在 `.gitignore` 中。
未配置高德 Key 时，地点搜索接口返回 503 并给出配置指引，其余功能不受影响。

### 三、启动

在项目根目录双击 `start.cmd`，或执行：

```powershell
.\start.cmd           # 同时后台启动 Java 后端和 Vite 前端
.\start.cmd status    # 查看服务就绪状态
.\start.cmd stop      # 停止脚本管理的服务
.\start.cmd restart   # 停止后重新启动
```

打开 [http://127.0.0.1:5173](http://127.0.0.1:5173)，后端地址为 [http://127.0.0.1:8000](http://127.0.0.1:8000)。关闭启动窗口后服务会继续运行；后台标准输出和错误日志保存在 `logs/`，进程记录保存在 `.runtime/`，两者均已加入 gitignore。重复启动会复用已就绪的服务；脚本只停止自己记录且身份匹配的进程，外部启动的服务会保留。前端端口固定为 5173，端口冲突会明确报错。

启动前需保证 MySQL 已运行并完成前面的数据库与密钥配置。前端依赖缺失时脚本会执行 `npm ci`；后端沿用现有 `backend-java/run.ps1 dev`。也可以直接使用 PowerShell 入口 `start.ps1`，参数与上面相同。

需要单独运行某个服务时，可继续使用原有命令：

```powershell
cd backend-java
.\run.ps1 dev        # 开发模式，http://localhost:8000
```

前端开发模式另开一个终端（HMR，`/api` 已代理到 8000）：

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

### 四、登录

| 角色 | 邮箱 | 密码 |
|------|------|------|
| 管理员 | `admin@footprint.com` | `admin123` |

> ⚠️ 公开部署前请立即改掉这个默认账号的密码，并替换 `SECRET_KEY`。

---

## 项目结构

```
foot_print/
├── start.cmd / start.ps1       # 一键启动 / status / stop / restart
├── AGENTS.md                   # ★ 接手流程：先读什么、怎么改、怎么验证、怎么提交
├── CHANGELOG.md                # ★ 更新日志，每次改动都要写
├── VERSION                     # 版本号（release.ps1 统一维护）
├── scripts/
│   ├── release.ps1             # 发布：落版本、同步三处版本号、可选打 tag
│   └── verify.ps1              # 一键验证：前端构建 + 后端单测
├── deploy/                     # 服务器部署资产（见 docs/deployment.md）
│   ├── server-bootstrap.sh     # 一次性初始化：用户 / 目录 / 库 / 低内存配置
│   ├── release.sh              # 发布与回滚：切版本、装配置、重启、健康检查
│   ├── trailmark.service       # systemd 单元
│   └── nginx-trailmark*.conf   # 8080 独立站点与反代公共头
│
├── backend-java/               # Spring Boot 后端（唯一主线）
│   ├── pom.xml
│   ├── run.ps1                 # 启动脚本 init / dev / prod / build
│   ├── sql/
│   │   ├── 01_schema.sql       # MySQL 建库建表（6 张表）
│   │   ├── 02_data.sql         # 存量数据（自动生成，勿手改）
│   │   ├── 03_migrate_categories.sql  # 分类体系调整时的数据迁移
│   │   └── tools/gen_data_sql.py       # 从 legacy 的 SQLite 重新导出
│   ├── scripts/smoke_test.py   # 全接口冒烟测试
│   └── src/main/java/com/trailmark/footprint/
│       ├── config/             # Security / MyBatis-Plus / 静态资源 / 启动自检
│       ├── common/             # 业务异常 + 全局异常处理
│       ├── security/           # JWT 签发校验、认证过滤器
│       ├── entity/ mapper/     # 实体与 Mapper
│       ├── dto/                # 请求/响应 DTO（record + Jakarta Validation）
│       ├── service/            # 业务逻辑
│       ├── controller/         # 8 个业务控制器 + 健康检查
│       └── util/               # 坐标转换、时间工具
│
├── frontend/                   # React 前端
│   ├── package.json
│   ├── vite.config.ts          # 含 /api 开发代理
│   ├── tailwind.config.js
│   ├── scripts/                # Playwright 界面回归 + 隔离 fixture
│   └── src/
│       ├── App.tsx             # 路由（页面懒加载）
│       ├── index.css           # 设计 token + 动效类 + Leaflet 覆盖层
│       ├── styles/             # atlas（全屏地图）/ journey（时间轴）/ insights（统计）
│       ├── lib/
│       │   ├── categories.ts   # ★ 十个分类的唯一数据源 + 行政地名规整
│       │   ├── curve.ts        # ★ S 形流水轨道曲线生成
│       │   ├── dock.ts         # 左侧停靠列几何约定
│       │   ├── focus.ts        # 跨页定位的一次性信箱
│       │   ├── motion.ts       # 动效数值与减少动态效果
│       │   └── cluster-style.ts# 聚合标记的四种样式
│       ├── hooks/
│       │   └── useCollapseState.ts  # 折叠态共享 store
│       ├── contexts/AuthContext.tsx
│       ├── components/
│       │   ├── ui/             # Button / Field / Feedback / Dialog / Toasts
│       │   ├── AtlasHeader.tsx / AtlasMapBar.tsx / AtlasJournal.tsx
│       │   └── MapView / TimelineView / ToolbarPanel / ...
│       └── pages/              # Home / Timeline / Stats / Profile / ...
│
├── docs/
│   ├── design-system.md        # 视觉与动效规范
│   ├── ui-review.md            # 逐页复盘与验证记录
│   ├── pitfalls.md             # 踩坑清单
│   ├── deployment.md           # 部署手册（服务器边界、发布、回滚）
│   └── screenshots/            # README 配图
│
├── legacy/                     # 【归档】不参与构建，见 legacy/README.md
│   ├── backend-python/         # 原 FastAPI 后端 + SQLite 原始库
│   ├── start-python.sh
│   └── _superseded/            # 被取代的前端组件
│
├── .gitignore
├── LICENSE
└── README.md
```

---

## API 文档

所有响应字段为 **snake_case**，错误响应统一为 `{"detail": "错误文案"}`。

### 认证 `/api/auth`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | `/api/auth/register` | 注册 | - |
| POST | `/api/auth/login` | 登录 | - |
| GET | `/api/auth/me` | 当前用户 | JWT |
| PUT | `/api/auth/me` | 更新资料 | JWT |
| PUT | `/api/auth/me/password` | 修改密码 | JWT |

### 标记点 `/api/markers`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/markers` | 分页获取标记点，返回 `{items, total}` | JWT |
| POST | `/api/markers` | 创建标记点 | JWT |
| GET | `/api/markers/{id}` | 获取单个 | JWT |
| PUT | `/api/markers/{id}` | 更新标记点 | JWT |
| DELETE | `/api/markers/{id}` | 删除标记点 | JWT |
| POST | `/api/markers/search` | 按关键词搜索标记点，返回 `{items, total}` | JWT |

### 行政区 `/api/regions`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/regions` | 列出行政区 | JWT |
| POST | `/api/regions` | 添加行政区 | JWT |
| POST | `/api/regions/batch` | 批量添加 | JWT |
| PUT | `/api/regions/{id}` | 更新行政区（颜色等） | JWT |
| DELETE | `/api/regions/{id}` | 删除 | JWT |

### 照片 `/api/photos`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | `/api/photos/upload/{marker_id}` | 上传照片 | JWT |
| GET | `/api/photos/file/{filename}` | 查看照片 | - |
| PUT | `/api/photos/{id}/cover` | 设为封面 | JWT |
| DELETE | `/api/photos/{id}` | 删除照片 | JWT |

### 搜索 `/api/search`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/search/places?q=` | 高德 POI 搜索，返回 `{items:[{name,display,lat,lng,province,city,category,confidence}]}`；未配置 Key 时返回 503 | - |

### 统计 `/api/stats`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/stats` | 个人统计 | JWT |
| GET | `/api/stats/admin` | 全局统计 | 管理员 |

### 管理 `/api/admin`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/admin/users` | 用户列表 | 管理员 |
| POST | `/api/admin/users` | 新建账号（`email` / `username` / `password` / `is_admin`） | 管理员 |
| POST | `/api/admin/users/{id}/transfer-data` | 把某账号数据导入该用户（`source_user_id` + `mode=copy\|move`） | 管理员 |
| PUT | `/api/admin/users/{id}/toggle-active` | 启用/禁用 | 管理员 |
| PUT | `/api/admin/users/{id}/toggle-admin` | 设置管理员 | 管理员 |
| DELETE | `/api/admin/users/{id}` | 删除用户 | 管理员 |
| GET/PUT | `/api/admin/config` | 系统配置 | 管理员 |
| GET | `/api/admin/logs` | 操作日志 | 管理员 |

### 导入导出 `/api/io`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | `/api/io/import` | 导入 (GeoJSON/KML/GPX) | JWT |
| POST | `/api/io/export` | 导出 (GeoJSON/CSV/KML) | JWT |

### 健康检查 `/api/health`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/health` | 返回 `{"status":"ok","service":"footprint-api"}`，供启动脚本与部署脚本探活 | - |

### 行政区边界 `/api/geo`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | `/api/geo/{adcode}` | 行政区 GeoJSON（`100000` 全国、`510000` 四川…）。服务端代理 DataV 并缓存，浏览器缓存 7 天 | - |

---

## 前端架构

### 路由

| 路径 | 页面 | 权限 |
|------|------|------|
| `/login` | 登录 | 公开 |
| `/register` | 注册 | 公开 |
| `/` | 足迹地图 | 需登录 |
| `/timeline` | 时间轴 | 需登录 |
| `/stats` | 足迹统计 | 需登录 |
| `/profile` | 个人中心 | 需登录 |
| `/import-export` | 导入导出 | 需登录 |
| `/admin` | 系统管理 | 管理员 |

### 组件关系

```
App
├── Toasts / Suspense（页面懒加载）
├── Layout (侧边栏，按「足迹 / 我的」分组，可折叠)
│   ├── Home (足迹地图，铺满内容区)
│   │   ├── MapView (Leaflet 地图)
│   │   │   ├── 地点标记贴片 / 四种聚合样式
│   │   │   ├── 三级行政区着色
│   │   │   └── 弹出信息卡片
│   │   ├── AtlasHeader (悬浮概览：标题 + 三项指标，可拖拽调宽)
│   │   ├── AtlasMapBar (右侧操作区：搜索 / 筛选 / 地图设置，互斥)
│   │   ├── AtlasJournal (最近足迹抽屉)
│   │   ├── ToolbarPanel (地图设置：视图 / 标记 + 调色盘)
│   │   ├── MarkerForm / SearchBar / FilterPanel
│   │   └── PhotoViewer / ConfirmDialog
│   ├── Timeline (旅程概览 + S 形流水轨道)
│   ├── Stats (ECharts 图表 + 月度节奏)
│   ├── Profile / ImportExport / Admin
├── Login
└── Register
```

### 状态与持久化

- **AuthContext**：认证状态
- **useCollapseState**：`useSyncExternalStore` 模块级 store，持有侧边栏 / 工具栏折叠态
  （组件各自读 localStorage 会出现「折叠后按钮停在旧坐标」的漂移）
- **localStorage**：`tm_sidebar_collapsed`、`tm_toolbar_collapsed`、
  `fp_region_levels`、`fp_region_colors`、`fp_cluster_colors`、
  `fp_cluster_style`（聚合样式）、`fp_atlas_overview_width`（概览卡宽度）

---

## 坐标系统

- **数据库统一存 WGS-84**（GPS 标准坐标）
- **接口统一输出 GCJ-02**（与高德瓦片对齐）

```
高德 POI 搜索 → GCJ-02
  ↓ 前端提交
gcj02_to_wgs84() → 入库存 WGS-84
  ↓ 读取
wgs84_to_gcj02() → 输出 GCJ-02
```

转换算法在 `backend-java/.../util/CoordTransform.java`，
与 Python 版**逐位对齐**（有单测断言同一坐标在两版转换结果完全相同）。
反向转换用单次迭代反算，往返残差约 `1e-4` 度（≈10 m），属算法固有限制。

---

## 数据模型

| 表 | 说明 |
|---|---|
| `users` | 账号、BCrypt 密码哈希、头像、`is_admin`、`is_active` |
| `markers` | 名称、经纬度、省、市、描述、标签 JSON、`icon_type`、访问日期 |
| `photos` | 文件名、原始名、大小、`is_cover`、所属标记 |
| `regions` | adcode、名称、层级（province/city/district）、颜色、中心点 |
| `system_config` | 配置键值对（列名 `config_key` / `config_value`，`key` 是 MySQL 8 保留字） |
| `operation_logs` | 操作审计（表与查询接口已就绪，写入逻辑待补） |

时间列统一 **UTC**。

---

## 配置项

`backend-java/src/main/resources/application.yml`：

| 配置 | 默认值 | 说明 |
|------|--------|------|
| `server.port` | 8000 | |
| `spring.datasource.url` | `jdbc:mysql://127.0.0.1:3306/footprint` | `DB_USERNAME` / `DB_PASSWORD` 可覆盖 |
| `app.jwt.secret` | `footprint-dev-only-change-in-production` | **仅供本地开发**，`SECRET_KEY` 覆盖 |
| `app.jwt.expire-minutes` | 10080 | 7 天 |
| `app.upload.dir` | `./uploads/photos` | `UPLOAD_DIR` 覆盖 |
| `app.upload.max-size` | 10485760 | 10 MB |
| `app.amap.key` | 空 | `AMAP_KEY` 覆盖；未配置时搜索接口 503 |
| `app.frontend-dist` | `../frontend/dist` | `FRONTEND_DIST` 覆盖 |
| `app.cluster-radius` | 50 | 聚合半径（px） |

---

## 测试

### 后端

```bash
cd backend-java
mvn test                       # 坐标算法一致性 + JSON 字段契约
python scripts/smoke_test.py   # 全接口冒烟（需服务已启动）
```

冒烟测试覆盖登录、CRUD、统计、管理后台、导入导出、照片读取，
并专门断言「广州塔的 WGS-84 转 GCJ-02 后与 Python 版逐位相同」。
测试期间创建的数据会在结束时清理。

### 前端界面回归

在前端预览运行时执行以下命令，可使用隔离的 API 契约 fixture 验证界面，不连接真实数据库：

```powershell
cd frontend
npm run test:ui           # 18 组关键场景，含概览拖拽、聚合样式和缩放、时间轴与减少动效
npm run test:ui:existing  # 在同样的 fixture 下运行原有四组回归
npm run test:ui:live      # 连接真实服务，检查页面、地图、数据读取与导出
```

需要本机 Chromium；可用 `CHROME` 指定可执行文件，`BASE` 指定前端预览地址（默认 `http://127.0.0.1:5173`）。fixture 仅存在于测试脚本，不进入产品构建。`test:ui:live` 使用真实后端，结果与截图保存在 `_ui_shots/live/`；检查会登录、读取数据、下载导出文件，打开资料 / 删除弹窗后取消。测试账号可通过 `TRAILMARK_TEST_EMAIL`、`TRAILMARK_TEST_PASSWORD` 设置，默认使用上面的本地管理员账号。真实上传与文件导入需单独验证。

原有四个脚本也可单独运行，默认连接在 :8000 托管 `frontend/dist` 的真实后端：

| 脚本 | 检查内容 |
|------|----------|
| `verify-dock.cjs` | 首页布局：四种侧栏 / 设置组合、面板互斥、调色盘及 320–1440px 边界 |
| `verify-ui.cjs` | 分类清单、聚合徽章、时间轴地名、统计页、登录页 |
| `verify-timeline.cjs` | S 形轨道：曲线长度、摆动幅度、是否越出通道、滚动水位、展开后重测、窄屏降级 |
| `verify-toolbar.cjs` | 设置菜单去重、底图 / 层级 / 聚合三行排版一致、调色盘可用性 |

脚本会登录、逐项量测、打印结论与问题清单，截图落在 `_ui_shots/`（已 gitignore）。
运行方式见脚本头部注释。

---

地图、时间轴、统计页的分批改造、参考案例和后续优先级见 [界面复盘](docs/ui-review.md)；设计与动效规范见 [设计系统](docs/design-system.md)。

## 部署

线上实例：<http://47.119.35.43:8080>（阿里云 Ubuntu 24.04，nginx `8080` 反代 → Spring Boot `8000` → MySQL）。
同机还跑着用户的诗词 App（`shiwen.service`，nginx 80/443），两者完全隔离。

本机单端口生产模式（后端直接托管前端产物）：

```bash
cd frontend && npm run build          # 产物在 frontend/dist
cd ../backend-java && .\run.ps1 prod  # 后端自动托管 dist，监听 8000
```

服务器上的目录约定、发布 / 回滚、备份与安全清单见 [部署手册](docs/deployment.md)，
可执行脚本在 `deploy/`。日常发布：

```bash
# 服务器上
bash /opt/trailmark/current/deploy/release.sh /root/trailmark-release.tar.gz
bash /opt/trailmark/current/deploy/release.sh --rollback
```

### 上线检查清单

- [x] `SECRET_KEY` 已换成随机长串
- [x] `DB_PASSWORD` 使用仅 `footprint` 库权限的独立账号
- [x] 应用端口 8000 只绑本机，对外只经 nginx 8080
- [x] `uploads/photos/` 已纳入备份计划
- [ ] **改掉 `admin@footprint.com` 的默认密码**
- [ ] 若需地点搜索，配置 `AMAP_KEY`
- [ ] 配 HTTPS（8080 目前是明文 HTTP）

---

## 已知问题

| 问题 | 说明 |
|------|------|
| CSV 导出无 BOM | Excel 直接打开中文乱码。修复：在 `ImportExportService.exportCsv` 开头加 `\uFEFF` |
| `PUT /api/markers/{id}` 单坐标更新 | 只传一个坐标时另一维会二次偏移。前端始终同时提交经纬度，不会触发 |
| 坐标往返残差 | 约 `1e-4` 度（≈10 m），单次迭代反算的固有限制，非实现缺陷 |
| 操作日志只读 | `operation_logs` 表与查询接口就绪，但无写入逻辑，需要时用 AOP 切面补 |
| 分类迁移脚本是一次性的 | `03_migrate_categories.sql` 只在分类体系调整时执行一次，重复执行无副作用 |
| 线上 8080 是明文 HTTP | 登录令牌与密码在链路上可被嗅探。需要域名后才能签 TLS 证书，或改用 443 路径前缀方案 |

---

## 更新日志

完整记录在 [CHANGELOG.md](CHANGELOG.md)：每个版本新增、变更、修复了什么，都写在那里。

发布由脚本统一完成（会把 `[Unreleased]` 落成版本、同步三处版本号、提交并发 tag）：

```powershell
powershell -File scripts\release.ps1 -Version 0.3.0 -Tag
```

维护规则见 [AGENTS.md](AGENTS.md) 的「更新日志规则」。

---

## 一起开发

欢迎提 Issue 和 PR。**动手之前先读 [AGENTS.md](AGENTS.md)**：里面有必读顺序、
验证矩阵、提交规范和服务器边界。

改动时留意这几处「单一数据源」，别在组件里另抄一份：

- **地点分类** → `frontend/src/lib/categories.ts`
- **全局菜单停靠** → `frontend/src/lib/dock.ts`；地图悬浮布局 → `frontend/src/styles/atlas.css`
- **折叠状态** → `frontend/src/hooks/useCollapseState.ts`

改完按这个顺序收尾：

1. 在 `CHANGELOG.md` 的 `[Unreleased]` 写一条（用户视角，一句话）；
2. 跑 `powershell -File scripts\verify.ps1`；改了界面再加 `cd frontend; npm run test:ui`；
3. 提交信息按 Conventional Commits（`feat:` / `fix:` / `docs:` …），一个主题一个提交。

---

## 归档

`legacy/` 保存项目的历史实现，**只读，不参与构建与部署**：

| 路径 | 说明 |
|------|------|
| `legacy/backend-python/` | 原 FastAPI + SQLAlchemy + SQLite 实现，含 48 条存量数据的原始库 |
| `legacy/start-python.sh` | 原 Python 版启动脚本 |
| `legacy/_superseded/` | 被取代的前端组件 |

保留它的原因：Java 版是行为对齐的重写，两份实现互为参照；
SQLite 库是存量标记的数据溯源。详见 [`legacy/README.md`](legacy/)。

---

## License

[MIT](LICENSE) © 2026 lightyear88

地图瓦片与 POI 数据分别来自高德地图（需申请 Key）、OpenStreetMap 及其他开放数据源，
各自遵循其使用条款。本项目代码以 MIT 协议开源。
