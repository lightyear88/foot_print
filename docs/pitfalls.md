# 踩坑与约定

> 这里记的是**已经踩过一次、不要再踩**的坑。写新代码前扫一眼相关章节；
> 踩到新的坑，补在这里，并在提交信息里说明。

---

## 1. 接口契约（后端）

| 约定 | 细节 |
|---|---|
| 字段命名 | 全局 `SNAKE_CASE`。`is_admin` / `is_active` / `is_cover` 必须显式 `@JsonProperty`，Jackson 对 `is` 前缀 getter 有特殊推断。 |
| 错误格式 | `{"detail": "..."}`。Security 的 `AuthenticationEntryPoint` 与 `AccessDeniedHandler` 两处都要写，漏一处会返回空响应体。 |
| 下划线参数 | `@RequestParam` 的 `page_size` / `is_cover` 必须显式 `name = "page_size"`，否则拿不到。 |
| 时间 | 数据库统一 UTC，接口按 UTC 输出，前端负责本地化。 |
| 坐标 | 入库 WGS-84，出参 GCJ-02；前端提交前转回 WGS-84。 |
| 静态资源 | `spring.web.resources.add-mappings=false` 不能改，否则与 `WebMvcConfig` 的 SPA fallback 抢占。 |
| 首页 404 | `addResourceHandler("/**")` 不覆盖根路径，需要 `addViewController("/").setViewName("forward:/index.html")`。 |
| 404 异常 | `NoResourceFoundException` 要在 `GlobalExceptionHandler` 里转成 404，否则变 500。 |

---

## 2. 坐标系统

- 高德瓦片与高德 POI 都是 GCJ-02；数据库存 WGS-84。
- `CoordTransform.java` 必须和 `legacy/backend-python/coord_transform.py` **逐位一致**，
  `CoordTransformTest` 里有断言，改算法两边一起改。
- 反向转换用单次迭代反算，往返残差约 `1e-4` 度（≈10 m），是算法固有限制，不是 bug。
- 批量补全省市、导入导出都要走同一套转换，不要在 service 里各写一份。

---

## 3. 分类与地名

- 分类唯一来源 `frontend/src/lib/categories.ts`；`icon_type` 存 value（英文 key）。
- 改 value = 数据迁移：必须配 `backend-java/sql/` 下的迁移脚本，并在 `CHANGELOG` 记录。
- 地名规整必须用 `trimProvince` / `trimCity` / `formatLocation`。
  **不要写 `.replace(/市|州|地区|盟/g, '')`** —— 会把「徐州市」变成「徐」。
- 未知 `icon_type` 前端按 `check` 兜底，不能白屏。

---

## 4. 前端布局

### 停靠列

- 几何单点定义在 `lib/dock.ts`：`DOCK_X=16`，收起态按钮 `40×40`，同列间距 `8`。
- 槽位 1 `(16,16)`：移动端汉堡 / 桌面端「展开菜单」，互斥。
- 槽位 2：工具栏。侧边栏收起时落到 `(16,64)`，否则 `(16,16)`。
- 折叠态必须走 `hooks/useCollapseState.ts` 的模块级 store。
  **不要让组件各自读 localStorage 算位置** —— 工具栏折叠时 Layout 不重渲染，
  按钮会停在旧坐标被面板压住。

### 浮层与滚动

- 内容区是 `overflow-y-auto` 的滚动容器，**颜色面板一律内联铺开**，
  不要用 `absolute` 浮层，另一轴会被强制成 auto，浮层必被裁。
- 调色盘「推荐」组前三位必须与 `Home.tsx` 的 `levelColors` / `clusterColors` 默认值一致。
- 表单类弹窗用 `<Dialog compact>`（420px）：`.fp-dialog-compact` 只缩留白，不缩触控尺寸。
  分类选择用 `.fp-choice`（46px 方块），一屏能放下 10 个。

---

## 5. 地图

- **行政区边界不能由浏览器直连 DataV**：`geo.datav.aliyun.com/..._full.json` 在浏览器里会返回
  403（对方按来源拦截），表现为「省市区图层整层不出现，地图上只有点」。必须走后端代理
  `GET /api/geo/{adcode}`（`GeoJsonService`，进程内缓存 + 7 天浏览器缓存）。
- 省界 GeoJSON 是异步资源：晚到时不能用旧足迹快照渲染，资源就绪后要按当前标记重刷；
  组件卸载后不要再接收旧请求结果（有 `cancelled` 标记）。
- 命中判断要遍历**所有**多边形环：DataV 的省界几乎都是 `MultiPolygon`，只看第一个多边形
  会漏掉沿海岛屿上的标记（`containsPoint` / `boundsOf`）。
- 图层刷新是异步的：连续切层级时用 `layerToken` 丢弃上一轮结果，否则旧请求会在
  `clearCityLayers` 之后又把图层加回来。
- 聚合样式（图钉 / 叠片 / 六角 / 圆章）只换图标，不要重跑聚合逻辑；
  缩放衔接复用 Leaflet 原生缩放 + markercluster 拆合。
