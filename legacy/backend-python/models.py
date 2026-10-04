"""数据模型"""
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Text, DateTime, Boolean, ForeignKey, JSON
)
from sqlalchemy.orm import relationship
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    username = Column(String(100), nullable=False)
    password_hash = Column(String(255), nullable=False)
    avatar = Column(String(500), default="")
    is_admin = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    markers = relationship("Marker", back_populates="user", cascade="all, delete-orphan")
    regions = relationship("Region", back_populates="user", cascade="all, delete-orphan")


class Marker(Base):
    """地点标记"""
    __tablename__ = "markers"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    province = Column(String(50), default="")   # 省份：四川省/贵州省等
    city = Column(String(50), default="")       # 城市：成都市/贵阳市等
    description = Column(Text, default="")
    tags = Column(JSON, default=[])  # ["景点", "美食", "住宿"] 等
    icon_type = Column(String(50), default="default")  # default, camera, food, hotel, star
    visit_date = Column(String(20), default="")  # "2024-01-15"
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="markers")
    photos = relationship("Photo", back_populates="marker", cascade="all, delete-orphan", order_by="Photo.is_cover.desc(), Photo.uploaded_at.desc()")


class Photo(Base):
    """标记点关联的照片"""
    __tablename__ = "photos"

    id = Column(Integer, primary_key=True, autoincrement=True)
    marker_id = Column(Integer, ForeignKey("markers.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    original_name = Column(String(255), default="")
    file_size = Column(Integer, default=0)
    is_cover = Column(Boolean, default=False)
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    marker = relationship("Marker", back_populates="photos")


class Region(Base):
    """用户标记的行政区"""
    __tablename__ = "regions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    adcode = Column(String(20), nullable=False)  # 行政区代码
    name = Column(String(100), nullable=False)    # 行政区名称
    level = Column(String(10), nullable=False)    # province, city, district
    color = Column(String(20), default="#3498db")
    center_lat = Column(Float, nullable=True)
    center_lng = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="regions")


class SystemConfig(Base):
    """系统配置"""
    __tablename__ = "system_config"

    id = Column(Integer, primary_key=True, autoincrement=True)
    key = Column(String(100), unique=True, nullable=False)
    value = Column(Text, default="")
    description = Column(String(255), default="")


class OperationLog(Base):
    """操作日志"""
    __tablename__ = "operation_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    username = Column(String(100), default="")
    action = Column(String(100), nullable=False)
    detail = Column(Text, default="")
    ip_address = Column(String(50), default="")
    created_at = Column(DateTime, default=datetime.utcnow)
