# legacy —— 历史归档

本目录保存项目的**历史实现**，仅供对照与回退，**不参与日常开发、构建与部署**。

## 目录内容

| 路径 | 说明 |
|---|---|
| `backend-python/` | 原 Python 后端（FastAPI + SQLAlchemy + SQLite）。2026-06 至 2026-09 的主线实现，2026-10 被 Spring Boot 版取代。含 `footprint.db`（SQLite 原始库，只读参考）与 `routers/`。 |
| `start-python.sh` | 原 Python 版一键启动脚本。路径与硬编码的 macOS npm 路径已修正，但仍需先 `python3 -m venv backend-python/venv`。 |
| `_superseded/` | 被取代的前端组件，如 `StatsPanel.tsx.unused`（功能已并入独立页面 `pages/Stats.tsx`）。 |

## 为什么不直接删

1. **接口契约的参照物**：Java 版是对它行为对齐的重写，两份实现互为对照。
   改 Java 版拿不准某处行为时，这里是唯一的一手依据。
2. **数据溯源**：`footprint.db` 是 48 条存量标记的原始出处，
   `backend-java/sql/02_data.sql` 就是从它导出的。
3. **回退路径**：Java 版万一出现难以排查的问题，还能切回 Python 版跑起来。

## 维护约定

- **只读**。不要在这里修 bug，要修就修 `backend-java/` 下的对应实现。
- 新增功能一律不写进本目录。
- 唯一的例外：`gen_data_sql.py` 需要读 `legacy/backend-python/footprint.db`，
  这条只读依赖是刻意的保留。
- 已移除的敏感配置：高德 API Key 原先硬编码在 `backend-python/routers/search.py`，
  现已改为读 `AMAP_KEY` 环境变量。

## 启动方式（一般用不到）

```bash
cd legacy
python3 -m venv backend-python/venv
backend-python/venv/bin/pip install -r backend-python/requirements.txt
./start-python.sh dev
```

需要先装好前端依赖。数据库用 SQLite，文件已在仓库里，会直接读写原数据——
**建议先复制一份再跑**。