- 概览卡宽度、聚合样式记在 localStorage，键名沿用：
  `fp_region_levels`、`fp_region_colors`、`fp_cluster_colors`。
- 首次视角与「查看全部足迹」要按真实画布边界 `fitBounds`，
  不要和旧的中心定位同时启动（会互相覆盖）。

---

## 6. 时间轴（改之前必读）

- 曲线在 `lib/curve.ts` 的 `serpentinePath`：每段三次贝塞尔的两个控制点**锁在锚点垂直方向**，
  保证竖直进出、中途横移。换 Catmull-Rom 会在同侧锚点处算出水平切线，曲线变折线。
- 几何参数在 `TimelineView.tsx` 顶部：`AMP = 0.09`（摆动振幅/轨道宽）、
  `CARD_W = 0.385`（卡片占轨道宽）。二者必须联动，曲线通道 `0.5 ± AMP` 与卡片内边缘
  要留正余量（当前 24px / 976px）。改完跑 `verify-timeline.cjs`。
- 锚点来自真实 DOM 测量：`el.offsetTop + min(h/2, 40)`。**用 `offset*` 不用
  `getBoundingClientRect`**，否则滚动驱动的 `translateY` 会污染测量。
- 重算触发：`ResizeObserver`（轨道 + 每个节点）+ `useLayoutEffect`，rAF 节流。
- 滚动语义两套，故意不共用：水位线跟**视口下沿**，节点高亮跟**视口 44%**。
- 入场动画用 `animation-timeline: view()` + `animation-range: cover 2% cover 22%`。
  **必须 `cover` 不能 `entry`**：展开后的卡片可能高过视口，entry 进度永远到不了 100%，
  元素会永久卡在半透明。
- 窄屏（< 768px）隐藏整个 SVG，卡片退回单列；`<PageShell>` 滚动容器带
  `data-scroll-root` 供 `closest()` 定位。

---

## 7. 图表

- ECharts 的动画时长要在**全局 `animationDuration` 和每个 series 上同时覆盖**，
  否则饼图会回到自带的 1000ms。
- 减少动态效果时，全局和 series 一起关，不能只关一半。
- 只引入实际用到的图表与渲染器（`echarts/core`），别整包引入。

---

## 8. 动效

- 时长只用 token：hover 160ms、普通 220ms、浮层 280ms、stagger 40ms。
- 只给内容入场用 `opacity` + `transform`，结束释放 transform，避免和 hover 打架。
- 不要常驻装饰动画、不要常驻 `will-change`、布局容器不要 `transition-all`。
- `prefers-reduced-motion: reduce` 时，CSS 时长、stagger 位移、图表和地图动画都要关。

---

## 9. 构建与环境（Windows）

- `run.ps1` / `start.ps1` 若含中文，必须存成 **UTF-8 with BOM**（PowerShell 5.1 按 GBK 解码会乱码）。
- PowerShell 里 here-string 用 `${DbName}` 而不是 `$DbName`，后者会被紧跟的字符吞掉。
- `mvn` 只在 PowerShell 下能用（Git Bash 里 classworlds 会找不到）；`JAVA_HOME` 指到 `E:\jdk21`。
- DSH 会话里 `npm run build`、`mvn` 需要一次完全权限，否则 `spawn EPERM`（沙箱不允许管道子进程）。
- 前端 `node_modules` 若从别的系统拷来，会缺 win32 原生包（`@rollup/rollup-win32-x64-msvc`、
  `@esbuild/win32-x64`），版本必须与主包一致。
- `npm run build` 会写 `frontend/dist` 和 `tsconfig.tsbuildinfo`（都已 gitignore）。

---

## 10. 回归脚本

- 四个细节脚本：`verify-dock.cjs`（停靠布局几何）、`verify-ui.cjs`（分类 / 聚合 / 时间轴 /
  统计 / 登录）、`verify-timeline.cjs`（S 形轨道）、`verify-toolbar.cjs`（去重 / 排版 / 调色盘）。
- 组合入口：`verify-product.cjs`（18 组隔离场景）、`verify-live.cjs`（真实后端只读 8 组）、
  `verify-existing.cjs`（跑上面四个）。
- 脚本用 `playwright-core` + 本机 Chromium；`.cjs` 是因为 ESM 不认 `NODE_PATH`。
- `browser.close()` 必须放 `finally`，否则异常时 Chromium 不退出、Node 挂住不返回。
- 无 `viewBox` 的 SVG，`getPointAtLength` 返回的就是相对 svg 左上角的 CSS 像素，
  量测时不要再减 `getBoundingClientRect().left`。
- 截图落在 `_ui_shots/`，结果 JSON 同目录，都已 gitignore。

---

## 11. 服务器

- Ubuntu 24.04，2 vCPU / 1.7 GB 内存 + 4 GB swap，内存很紧。
- MySQL 8 与 JVM 都要限内存：`innodb_buffer_pool_size=128M`、`-Xmx256m`。
- 同机还有诗词 App（`shiwen.service`，8765，nginx 80/443）。改动前先看
  `docs/deployment.md` 的隔离边界。
- 改 nginx 先 `nginx -t`，只 `reload` 不 `restart`。
