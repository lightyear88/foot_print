"""旅途足迹系统 - FastAPI 主应用"""
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from database import engine, Base, get_db
from models import User, SystemConfig
from auth import hash_password
from config import UPLOAD_DIR, BASE_DIR

# 导入路由
from routers.auth import router as auth_router
from routers.markers import router as markers_router
from routers.regions import router as regions_router
from routers.photos import router as photos_router
from routers.stats import router as stats_router
from routers.admin import router as admin_router
from routers.import_export import router as io_router
from routers.search import router as search_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用启动/关闭生命周期"""
    # 启动时：创建表 + 初始化默认管理员
    Base.metadata.create_all(bind=engine)
    _init_default_admin()
    _init_default_config()
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    yield


def _init_default_admin():
    """初始化默认管理员账户"""
    db = next(get_db())
    try:
        admin = db.query(User).filter(User.email == "admin@footprint.com").first()
        if not admin:
            admin = User(
                email="admin@footprint.com",
                username="管理员",
                password_hash=hash_password("admin123"),
                is_admin=True,
            )
            db.add(admin)
            db.commit()
    finally:
        db.close()


def _init_default_config():
    """初始化默认系统配置"""
    db = next(get_db())
    try:
        defaults = {
            "cluster_radius": "50",
            "max_upload_size_mb": "10",
            "enable_import_export": "true",
            "enable_third_party_login": "false",
        }
        for key, value in defaults.items():
            existing = db.query(SystemConfig).filter(SystemConfig.key == key).first()
            if not existing:
                db.add(SystemConfig(key=key, value=value, description=f"系统配置: {key}"))
        db.commit()
    finally:
        db.close()


app = FastAPI(
    title="履痕 TrailMark",
    description="记录你的旅行履痕，可视化你的世界探索",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 静态文件 - 照片
app.mount("/api/photos/file", StaticFiles(directory=UPLOAD_DIR), name="photos")

# 注册路由
app.include_router(auth_router)
app.include_router(markers_router)
app.include_router(regions_router)
app.include_router(photos_router)
app.include_router(stats_router)
app.include_router(admin_router)
app.include_router(io_router)
app.include_router(search_router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "footprint-api"}


# ========== 前端静态文件服务（生产模式） ==========
FRONTEND_DIR = os.path.join(os.path.dirname(BASE_DIR), "frontend", "dist")
if os.path.exists(FRONTEND_DIR):
    app.mount("/assets", StaticFiles(directory=os.path.join(FRONTEND_DIR, "assets")), name="assets")

    @app.get("/")
    async def serve_root():
        return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        # 跳过 API 和静态文件路径
        if full_path.startswith("api/") or full_path.startswith("assets/"):
            raise HTTPException(status_code=404, detail="Not Found")
        file_path = os.path.join(FRONTEND_DIR, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))
