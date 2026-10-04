"""管理路由：用户管理、系统配置、操作日志"""
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from database import get_db
from models import User, SystemConfig, OperationLog
from schemas import UserResponse, ConfigUpdate
from auth import get_current_admin, get_current_user

router = APIRouter(prefix="/api/admin", tags=["管理"])


# ========== 用户管理 ==========
@router.get("/users", response_model=dict)
def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str = Query(""),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """列出所有用户"""
    q = db.query(User)
    if search:
        q = q.filter(
            (User.email.contains(search)) | (User.username.contains(search))
        )
    total = q.count()
    users = q.order_by(User.created_at.desc()).offset(
        (page - 1) * page_size
    ).limit(page_size).all()

    return {
        "items": [UserResponse.model_validate(u) for u in users],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size)
    }


@router.put("/users/{user_id}/toggle-active")
def toggle_user_active(
    user_id: int,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """启用/禁用用户"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    user.is_active = not user.is_active
    db.commit()
    return {"message": f"用户已{'启用' if user.is_active else '禁用'}"}


@router.put("/users/{user_id}/toggle-admin")
def toggle_user_admin(
    user_id: int,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """设置/取消管理员"""
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="不能修改自己的管理员状态")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    user.is_admin = not user.is_admin
    db.commit()
    return {"message": f"管理员状态已{'设置' if user.is_admin else '取消'}"}


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """删除用户"""
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="不能删除自己")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    db.delete(user)
    db.commit()
    return {"message": "用户已删除"}


# ========== 系统配置 ==========
@router.get("/config")
def get_config(
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """获取系统配置"""
    configs = db.query(SystemConfig).all()
    return {c.key: c.value for c in configs}


@router.put("/config")
def update_config(
    data: ConfigUpdate,
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """更新系统配置"""
    updates = data.model_dump(exclude_unset=True)
    for key, value in updates.items():
        config = db.query(SystemConfig).filter(SystemConfig.key == key).first()
        if config:
            config.value = str(value)
        else:
            db.add(SystemConfig(key=key, value=str(value)))
    db.commit()
    return {"message": "配置已更新"}


# ========== 操作日志 ==========
@router.get("/logs")
def get_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """获取操作日志"""
    total = db.query(func.count(OperationLog.id)).scalar()
    logs = db.query(OperationLog).order_by(
        OperationLog.created_at.desc()
    ).offset((page - 1) * page_size).limit(page_size).all()

    return {
        "items": [
            {
                "id": log.id,
                "user_id": log.user_id,
                "username": log.username,
                "action": log.action,
                "detail": log.detail,
                "created_at": log.created_at.isoformat() if log.created_at else None
            }
            for log in logs
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size)
    }
