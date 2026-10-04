# 履痕 TrailMark —— Java 后端

项目的**唯一主线后端**。原 FastAPI 版（`legacy/backend-python/`）已重写为本实现，
**对外接口契约完全不变**：路径、HTTP 方法、字段命名（snake_case）、
错误体结构（`{"detail": "..."}`）逐一对齐，`frontend/` 不需要任何改动。

## 技术栈

| 组件 | 选型 | 版本 | 说明 |
|---|---|---|---|
| 运行时 | JDK | 21 (LTS) | |
| 框架 | Spring Boot | 3.5.16 | 未选 4.x：MyBatis-Plus 3.5.17 只正式支持 Boot 3.x |
| Web | Spring MVC | — | 内嵌 Tomcat |
| 持久层 | MyBatis-Plus | 3.5.17 | 另需 `mybatis-plus-jsqlparser`（3.5.9 起拆分） |
| 数据库 | MySQL | 8.0 | 原 SQLite 已迁移 |
| 连接池 | HikariCP | — | Boot 默认 |
| 认证 | Spring Security + JJWT | 6.x / 0.12.6 | 无状态 JWT，HS256 |
| 密码哈希 | BCryptPasswordEncoder | — | 兼容原 `$2b$12$` 哈希，存量账号无需重置密码 |
| 构建 | Maven | 3.9+ | |

## 目录结构

```
backend-java/
├── pom.xml
├── run.ps1                                   # 启动脚本（dev / prod / build）
├── sql/
│   ├── 01_schema.sql                         # MySQL 建库建表
│   ├── 02_data.sql                           # 存量数据（自动生成）
│   └── tools/gen_data_sql.py                 # 从 SQLite 导出 02_data.sql
├── scripts/
│   └── smoke_test.py                         # 全接口冒烟测试
└── src/
    ├── main/java/com/trailmark/footprint/
    │   ├── FootprintApplication.java
    │   ├── config/                           # 安全、MyBatis-Plus、静态资源、启动初始化
    │   ├── common/                           # 业务异常 + 全局异常处理
    │   ├── security/                         # JWT 签发/校验、认证过滤器
    │   ├── entity/                           # 6 张表的实体
    │   ├── mapper/                           # MyBatis-Plus BaseMapper
    │   ├── dto/                              # 请求/响应 DTO（record）
    │   ├── service/                          # 业务逻辑
    │   ├── controller/                       # 8 个业务控制器 + 健康检查
    │   └── util/                             # 坐标转换、时间工具
    ├── main/resources/
    │   ├── application.yml
    │   └── application-local.yml.example     # 数据库凭据模板（不提交）
    └── test/java/.../
        ├── util/CoordTransformTest.java      # 坐标算法与 Python 版逐位对齐
        └── dto/DtoJsonContractTest.java      # JSON 字段契约
```

## 快速开始

### 1. 配置数据库凭据

```powershell
cd backend-java
Copy-Item src\main\resources\application-local.yml.example src\main\resources\application-local.yml
# 编辑 application-local.yml，填入 MySQL 密码
```

`application-local.yml` 已在 `.gitignore` 中，不会被提交。
也可以不改文件，改用环境变量：`$env:DB_PASSWORD = "你的密码"`。

### 2. 建库、建表、迁移数据

```bash
mysql -u root -p < sql/01_schema.sql                     # 建库 + 6 张表
mysql -u root -p footprint < sql/02_data.sql             # 存量数据

# 只对 SQLite 数据重新导出时才需要
python sql/tools/gen_data_sql.py
```

`02_data.sql` 已包含现有的 48 条标记点、1 个管理员、1 张照片记录。
照片文件需手工复制（`uploads/` 不入版本库）：

```bash
mkdir -p backend-java/uploads/photos
cp ../legacy/backend-python/uploads/photos/* uploads/photos/
```

### 3. 启动

```powershell
.\run.ps1 dev      # 开发模式，前台运行
.\run.ps1 prod     # 打包后以 jar 运行
.\run.ps1 build    # 只打包
```

启动后：

- API + 静态资源：`http://localhost:8000`
- 管理员：`admin@footprint.com` / `admin123`

前端开发模式另开一个终端：

```bash
cd frontend && npm run dev     # http://localhost:5173，/api 已代理到 8000
```

### 4. 验证

```powershell
mvn test                          # 坐标一致性 + JSON 字段契约
python scripts\smoke_test.py      # 全接口冒烟（需服务已启动）
```

冒烟测试会逐个校验登录、CRUD、统计、管理后台、导入导出、照片读取，
并专门断言「广州塔的 WGS-84 坐标转 GCJ-02 后与 Python 版逐位相同」。
测试过程中创建的数据会在结束时清理。

## 配置项

| 配置 | 默认值 | 说明 |
|---|---|---|
| `server.port` | 8000 | |
| `spring.datasource.url` | `jdbc:mysql://127.0.0.1:3306/footprint` | |
| `app.jwt.secret` | `footprint-dev-only-change-in-production` | **仅供本地开发**，环境变量 `SECRET_KEY` 覆盖 |
| `app.jwt.expire-minutes` | 10080 | 7 天 |
| `app.upload.dir` | `./uploads/photos` | 环境变量 `UPLOAD_DIR` 可覆盖 |
| `app.upload.max-size` | 10485760 | 10 MB |
| `app.amap.key` | 空 | 环境变量 `AMAP_KEY` 覆盖；未配置时搜索接口返回 503 |
| `app.frontend-dist` | `../frontend/dist` | 环境变量 `FRONTEND_DIST` 可覆盖 |

