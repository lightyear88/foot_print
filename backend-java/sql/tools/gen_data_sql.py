#!/usr/bin/env python3
"""把 Python 版 SQLite 数据库（backend/footprint.db）导出为 MySQL 可执行的 SQL。

设计取舍：只依赖标准库（sqlite3 / json），产出的是一个自包含的 02_data.sql，
执行迁移时不需要装任何 Python 数据库驱动，也不需要 Python 连接 MySQL。

用法：
    python sql/tools/gen_data_sql.py
    # 然后在 backend-java 目录下执行
    mysql -u root -p footprint < sql/02_data.sql

与 Python 版 SQLAlchemy 模型的差异在导出阶段处理：
    * system_config.key/value  → config_key/config_value（MySQL 8 保留字）
    * tags 文本               → 解析后重新序列化，交给 MySQL 校验为合法 JSON
    * 时间戳                  → SQLite 的 'YYYY-MM-DD HH:MM:SS.ffffff' 与
                                 MySQL DATETIME(6) 完全兼容，原样输出
"""

from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path

# 导出顺序必须满足外键依赖：父表在前
TABLES = [
    ("users", ["id", "email", "username", "password_hash", "avatar",
               "is_admin", "is_active", "created_at", "updated_at"]),
    ("markers", ["id", "user_id", "name", "latitude", "longitude",
                 "province", "city", "description", "tags",
                 "icon_type", "visit_date", "created_at", "updated_at"]),
    ("photos", ["id", "marker_id", "filename", "original_name",
                "file_size", "is_cover", "uploaded_at"]),
        ("regions", ["id", "user_id", "adcode", "name", "level", "color",
                     "center_lat", "center_lng", "created_at"]),
        # 注意这里写的是 SQLite 源库的列名（key / value），
        # 目标库列名由 COLUMN_RENAMES 映射为 config_key / config_value
        ("system_config", ["id", "key", "value", "description"]),
    ("operation_logs", ["id", "user_id", "username", "action", "detail",
                        "ip_address", "created_at"]),
]

# 列名映射：源库列名 → 目标库列名
COLUMN_RENAMES = {
    ("system_config", "key"): "config_key",
    ("system_config", "value"): "config_value",
}

# JSON 列：解析后重新序列化，确保 MySQL 能校验通过
JSON_COLUMNS = {
    ("markers", "tags"),
}


def quote_string(value: str) -> str:
    """转义为 MySQL 字符串字面量。

    反斜杠与单引号同时转义，因此在 NO_BACKSLASH_ESCAPES 开或关的情况下都正确。
    """
    escaped = value.replace("\\", "\\\\").replace("'", "''")
    return f"'{escaped}'"


def format_value(table: str, column: str, value):
    if value is None:
        return "NULL"

    if (table, column) in JSON_COLUMNS:
        # 源库里是 JSON 文本；解析后重新序列化（ensure_ascii=False 保留中文）
        try:
            parsed = json.loads(value) if isinstance(value, str) else value
        except (json.JSONDecodeError, TypeError):
            parsed = []
        return quote_string(json.dumps(parsed, ensure_ascii=False))

    if isinstance(value, bool):
        return "1" if value else "0"

    if isinstance(value, (int, float)):
        return repr(value)

    return quote_string(str(value))


def target_columns(table: str, columns: list[str]) -> list[str]:
    return [COLUMN_RENAMES.get((table, col), col) for col in columns]


def build_insert(table: str, columns: list[str], rows: list[tuple]) -> str:
    if not rows:
        return ""

    columns_sql = ", ".join(f"`{c}`" for c in target_columns(table, columns))
    value_lines = []
    for row in rows:
        cells = ", ".join(
            format_value(table, col, val) for col, val in zip(columns, row)
        )
        value_lines.append(f"  ({cells})")
    body = ",\n".join(value_lines)
    return f"INSERT INTO `{table}` ({columns_sql}) VALUES\n{body};\n"


def find_project_root(start: Path) -> Path:
    """向上找到同时包含 legacy/ 与 backend-java/ 的项目根目录。"""
    for candidate in [start, *start.parents]:
        if (candidate / "legacy" / "backend-python" / "footprint.db").is_file():
            return candidate
    raise FileNotFoundError(
        f"从 {start} 向上未能找到 legacy/backend-python/footprint.db，请确认脚本位置未被移动"
    )


