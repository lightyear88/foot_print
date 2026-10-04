"""地点搜索路由 - 使用高德地图 POI 搜索 API

高德 API 返回的是 GCJ-02 坐标，与中国地图瓦片一致，无需额外坐标转换。

【历史归档】本模块属于原 Python 版后端，已被 backend-java/ 取代。
高德 Key 改为从环境变量读取，不再硬编码。
"""
import os
import time
from typing import List, Optional
from fastapi import APIRouter, Query
import httpx

router = APIRouter(prefix="/api/search", tags=["search"])

# 简单内存缓存（key: 查询词, value: (timestamp, results)）
_cache: dict = {}
_CACHE_TTL = 3600   # 正常结果缓存 1 小时
_CACHE_EMPTY_TTL = 60  # 空结果只缓存 60 秒

# 高德地图 API 配置
AMAP_KEY = os.environ.get("AMAP_KEY", "")
AMAP_SEARCH_URL = "https://restapi.amap.com/v3/place/text"
AMAP_HEADERS = {
    "User-Agent": "FootprintTracker/1.0",
    "Accept": "application/json",
}


def _classify_amap(typecode: str, type_str: str) -> tuple[str, float]:
    """根据高德 POI 类型码和类型字符串分类 + 置信度

    高德 typecode 前两位代表大类：
    - 11xxxx = 风景名胜
    - 19xxxx = 地名地址信息（1901=行政区、1902=自然地名等）
    - 10xxxx = 住宿服务
    - 05xxxx = 餐饮服务
    - 15xxxx = 交通设施
    - 06xxxx = 购物服务
    - 14xxxx = 科教文化
    - 07xxxx = 生活服务
    """
    code_prefix = typecode[:2] if len(typecode) >= 2 else ""

    # 风景名胜（5A景区、公园、寺庙等）
    if code_prefix == "11":
        return "attraction", 0.95

    # 自然地名：山/峰/岭/峡/谷/湖/海/岛/草原/沙漠/森林/瀑布/冰川
    if typecode.startswith("1902") or typecode.startswith("1903") or typecode.startswith("1904"):
        return "attraction", 0.92

    # 热点地名（商圈、地标区域）
    if typecode.startswith("1907"):
        return "place", 0.78

    # 行政区划
    if typecode.startswith("1901"):
        return "city", 0.85

    # 住宿服务
    if code_prefix == "10":
        return "building", 0.75

    # 餐饮服务
    if code_prefix == "05":
        return "place", 0.65

    # 交通设施（火车站/机场/地铁站）
    if code_prefix == "15":
        # 火车站/机场 vs 公交站 → 分开处理
        if any(k in type_str for k in ("火车站", "机场", "高铁")):
            return "building", 0.72
        return "place", 0.55

    # 购物服务
    if code_prefix == "06":
        return "place", 0.6

    # 科教文化（博物馆、展览馆等）
    if code_prefix == "14":
        if any(k in type_str for k in ("博物馆", "展览馆", "纪念馆")):
            return "attraction", 0.8
        return "building", 0.7

    # 生活服务
    if code_prefix == "07":
        return "other", 0.5

    return "other", 0.5


def _filter_relevant(pois: list) -> list:
    """过滤掉明显不相关的 POI 类型（纯公交站、停车场、厕所等）

    仅当搜索结果 > 6 条时才过滤，确保小结果集也能展示。
    """
    if len(pois) <= 6:
        return pois

    exclude_prefixes = {
        "150700",  # 公交车站
        "150900",  # 停车场
        "200300",  # 公共厕所
        "080200",  # 加油站
        "170300",  # 收费站
    }

    filtered = [p for p in pois if p.get("typecode", "")[:6] not in exclude_prefixes]
    # 如果过滤后太少，回退到不过滤
    if len(filtered) < 3:
        return pois
    return filtered


