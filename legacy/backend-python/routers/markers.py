"""标记点路由：CRUD + 搜索"""
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, cast, String
from database import get_db
from models import Marker, User
from schemas import MarkerCreate, MarkerUpdate, MarkerResponse, PhotoResponse, SearchQuery
from auth import get_current_user
from config import PAGE_SIZE
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from coord_transform import wgs84_to_gcj02, gcj02_to_wgs84

router = APIRouter(prefix="/api/markers", tags=["标记点"])


def marker_to_response(marker: Marker) -> MarkerResponse:
    """将 Marker 模型转换为响应，包含照片信息"""
    # WGS-84 → GCJ-02 转换（确保中文底图上位置准确）
    # 注意：不直接修改 marker 对象，而是计算转换后的坐标
    lat = marker.latitude
    lng = marker.longitude
    if lat is not None and lng is not None:
        gcj_lng, gcj_lat = wgs84_to_gcj02(lng, lat)
        lat = gcj_lat
        lng = gcj_lng

    base_url = "/api/photos/file"
    photos = []
    for p in marker.photos:
        photos.append(PhotoResponse(
            id=p.id,
            marker_id=p.marker_id,
            filename=p.filename,
            original_name=p.original_name,
            file_size=p.file_size,
            is_cover=p.is_cover,
            uploaded_at=p.uploaded_at,
            url=f"{base_url}/{p.filename}"
        ))
    return MarkerResponse(
        id=marker.id,
        user_id=marker.user_id,
        name=marker.name,
        latitude=lat,
        longitude=lng,
        province=marker.province or "",
        city=marker.city or "",
        description=marker.description,
        tags=marker.tags or [],
        icon_type=marker.icon_type,
        visit_date=marker.visit_date,
        created_at=marker.created_at,
        updated_at=marker.updated_at,
        photos=photos,
        photo_count=len(photos)
    )


@router.get("", response_model=dict)
def list_markers(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """获取当前用户的所有标记点"""
    markers = db.query(Marker).filter(
        Marker.user_id == current_user.id
    ).order_by(Marker.updated_at.desc()).all()
    return {
        "items": [marker_to_response(m) for m in markers],
        "total": len(markers)
    }


@router.post("", response_model=MarkerResponse)
def create_marker(
    data: MarkerCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """创建新标记点

    前端传来的坐标是 GCJ-02（高德地图坐标系），
    这里转换为 WGS-84 再存入数据库，保持 DB 统一存储 WGS-84。
    读取时 marker_to_response 会转回 GCJ-02。
    """
    db_lng, db_lat = gcj02_to_wgs84(data.longitude, data.latitude)
    marker = Marker(
        user_id=current_user.id,
        name=data.name,
        latitude=db_lat,
        longitude=db_lng,
        province=data.province,
        city=data.city,
        description=data.description,
        tags=data.tags,
        icon_type=data.icon_type,
        visit_date=data.visit_date,
    )
    db.add(marker)
    db.commit()
    db.refresh(marker)
    return marker_to_response(marker)


@router.get("/{marker_id}", response_model=MarkerResponse)
def get_marker(
    marker_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """获取单个标记点详情"""
    marker = db.query(Marker).filter(
        Marker.id == marker_id,
        Marker.user_id == current_user.id
    ).first()
    if not marker:
        raise HTTPException(status_code=404, detail="标记点不存在")
    return marker_to_response(marker)


@router.put("/{marker_id}", response_model=MarkerResponse)
def update_marker(
    marker_id: int,
    data: MarkerUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """更新标记点"""
    marker = db.query(Marker).filter(
        Marker.id == marker_id,
        Marker.user_id == current_user.id
    ).first()
    if not marker:
        raise HTTPException(status_code=404, detail="标记点不存在")

    update_data = data.model_dump(exclude_unset=True)
    # 如果更新了坐标，从 GCJ-02 转 WGS-84 再存
    if "latitude" in update_data or "longitude" in update_data:
        new_lat = update_data.get("latitude", marker.latitude)
        new_lng = update_data.get("longitude", marker.longitude)
        db_lng, db_lat = gcj02_to_wgs84(new_lng, new_lat)
        update_data["latitude"] = db_lat
        update_data["longitude"] = db_lng
    for key, value in update_data.items():
        setattr(marker, key, value)
    marker.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(marker)
    return marker_to_response(marker)


@router.delete("/{marker_id}")
def delete_marker(
    marker_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """删除标记点（同时删除关联照片文件）"""
    import os
    from config import UPLOAD_DIR

    marker = db.query(Marker).filter(
        Marker.id == marker_id,
        Marker.user_id == current_user.id
    ).first()
    if not marker:
        raise HTTPException(status_code=404, detail="标记点不存在")

    # 删除照片文件
    for photo in marker.photos:
        filepath = os.path.join(UPLOAD_DIR, photo.filename)
        if os.path.exists(filepath):
            os.remove(filepath)

    db.delete(marker)
    db.commit()
    return {"message": "删除成功"}


@router.post("/search", response_model=dict)
def search_markers(
    query: SearchQuery,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """搜索标记点"""
    q = db.query(Marker).filter(Marker.user_id == current_user.id)

    if query.keyword:
        keyword = f"%{query.keyword}%"
        q = q.filter(
            or_(
                Marker.name.ilike(keyword),
                Marker.description.ilike(keyword),
                cast(Marker.tags, String).ilike(keyword),
            )
        )

    if query.tags:
        for tag in query.tags:
            q = q.filter(Marker.tags.contains([tag]))

    if query.visit_year:
        q = q.filter(Marker.visit_date.like(f"{query.visit_year}%"))

    total = q.count()
    offset = (query.page - 1) * query.page_size
    markers = q.order_by(Marker.updated_at.desc()).offset(offset).limit(query.page_size).all()

    return {
        "items": [marker_to_response(m) for m in markers],
        "total": total,
        "page": query.page,
        "page_size": query.page_size,
        "total_pages": max(1, (total + query.page_size - 1) // query.page_size)
    }