def main() -> int:
    script_dir = Path(__file__).resolve().parent
    project_root = find_project_root(script_dir)
    sqlite_path = project_root / "legacy" / "backend-python" / "footprint.db"
    output_path = Path(__file__).resolve().parents[1] / "02_data.sql"

    if not sqlite_path.is_file():
        print(f"[ERROR] 找不到 SQLite 数据库: {sqlite_path}", file=sys.stderr)
        return 1

    conn = sqlite3.connect(sqlite_path)
    conn.row_factory = sqlite3.Row

    # ---------- 外键完整性预检 ----------
    problems: list[str] = []

    marker_ids = {r[0] for r in conn.execute("SELECT id FROM markers")}
    for row in conn.execute("SELECT id, marker_id FROM photos"):
        if row["marker_id"] not in marker_ids:
            problems.append(
                f"photos.id={row['id']} 引用了不存在的 markers.id={row['marker_id']}"
            )

    user_ids = {r[0] for r in conn.execute("SELECT id FROM users")}
    for table in ("markers", "regions"):
        for row in conn.execute(f"SELECT id, user_id FROM {table}"):
            if row["user_id"] not in user_ids:
                problems.append(
                    f"{table}.id={row['id']} 引用了不存在的 users.id={row['user_id']}"
                )

    if problems:
        print("[ERROR] 源库存在外键悬空记录，导入 MySQL 会被外键约束拒绝：")
        for problem in problems:
            print(f"        - {problem}")
        print("        请先在 SQLite 中清理这些记录，或临时改用无外键的表结构。")
        return 1

    # ---------- 生成 SQL ----------
    parts = [
        "-- ============================================================",
        "-- 履痕 TrailMark —— 存量数据（由 legacy/backend-python/footprint.db 导出）",
        "-- 自动生成，请勿手工编辑；如需重新导出请执行：",
        "--   python sql/tools/gen_data_sql.py",
        "--",
        "-- 执行方式：",
        "--   mysql -u root -p footprint < sql/02_data.sql",
        "-- ============================================================",
        "",
        "SET NAMES utf8mb4;",
        "SET FOREIGN_KEY_CHECKS = 0;",
        "",
    ]

    summary: list[str] = []
    max_ids: dict[str, int] = {}

    for table, columns in TABLES:
        rows = conn.execute(
            f"SELECT {', '.join(columns)} FROM {table} ORDER BY id"
        ).fetchall()
        if not rows:
            summary.append(f"  {table:<16} 0 行")
            continue

        # SQLite 里某些历史列可能不存在（如后来 ALTER 加上的），做一次健壮性处理
        existing = {r[1] for r in conn.execute(f"PRAGMA table_info({table})")}
        usable = [c for c in columns if c in existing]
        if len(usable) != len(columns):
            missing = set(columns) - set(usable)
            print(f"[WARN] {table} 缺少列 {sorted(missing)}，这些列将使用默认值")
            rows = conn.execute(
                f"SELECT {', '.join(usable)} FROM {table} ORDER BY id"
            ).fetchall()
            columns = usable

        parts.append(build_insert(table, columns, [tuple(r) for r in rows]))
        max_ids[table] = max(r["id"] for r in rows)
        summary.append(f"  {table:<16} {len(rows)} 行")

    # ---------- 重置自增起始值 ----------
    # 必须大于已插入的最大 id，否则后续插入会撞主键
    parts.append("")
    parts.append("-- 把自增起点推到存量数据之后，避免新记录与既有 id 冲突")
    for table, max_id in max_ids.items():
        parts.append(f"ALTER TABLE `{table}` AUTO_INCREMENT = {max_id + 1};")

    parts.append("")
    parts.append("SET FOREIGN_KEY_CHECKS = 1;")
    parts.append("")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(parts), encoding="utf-8")

    print("导出完成：")
    print("\n".join(summary))
    print(f"\n输出文件：{output_path}")
    print("下一步：")
    print("  mysql -u root -p < sql/01_schema.sql")
    print("  mysql -u root -p footprint < sql/02_data.sql")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
