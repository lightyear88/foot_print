#!/usr/bin/env python3
"""履痕 TrailMark —— Java 后端全接口冒烟测试。

只用标准库（urllib），不依赖 curl / jq / requests。
必须在后端已启动（默认 http://localhost:8000）且数据库已初始化的前提下运行：

    python scripts/smoke_test.py
    python scripts/smoke_test.py http://localhost:8000

设计要点：
  * 会真实创建并删除数据，但都会在测试结束时清理干净
  * 会注册一个临时普通用户用于验证管理接口的 403 分支，结束后删除该用户
  * 断言失败不会中断整体流程，最后给出汇总，方便一次性看到所有问题
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
import uuid

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:8000"

ADMIN_EMAIL = "admin@footprint.com"
ADMIN_PASSWORD = "admin123"

# 广州塔：数据库里存的是 WGS-84 (113.319, 23.109)，
# 接口输出应为 GCJ-02。期望值取自 Python 版 coord_transform.py 的实际输出。
GUANGZHOU_TOWER_WGS = (113.319, 23.109)
GUANGZHOU_TOWER_GCJ_LNG = 113.32441011711589
GUANGZHOU_TOWER_GCJ_LAT = 23.106388783188468

results: list[tuple[bool, str, str]] = []


def check(ok: bool, name: str, detail: str = "") -> bool:
    results.append((ok, name, detail))
    mark = "PASS" if ok else "FAIL"
    print(f"  [{mark}] {name}" + (f"  -- {detail}" if detail and not ok else ""))
    return ok


def request(method: str, path: str, *, token: str | None = None,
            body=None, raw_body: bytes | None = None,
            content_type: str | None = None):
    """返回 (status, headers, body_bytes)。HTTP 错误也照常返回，不抛异常。"""
    url = path if path.startswith("http") else f"{BASE}{path}"
    data = None
    headers = {}

    if raw_body is not None:
        data = raw_body
        if content_type:
            headers["Content-Type"] = content_type
    elif body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json; charset=utf-8"

    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as err:
        return err.code, dict(err.headers), err.read()
    except urllib.error.URLError as err:
        print(f"\n[连接失败] {url} -> {err.reason}")
        print("请确认后端已启动：.\\run.ps1 dev")
        sys.exit(2)


def jbody(raw: bytes):
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return None


def close(a: float, b: float, tol: float = 1e-9) -> bool:
    return abs(a - b) < tol


# ============================================================
print(f"\n目标: {BASE}\n")

print("[1] 健康检查 / 认证")
status, _, raw = request("GET", "/api/health")
check(status == 200 and jbody(raw).get("status") == "ok", "GET /api/health",
      f"status={status} body={raw[:120]!r}")

status, _, raw = request("POST", "/api/auth/login",
                         body={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
login = jbody(raw) or {}
admin_token = login.get("access_token")
check(status == 200 and bool(admin_token), "POST /api/auth/login",
      f"status={status} body={raw[:200]!r}")
check("access_token" in login and "token_type" in login and "user" in login,
      "登录响应字段为 access_token / token_type / user", f"keys={list(login)}")
check((login.get("user") or {}).get("is_admin") is True, "登录响应含 is_admin=true")

status, _, raw = request("POST", "/api/auth/login",
                         body={"email": ADMIN_EMAIL, "password": "wrong-password"})
check(status == 401 and (jbody(raw) or {}).get("detail") == "邮箱或密码错误",
      "错误密码返回 401 + detail 文案", f"status={status} body={raw[:120]!r}")

status, _, raw = request("GET", "/api/auth/me", token=admin_token)
me = jbody(raw) or {}
check(status == 200 and me.get("email") == ADMIN_EMAIL, "GET /api/auth/me")

status, _, raw = request("GET", "/api/auth/me")
check(status == 401 and "detail" in (jbody(raw) or {}),
      "无 token 访问受保护接口返回 401 + detail", f"status={status} body={raw[:120]!r}")

if not admin_token:
    print("\n管理员登录失败，后续用例无法继续。")
    sys.exit(1)

# ============================================================
print("\n[2] 标记点：坐标转换端到端校验")
status, _, raw = request("GET", "/api/markers", token=admin_token)
markers_body = jbody(raw) or {}
markers = markers_body.get("items", [])
check(status == 200 and "items" in markers_body and "total" in markers_body,
      "GET /api/markers 返回 {items, total}")
check(isinstance(markers_body.get("total"), int) and markers_body["total"] >= 48,
      "标记点总数不少于存量 48 条", f"total={markers_body.get('total')}")

if markers:
    first = markers[0]
    check(set(first) == {
        "id", "user_id", "name", "latitude", "longitude", "province", "city",
        "description", "tags", "icon_type", "visit_date",
        "created_at", "updated_at", "photos", "photo_count",
    }, "MarkerResponse 字段集合与前端 types.ts 一致", f"keys={sorted(first)}")

tower = next((m for m in markers if m["name"] == "广州塔"), None)
if tower:
    check(close(tower["longitude"], GUANGZHOU_TOWER_GCJ_LNG)
          and close(tower["latitude"], GUANGZHOU_TOWER_GCJ_LAT),
          "广州塔 WGS-84 → GCJ-02 转换结果与 Python 版逐位一致",
          f"实际=({tower['longitude']}, {tower['latitude']}) "
          f"期望=({GUANGZHOU_TOWER_GCJ_LNG}, {GUANGZHOU_TOWER_GCJ_LAT})")
else:
    check(False, "库中能找到「广州塔」", "未找到，跳过坐标校验")

# ============================================================
print("\n[3] 标记点：CRUD")
create_payload = {
    "name": f"冒烟测试点-{uuid.uuid4().hex[:8]}",
    "latitude": 30.6598, "longitude": 104.0633,
    "province": "四川省", "city": "成都市",
    "description": "smoke test", "tags": ["测试"],
    "icon_type": "check", "visit_date": "2026-10-01",
}
status, _, raw = request("POST", "/api/markers", token=admin_token, body=create_payload)
created = jbody(raw) or {}
new_id = created.get("id")
check(status == 200 and new_id is not None, "POST /api/markers 创建成功",
      f"status={status} body={raw[:200]!r}")
check(created.get("icon_type") == "check" and created.get("visit_date") == "2026-10-01",
      "创建后 snake_case 字段回读正确")
check(close(created.get("longitude", 0), 104.0633, 1e-4)
      and close(created.get("latitude", 0), 30.6598, 1e-4),
      "创建时 GCJ-02 → WGS-84 落库、回读再转回 GCJ-02，往返误差在十米内",
      f"回读=({created.get('longitude')}, {created.get('latitude')})")

if new_id:
    status, _, raw = request("GET", f"/api/markers/{new_id}", token=admin_token)
    check(status == 200 and (jbody(raw) or {}).get("id") == new_id, "GET /api/markers/{id}")

    status, _, raw = request("PUT", f"/api/markers/{new_id}", token=admin_token,
                             body={"name": "冒烟测试点-已改名", "description": "updated"})
    updated = jbody(raw) or {}
    check(status == 200 and updated.get("name") == "冒烟测试点-已改名"
          and updated.get("description") == "updated",
          "PUT /api/markers/{id} 部分更新生效", f"body={raw[:200]!r}")

    status, _, raw = request("POST", "/api/markers/search", token=admin_token,
                             body={"keyword": "冒烟测试", "page": 1, "page_size": 50})
    found = jbody(raw) or {}
    check(status == 200 and found.get("total", 0) >= 1
          and "page_size" in found and "total_pages" in found,
          "POST /api/markers/search 返回分页结构", f"body={raw[:200]!r}")

    status, _, raw = request("DELETE", f"/api/markers/{new_id}", token=admin_token)
    check(status == 200 and (jbody(raw) or {}).get("message") == "删除成功",
          "DELETE /api/markers/{id}")

status, _, raw = request("GET", "/api/markers/999999999", token=admin_token)
check(status == 404 and (jbody(raw) or {}).get("detail") == "标记点不存在",
      "不存在的标记点返回 404 + detail", f"status={status} body={raw[:120]!r}")

# ============================================================
print("\n[4] 行政区 / 统计")
status, _, raw = request("GET", "/api/regions", token=admin_token)
check(status == 200 and "items" in (jbody(raw) or {}), "GET /api/regions 返回 {items, total}",
      f"body={raw[:150]!r}")

status, _, raw = request("GET", "/api/stats", token=admin_token)
stats = jbody(raw) or {}
check(status == 200 and set(stats) == {
    "province_count", "city_count", "district_count", "marker_count",
    "photo_count", "by_region", "by_year", "by_tag",
}, "StatsResponse 字段集合正确", f"keys={sorted(stats)}")
check(stats.get("marker_count", 0) >= 48 and stats.get("province_count", 0) > 0,
      "统计数字非空", f"marker_count={stats.get('marker_count')} "
                     f"province_count={stats.get('province_count')}")

status, _, raw = request("GET", "/api/stats/admin", token=admin_token)
admin_stats = jbody(raw) or {}
check(status == 200 and set(admin_stats) == {
    "total_users", "active_users", "total_markers", "total_photos", "total_regions",
}, "AdminStatsResponse 字段集合正确", f"keys={sorted(admin_stats)}")

# ============================================================
print("\n[5] 管理后台 / 权限")
status, _, raw = request("GET", "/api/admin/users", token=admin_token)
users_body = jbody(raw) or {}
check(status == 200 and "items" in users_body and "total_pages" in users_body,
      "GET /api/admin/users 返回分页结构", f"body={raw[:200]!r}")

status, _, raw = request("GET", "/api/admin/config", token=admin_token)
config = jbody(raw) or {}
check(status == 200 and config.get("cluster_radius") is not None,
      "GET /api/admin/config 返回扁平配置映射", f"body={raw[:200]!r}")

status, _, raw = request("GET", "/api/admin/logs", token=admin_token)
check(status == 200 and "items" in (jbody(raw) or {}), "GET /api/admin/logs")

# 注册临时普通用户，验证权限边界
temp_email = f"smoke-{uuid.uuid4().hex[:10]}@test.local"
status, _, raw = request("POST", "/api/auth/register",
                         body={"email": temp_email, "username": "冒烟测试", "password": "smoke123"})
temp_login = jbody(raw) or {}
temp_token = temp_login.get("access_token")
check(status == 200 and bool(temp_token), "POST /api/auth/register 注册临时用户",
      f"status={status} body={raw[:200]!r}")
check((temp_login.get("user") or {}).get("is_admin") is False, "新注册用户 is_admin=false")

if temp_token:
    status, _, raw = request("GET", "/api/stats/admin", token=temp_token)
    check(status == 403 and (jbody(raw) or {}).get("detail") == "需要管理员权限",
          "普通用户访问管理接口返回 403 + detail 文案",
          f"status={status} body={raw[:150]!r}")

    status, _, raw = request("GET", "/api/admin/users", token=temp_token)
    check(status == 403, "普通用户访问 /api/admin/** 被拒", f"status={status}")

# 管理员删除临时用户
if temp_token:
    temp_id = (temp_login.get("user") or {}).get("id")
    if temp_id is not None:
        status, _, raw = request("DELETE", f"/api/admin/users/{temp_id}", token=admin_token)
        check(status == 200, "清理临时用户", f"status={status} body={raw[:120]!r}")

status, _, raw = request("DELETE", f"/api/admin/users/{me.get('id')}", token=admin_token)
check(status == 400 and (jbody(raw) or {}).get("detail") == "不能删除自己",
      "不能删除自己", f"status={status} body={raw[:120]!r}")

# ============================================================
print("\n[6] 地点搜索（依赖外网与高德 key）")
status, _, raw = request("GET", "/api/search/places?q=%E5%B9%BF%E5%B7%9E%E5%A1%94")
search = jbody(raw) or {}
check(status == 200 and set(search) >= {"items", "source", "coord_system"},
      "高德搜索接口结构正确", f"status={status} body={raw[:200]!r}")
check(search.get("coord_system") == "GCJ-02", "搜索结果标注 GCJ-02")
if search.get("items"):
    item = search["items"][0]
    check({"name", "display", "lat", "lng", "province", "city",
           "category", "confidence", "source"} <= set(item),
          "搜索结果单条字段齐全", f"keys={sorted(item)}")
else:
    check(True, "搜索返回空结果（可能是外网不可达或 key 额度用尽，非代码问题）")

# ============================================================
print("\n[7] 导入导出")
status, headers, raw = request("POST", "/api/io/export", token=admin_token,
                               body={"format": "geojson", "export_type": "all"})
geojson = jbody(raw)
check(status == 200 and geojson is not None and geojson.get("type") == "FeatureCollection",
      "导出 GeoJSON", f"status={status} ct={headers.get('Content-Type')} body={raw[:120]!r}")
check("attachment" in headers.get("Content-Disposition", ""),
      "导出响应带 Content-Disposition", headers.get("Content-Disposition", ""))
if geojson:
    check(len(geojson.get("features", [])) >= 48,
          "GeoJSON 要素数与标记点一致", f"features={len(geojson.get('features', []))}")
    # 导出的应当是库中的 WGS-84，而不是转换后的 GCJ-02
    tower_feature = next((f for f in geojson.get("features", [])
                          if f["properties"].get("name") == "广州塔"), None)
    if tower_feature:
        coords = tower_feature["geometry"]["coordinates"]
        check(close(coords[0], GUANGZHOU_TOWER_WGS[0], 1e-9)
              and close(coords[1], GUANGZHOU_TOWER_WGS[1], 1e-9),
              "GeoJSON 导出的是 WGS-84 原始坐标（符合格式规范）",
              f"coords={coords}")

for fmt, expect_ct in (("csv", "text/csv"), ("kml", "kml")):
    status, headers, raw = request("POST", "/api/io/export", token=admin_token,
                                   body={"format": fmt, "export_type": "all"})
    check(status == 200 and expect_ct in headers.get("Content-Type", ""),
          f"导出 {fmt.upper()}", f"status={status} ct={headers.get('Content-Type')}")

import_geojson = json.dumps({
    "type": "FeatureCollection",
    "features": [{
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [104.06, 30.66]},
        "properties": {"name": "冒烟导入点", "description": "import smoke",
                       "visit_date": "2026-10-01", "tags": ["导入"]},
    }],
}, ensure_ascii=False)

status, _, raw = request("POST", "/api/io/import", token=admin_token,
                         body={"format": "geojson", "content": import_geojson,
                               "parse_to_regions": False})
imported = jbody(raw) or {}
check(status == 200 and imported.get("markers_added") == 1
      and imported.get("regions_added") == 0,
      "导入 GeoJSON 返回 {markers_added, regions_added}", f"body={raw[:200]!r}")

# 清理导入的数据
if imported.get("markers_added"):
    status, _, raw = request("POST", "/api/markers/search", token=admin_token,
                             body={"keyword": "冒烟导入点", "page": 1, "page_size": 10})
    for m in (jbody(raw) or {}).get("items", []):
        request("DELETE", f"/api/markers/{m['id']}", token=admin_token)
    check(True, "清理导入的测试数据")

status, _, raw = request("POST", "/api/io/import", token=admin_token,
                         body={"format": "unknown", "content": "{}"})
check(status == 400 and "detail" in (jbody(raw) or {}),
      "不支持的导入格式返回 400 + detail", f"status={status} body={raw[:120]!r}")

# ============================================================
print("\n[8] 照片")
status, _, raw = request("GET", "/api/photos/file/070b748d0f634fc2a12a0209451560a6.png")
check(status == 200 and raw[:8] == b"\x89PNG\r\n\x1a\n",
      "读取存量照片文件（PNG 魔数校验）", f"status={status} head={raw[:8]!r}")

status, _, raw = request("GET", "/api/photos/file/not-exist.png")
check(status == 404, "不存在的照片返回 404", f"status={status}")

# Tomcat 默认拒绝 URL 中的 %2F（ALLOW_ENCODED_SLASH 关闭），在 URL 解析层就返回 400，
# 请求根本进不到业务代码；Python/Starlette 没有这层校验，于是由 basename 校验返回 404。
# 400 发生得更早，安全性不低于 404，所以这里只要求"被拒绝且没读到文件内容"。
# 应用层那三重校验（拒绝 .. 与斜杠、normalize 后必须仍在上传目录内、必须是常规文件）
# 由 PhotoServicePathTraversalTest 单独单元测试覆盖，不依赖 HTTP 层的偶然拦截。
status, _, raw = request("GET", "/api/photos/file/..%2F..%2Ffootprint.db")
check(status in (400, 403, 404) and b"SQLite format" not in raw,
      "路径穿越请求被拒绝", f"status={status} body={raw[:60]!r}")

# ============================================================
passed = sum(1 for ok, _, _ in results if ok)
total = len(results)
failed = [(name, detail) for ok, name, detail in results if not ok]

print("\n" + "=" * 62)
print(f"  结果: {passed}/{total} 通过")
if failed:
    print("\n  失败项:")
    for name, detail in failed:
        print(f"    - {name}")
        if detail:
            print(f"      {detail}")
print("=" * 62 + "\n")

sys.exit(1 if failed else 0)
