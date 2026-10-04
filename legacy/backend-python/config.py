"""应用配置"""
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# 数据库
DATABASE_URL = f"sqlite:///{os.path.join(BASE_DIR, 'footprint.db')}"

# JWT
SECRET_KEY = os.environ.get("SECRET_KEY", "footprint-secret-key-change-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7天

# 文件上传
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads", "photos")
MAX_UPLOAD_SIZE = 10 * 1024 * 1024  # 10MB
ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
THUMBNAIL_SIZE = (300, 300)

# 聚合配置
CLUSTER_RADIUS = 50  # 像素

# 分页
PAGE_SIZE = 20
