"""照片路由：上传、删除、查看"""
import os
import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from database import get_db
from models import Marker, Photo, User
from schemas import PhotoResponse
from auth import get_current_user
from config import UPLOAD_DIR, MAX_UPLOAD_SIZE, ALLOWED_IMAGE_TYPES

router = APIRouter(prefix="/api/photos", tags=["照片"])


@router.post("/upload/{marker_id}", response_model=PhotoResponse)
async def upload_photo(
    marker_id: int,
    file: UploadFile = File(...),
    is_cover: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """上传照片到指定标记点"""
    # 验证标记点归属
    marker = db.query(Marker).filter(
        Marker.id == marker_id,
        Marker.user_id == current_user.id
    ).first()
    if not marker:
        raise HTTPException(status_code=404, detail="标记点不存在")

    # 验证文件类型
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="不支持的图片格式")

    # 读取并验证大小
    content = await file.read()
    if len(content) > MAX_UPLOAD_SIZE:
        raise HTTPException(status_code=400, detail="图片大小不能超过10MB")

    # 生成唯一文件名
    ext = os.path.splitext(file.filename or "image.jpg")[1].lower()
    if ext not in [".jpg", ".jpeg", ".png", ".webp", ".gif"]:
        ext = ".jpg"
    filename = f"{uuid.uuid4().hex}{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)

    # 保存文件
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    with open(filepath, "wb") as f:
        f.write(content)

    # 如果设为封面，取消该标记点的其他封面
    if is_cover:
        db.query(Photo).filter(
            Photo.marker_id == marker_id,
            Photo.is_cover == True
        ).update({"is_cover": False})

    photo = Photo(
        marker_id=marker_id,
        filename=filename,
        original_name=file.filename or "image.jpg",
        file_size=len(content),
        is_cover=is_cover,
        uploaded_at=datetime.utcnow()
    )
    db.add(photo)
    db.commit()
    db.refresh(photo)

    return PhotoResponse(
        id=photo.id,
        marker_id=photo.marker_id,
        filename=photo.filename,
        original_name=photo.original_name,
        file_size=photo.file_size,
        is_cover=photo.is_cover,
        uploaded_at=photo.uploaded_at,
        url=f"/api/photos/file/{filename}"
    )


@router.get("/file/{filename}")
def get_photo_file(filename: str):
    """获取照片文件"""
    filepath = os.path.join(UPLOAD_DIR, filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="照片不存在")
    return FileResponse(filepath)


@router.put("/{photo_id}/cover")
def set_cover(
    photo_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """设为封面照片"""
    photo = db.query(Photo).join(Marker).filter(
        Photo.id == photo_id,
        Marker.user_id == current_user.id
    ).first()
    if not photo:
        raise HTTPException(status_code=404, detail="照片不存在")

    # 取消该标记点的其他封面
    db.query(Photo).filter(
        Photo.marker_id == photo.marker_id,
        Photo.is_cover == True
    ).update({"is_cover": False})

    photo.is_cover = True
    db.commit()
    return {"message": "设置封面成功"}


@router.delete("/{photo_id}")
def delete_photo(
    photo_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """删除照片"""
    photo = db.query(Photo).join(Marker).filter(
        Photo.id == photo_id,
        Marker.user_id == current_user.id
    ).first()
    if not photo:
        raise HTTPException(status_code=404, detail="照片不存在")

    # 删除文件
    filepath = os.path.join(UPLOAD_DIR, photo.filename)
    if os.path.exists(filepath):
        os.remove(filepath)

    db.delete(photo)
    db.commit()
    return {"message": "删除成功"}
