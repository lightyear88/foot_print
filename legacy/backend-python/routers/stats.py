"""统计路由"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from database import get_db
from models import Marker, Region, Photo, User
from schemas import StatsResponse
from auth import get_current_user

router = APIRouter(prefix="/api/stats", tags=["统计"])


@router.get("", response_model=StatsResponse)
def get_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """获取当前用户的足迹统计"""
    user_id = current_user.id

    # 标记点和照片数量
    markers = db.query(Marker).filter(Marker.user_id == user_id).all()
    marker_count = len(markers)
    photo_count = db.query(func.count(Photo.id)).join(Marker).filter(
        Marker.user_id == user_id
    ).scalar()

    # 从标记点中统计省份和城市（去重）
    province_set = set()
    city_set = set()
    for m in markers:
        if m.province:
            province_set.add(m.province)
        if m.city:
            city_set.add(m.city)
    province_count = len(province_set)
    city_count = len(city_set)
    district_count = 0  # 区县级从 Region 表统计（如有需要）

    # 按大区分布（华北、华东等）- 从标记点的省份计算
    by_region = []
    region_map = {}
    for p in province_set:
        region_key = _get_china_region(p)
        region_map[region_key] = region_map.get(region_key, 0) + 1
    by_region = [{"name": k, "value": v} for k, v in region_map.items()]

    # 按年份分布
    by_year_map = {}
    for m in markers:
        if m.visit_date and len(m.visit_date) >= 4:
            year = m.visit_date[:4]
            by_year_map[year] = by_year_map.get(year, 0) + 1
    by_year = [{"name": k, "value": v} for k, v in sorted(by_year_map.items())]

    # 按标签分布
    by_tag_map = {}
    for m in markers:
        for tag in (m.tags or []):
            by_tag_map[tag] = by_tag_map.get(tag, 0) + 1
    by_tag = [{"name": k, "value": v} for k, v in sorted(by_tag_map.items(), key=lambda x: -x[1])]

    return StatsResponse(
        province_count=province_count,
        city_count=city_count,
        district_count=district_count,
        marker_count=marker_count,
        photo_count=photo_count,
        by_region=by_region,
        by_year=by_year,
        by_tag=by_tag,
    )


# 中国省份到地理大区的映射
CHINA_REGION_MAP = {
    "北京市": "华北", "天津市": "华北", "河北省": "华北", "山西省": "华北", "内蒙古自治区": "华北",
    "辽宁省": "东北", "吉林省": "东北", "黑龙江省": "东北",
    "上海市": "华东", "江苏省": "华东", "浙江省": "华东", "安徽省": "华东", "福建省": "华东",
    "江西省": "华东", "山东省": "华东",
    "河南省": "华中", "湖北省": "华中", "湖南省": "华中",
    "广东省": "华南", "广西壮族自治区": "华南", "海南省": "华南",
    "重庆市": "西南", "四川省": "西南", "贵州省": "西南", "云南省": "西南", "西藏自治区": "西南",
    "陕西省": "西北", "甘肃省": "西北", "青海省": "西北", "宁夏回族自治区": "西北", "新疆维吾尔自治区": "西北",
    "香港特别行政区": "华南", "澳门特别行政区": "华南", "台湾省": "华东",
}


def _get_china_region(province_name: str) -> str:
    return CHINA_REGION_MAP.get(province_name, "其他")


@router.get("/admin")
def get_admin_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """管理员统计（需管理员权限）"""
    from auth import get_current_admin
    get_current_admin(current_user)

    total_users = db.query(func.count(User.id)).scalar()
    total_markers = db.query(func.count(Marker.id)).scalar()
    total_photos = db.query(func.count(Photo.id)).scalar()
    total_regions = db.query(func.count(Region.id)).scalar()
    active_users = db.query(func.count(User.id)).filter(User.is_active == True).scalar()

    return {
        "total_users": total_users,
        "active_users": active_users,
        "total_markers": total_markers,
        "total_photos": total_photos,
        "total_regions": total_regions,
    }
