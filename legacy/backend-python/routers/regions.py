"""行政区路由：标记足迹区域"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from database import get_db
from models import Region, User
from schemas import RegionCreate, RegionBatchCreate, RegionResponse
from auth import get_current_user

router = APIRouter(prefix="/api/regions", tags=["行政区"])


@router.get("", response_model=dict)
def list_regions(
    level: str = Query(None, description="筛选级别: province, city, district"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """获取当前用户的足迹行政区"""
    q = db.query(Region).filter(Region.user_id == current_user.id)
    if level:
        q = q.filter(Region.level == level)
    regions = q.order_by(Region.level, Region.name).all()
    return {
        "items": [RegionResponse.model_validate(r) for r in regions],
        "total": len(regions)
    }


@router.post("", response_model=RegionResponse)
def add_region(
    data: RegionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """添加足迹行政区"""
    existing = db.query(Region).filter(
        Region.user_id == current_user.id,
        Region.adcode == data.adcode
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="该行政区已标记")

    region = Region(
        user_id=current_user.id,
        adcode=data.adcode,
        name=data.name,
        level=data.level,
        color=data.color,
        center_lat=data.center_lat,
        center_lng=data.center_lng,
    )
    db.add(region)
    db.commit()
    db.refresh(region)
    return RegionResponse.model_validate(region)


@router.post("/batch", response_model=dict)
def batch_add_regions(
    data: RegionBatchCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """批量添加足迹行政区"""
    added = 0
    skipped = 0
    for region_data in data.regions:
        existing = db.query(Region).filter(
            Region.user_id == current_user.id,
            Region.adcode == region_data.adcode
        ).first()
        if existing:
            skipped += 1
            continue
        region = Region(
            user_id=current_user.id,
            adcode=region_data.adcode,
            name=region_data.name,
            level=region_data.level,
            color=region_data.color,
            center_lat=region_data.center_lat,
            center_lng=region_data.center_lng,
        )
        db.add(region)
        added += 1
    db.commit()
    return {"added": added, "skipped": skipped, "total": len(data.regions)}


@router.put("/{region_id}", response_model=RegionResponse)
def update_region(
    region_id: int,
    color: str = Query(..., description="新颜色"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """更新行政区颜色"""
    region = db.query(Region).filter(
        Region.id == region_id,
        Region.user_id == current_user.id
    ).first()
    if not region:
        raise HTTPException(status_code=404, detail="行政区不存在")
    region.color = color
    db.commit()
    db.refresh(region)
    return RegionResponse.model_validate(region)


@router.delete("/{region_id}")
def delete_region(
    region_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """删除足迹行政区"""
    region = db.query(Region).filter(
        Region.id == region_id,
        Region.user_id == current_user.id
    ).first()
    if not region:
        raise HTTPException(status_code=404, detail="行政区不存在")
    db.delete(region)
    db.commit()
    return {"message": "删除成功"}