@router.get("/places")
async def search_places(q: str = Query(..., min_length=1, max_length=100)):
    """使用高德地图 POI 搜索地点

    返回结果按置信度排序（景点 > 自然地名 > 建筑 > 其他）。
    坐标系统：GCJ-02（火星坐标系，与前端高德瓦片一致）。
    """
    q = q.strip()
    if not q:
        return {"items": [], "source": "amap", "coord_system": "GCJ-02"}

    # 查缓存
    cache_key = q.lower()
    now = time.time()
    if cache_key in _cache:
        ts, items = _cache[cache_key]
        ttl = _CACHE_EMPTY_TTL if not items else _CACHE_TTL
        if now - ts < ttl:
            return {"items": items, "cached": True, "source": "amap", "coord_system": "GCJ-02"}

    try:
        async with httpx.AsyncClient(timeout=8.0, trust_env=False) as client:
            r = await client.get(
                AMAP_SEARCH_URL,
                params={
                    "keywords": q,
                    "output": "JSON",
                    "key": AMAP_KEY,
                    "offset": 25,
                    "page": 1,
                    "extensions": "base",
                },
                headers=AMAP_HEADERS,
            )

            if r.status_code != 200:
                _cache[cache_key] = (now, [])
                return {"items": [], "source": "amap", "coord_system": "GCJ-02"}

            data = r.json()
            if data.get("status") != "1":
                _cache[cache_key] = (now, [])
                return {"items": [], "source": "amap", "coord_system": "GCJ-02"}

            pois = data.get("pois", [])

            # 过滤不相关类型
            pois = _filter_relevant(pois)

            results = []
            for poi in pois:
                name = poi.get("name", "")
                location = poi.get("location", "")

                if not location or "," not in location:
                    continue

                lng_str, lat_str = location.split(",", 1)
                try:
                    lng = float(lng_str)
                    lat = float(lat_str)
                except ValueError:
                    continue

                address = poi.get("address", "")
                pname = poi.get("pname", "")
                cityname = poi.get("cityname", "")
                adname = poi.get("adname", "")

                # 构建显示文本
                display_parts = []
                if pname:
                    display_parts.append(pname)
                if cityname:
                    # 避免省和市同名时重复（如「北京市, 北京市」）
                    if cityname != pname:
                        display_parts.append(cityname)
                if adname:
                    display_parts.append(adname)
                if address:
                    display_parts.append(address)
                display = " · ".join(display_parts) if display_parts else name

                typecode = poi.get("typecode", "")
                type_str = poi.get("type", "")
                category, confidence = _classify_amap(typecode, type_str)

                # 如果 name 和查询词完全匹配，提高置信度
                if name == q:
                    confidence = min(1.0, confidence + 0.1)
                elif len(q) >= 2 and q in name:
                    confidence = min(1.0, confidence + 0.05)

                # 如果有评分，略微提高置信度
                biz_ext = poi.get("biz_ext", {})
                rating = biz_ext.get("rating") if biz_ext else None

                result = {
                    "name": name,
                    "display": display,
                    "lat": lat,
                    "lng": lng,
                    "province": pname,
                    "city": cityname,
                    "category": category,
                    "confidence": round(confidence, 2),
                    "source": "amap",
                }

                # 可选字段
                photos = poi.get("photos", [])
                if photos:
                    result["photo"] = photos[0].get("url", "")

                if rating:
                    try:
                        result["rating"] = float(rating)
                    except (ValueError, TypeError):
                        pass

                keytag = poi.get("keytag", "")
                if keytag:
                    result["keytag"] = keytag

                results.append(result)

            # 按置信度降序排列
            results.sort(key=lambda x: x["confidence"], reverse=True)

            # 限制返回数量
            final = results[:12]
            _cache[cache_key] = (now, final)

            return {
                "items": final,
                "cached": False,
                "source": "amap",
                "coord_system": "GCJ-02",
            }

    except Exception as e:
        print(f"[Amap] search error: {e}")
        _cache[cache_key] = (now, [])
        return {"items": [], "source": "amap", "coord_system": "GCJ-02"}