## 与 Python 版的对应关系

| Python (FastAPI) | Java (Spring Boot) |
|---|---|
| `main.py` 的 `lifespan` | `config/DataInitializer` |
| `auth.py` | `security/JwtService` + `security/JwtAuthenticationFilter` + `config/SecurityConfig` |
| `routers/auth.py` | `controller/AuthController` + `service/AuthService` |
| `routers/markers.py` | `controller/MarkerController` + `service/MarkerService` |
| `routers/regions.py` | `controller/RegionController` + `service/RegionService` |
| `routers/photos.py` | `controller/PhotoController` + `service/PhotoService` |
| `routers/stats.py` | `controller/StatsController` + `service/StatsService` |
| `routers/admin.py` | `controller/AdminController` + `service/AdminService` |
| `routers/import_export.py` | `controller/ImportExportController` + `service/ImportExportService` |
| `routers/search.py` | `controller/SearchController` + `service/AmapSearchService` |
| Pydantic `schemas.py` | `dto/` 下的 record + Jakarta Validation |
| SQLAlchemy `models.py` | `entity/` + `mapper/` |
| `coord_transform.py` | `util/CoordTransform` |
| `HTTPException` | `common/ApiException` → `GlobalExceptionHandler` |

## 行为差异说明

迁移以「行为完全对齐」为准则，以下是有意为之的差异，逐条列明：

### 必要调整（对外不可见）

1. **`system_config` 列名**：`key` / `value` 在 MySQL 8 中是保留字与非保留关键字，
   改为 `config_key` / `config_value`。接口返回的 `{配置键: 配置值}` 结构不变。
2. **`regions` 唯一约束从应用层下沉到数据库**：加了 `UNIQUE(user_id, adcode)`，
   与原 Python 版的业务校验等价，并发下更可靠。
3. **自动建表改为显式 SQL 脚本**：原版启动时执行 `Base.metadata.create_all`，
   现在要求先跑 `01_schema.sql`。表结构缺失时启动即失败并打印指引，
   避免静默建出与预期不一致的表。

### 缺陷修复（行为会变化）

4. **照片封面上传**
   前端在 multipart 表单里发送 `is_cover=true`，但 Python 版把它声明成了
   **查询参数**（`is_cover: bool = Query(False)`），该参数从未生效 ——
   库里所有照片的 `is_cover` 都是 0。
   Spring 的 `@RequestParam` 会同时从查询串和表单字段绑定，因此 Java 版是
   **修复后**的行为：标记为首张照片时会真正设为封面。

5. **照片读取的路径穿越防护**
   原版直接 `os.path.join(UPLOAD_DIR, filename)`，构造 `../` 文件名可读取任意文件。
   新版校验文件名并确认最终路径仍在上传目录内。

6. **XML 导入的 XXE 加固**
   KML / GPX 是用户上传的文件。Python 用的 ElementTree 默认不解析外部实体，
   Java 的 DOM 解析器默认会，因此显式关闭了外部实体、DTD 加载与 XInclude。

7. **标签解析**
   统计接口按 JSON 解析 `tags`。若按逗号切分，标签本身含逗号时（如 `"美食,探店"`）
   会被错误地拆成两条。

8. **`@Valid` 校验失败的响应**
   原版 FastAPI 返回 422 + `detail` 数组，前端把它直接塞进 toast 会显示成
   `[object Object]`。新版统一为 400 + 字符串 `detail`。

### 未修复、保持原样的问题

9. **CSV 导出无 BOM**：Excel 直接打开会显示乱码，与 Python 版一致。
   如需修复，在 `ImportExportService.exportCsv` 开头加 `\uFEFF` 即可。

10. **`PUT /api/markers/{id}` 只传单个坐标时的偏移**
    原版会用库中另一维的 WGS-84 值参与 GCJ-02 反算，导致二次偏移。
    前端始终同时提交经纬度，因此这条分支不会被触发；本次迁移保持原样。

11. **坐标往返精度**
    `gcj02_to_wgs84` 用单次迭代反算，往返残差约 `1e-4` 度（≈10 米）。
    这是算法固有限制，非实现缺陷，与 Python 版一致。

12. **操作日志从未写入**
    `operation_logs` 表与查询接口都在，但原版没有任何地方写日志（库里 0 行）。
    新版保持同样的只读语义。若需要，用 AOP 切面补写入即可。

## 接口清单

与 Python 版完全一致，参见项目根目录 `README.md` 的「API 文档」一节。

## 运维备注

- **密钥一律不写死在仓库里**。`application.yml` 里的 `app.jwt.secret` 只保留一个
  明确标注「仅供本地开发」的默认值，`app.amap.key` 默认为空。
  真实值通过环境变量（`SECRET_KEY` / `AMAP_KEY`）或 gitignore 掉的
  `application-local.yml` 注入。高德 Key 在
  [控制台](https://console.amap.com/dev/key/app) 申请。
- 未配置高德 Key 时，`GET /api/search/places` 返回 503 与明确的配置指引，
  其余功能（地图、标记、照片、统计、导入导出）不受影响。
- 部署前必须替换的两项：`SECRET_KEY`（不换则任何人都能伪造 token）、
  `app.jwt.secret` 同理；数据库密码不要留在 `application.yml`。
- 数据库中所有时间列均为 **UTC**，与原 `datetime.utcnow()` 的写入口径一致。
- 原 FastAPI 版归档在 `legacy/backend-python/`，只读对照，不参与构建。
