"""Pydantic 数据验证模型"""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr, Field


# ========== 认证 ==========
class UserRegister(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    username: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=6, max_length=100)


class UserLogin(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    id: int
    email: str
    username: str
    avatar: str
    is_admin: bool
    is_active: bool
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class UserProfileUpdate(BaseModel):
    username: Optional[str] = Field(None, min_length=2, max_length=100)
    avatar: Optional[str] = None


class PasswordChange(BaseModel):
    old_password: str
    new_password: str = Field(..., min_length=6, max_length=100)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ========== 标记点 ==========
class MarkerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    province: str = ""
    city: str = ""
    description: str = ""
    tags: List[str] = []
    icon_type: str = "default"
    visit_date: str = ""


class MarkerUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    province: Optional[str] = None
    city: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None
    icon_type: Optional[str] = None
    visit_date: Optional[str] = None


class PhotoResponse(BaseModel):
    id: int
    marker_id: int
    filename: str
    original_name: str
    file_size: int
    is_cover: bool
    uploaded_at: Optional[datetime] = None
    url: str = ""

    model_config = {"from_attributes": True}


class MarkerResponse(BaseModel):
    id: int
    user_id: int
    name: str
    latitude: float
    longitude: float
    province: str = ""
    city: str = ""
    description: str
    tags: List[str]
    icon_type: str
    visit_date: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    photos: List[PhotoResponse] = []
    photo_count: int = 0

    model_config = {"from_attributes": True}


# ========== 行政区 ==========
class RegionCreate(BaseModel):
    adcode: str
    name: str
    level: str  # province, city, district
    color: str = "#3498db"
    center_lat: Optional[float] = None
    center_lng: Optional[float] = None


class RegionBatchCreate(BaseModel):
    regions: List[RegionCreate]


class RegionResponse(BaseModel):
    id: int
    adcode: str
    name: str
    level: str
    color: str
    center_lat: Optional[float] = None
    center_lng: Optional[float] = None
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ========== 搜索 ==========
class SearchQuery(BaseModel):
    keyword: str = ""
    tags: Optional[List[str]] = None
    visit_year: Optional[int] = None
    region_level: Optional[str] = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


# ========== 统计 ==========
class StatsResponse(BaseModel):
    province_count: int = 0
    city_count: int = 0
    district_count: int = 0
    marker_count: int = 0
    photo_count: int = 0
    by_region: List[dict] = []
    by_year: List[dict] = []
    by_tag: List[dict] = []


# ========== 系统配置 ==========
class ConfigUpdate(BaseModel):
    cluster_radius: Optional[int] = None
    max_upload_size_mb: Optional[int] = None
    enable_import_export: Optional[bool] = None
    enable_third_party_login: Optional[bool] = None


# ========== 导入导出 ==========
class ImportData(BaseModel):
    format: str  # geojson, kml, gpx
    content: str  # 文件内容
    parse_to_regions: bool = False


class ExportRequest(BaseModel):
    format: str = "geojson"  # geojson, csv, kml
    export_type: str = "all"  # all, markers, regions


# ========== 分页 ==========
class PaginatedResponse(BaseModel):
    items: List
    total: int
    page: int
    page_size: int
    total_pages: int
