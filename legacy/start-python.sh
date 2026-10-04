#!/bin/bash
# 履痕 TrailMark —— 【历史归档】原 Python/FastAPI 后端启动脚本
#
# 后端已重写为 Spring Boot（backend-java/），本脚本仅供对照与回退使用。
# 常规开发请用根目录的 backend-java/run.ps1。
#
# 用法（本脚本位于 legacy/ 下）：./start-python.sh [dev|prod]

MODE=${1:-prod}
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/backend-python"
FRONTEND_DIR="$SCRIPT_DIR/../frontend"

# 使用项目的 venv 和 node
PYTHON="$BACKEND_DIR/venv/bin/python"   # 需先 python3 -m venv venv
UVICORN="$BACKEND_DIR/venv/bin/uvicorn"
NPM="${NPM:-npm}"   # 原为写死的 macOS 本机路径

echo "========================================="
echo "  旅途足迹系统 - Footprint Tracker"
echo "========================================="

# 启动后端
start_backend() {
    echo "[1/2] 启动后端服务..."
    cd "$BACKEND_DIR"
    lsof -ti:8000 | xargs kill -9 2>/dev/null
    sleep 1
    nohup "$UVICORN" main:app --host 0.0.0.0 --port 8000 > /tmp/footprint_backend.log 2>&1 &
    echo "  后端已启动 (Port: 8000)"
    sleep 2
}

# 构建并启动前端（生产模式）
start_frontend_prod() {
    echo "[2/2] 构建前端生产版本..."
    cd "$FRONTEND_DIR"
    if [ ! -d "node_modules" ]; then
        "$NPM" install --cache /tmp/npm-cache
    fi
    "$NPM" run build
    echo "  前端构建完成"
    echo ""
    echo "✅ 应用已启动: http://localhost:8000"
    echo "   管理员账号: admin@footprint.com / admin123"
}

# 启动前端开发服务器
start_frontend_dev() {
    echo "[2/2] 启动前端开发服务器..."
    cd "$FRONTEND_DIR"
    if [ ! -d "node_modules" ]; then
        "$NPM" install --cache /tmp/npm-cache
    fi
    "$NPM" run dev &
    echo "  前端开发服务器已启动 (Port: 5173)"
    echo ""
    echo "✅ 应用已启动: http://localhost:5173"
    echo "   管理员账号: admin@footprint.com / admin123"
}

case $MODE in
    dev)
        start_backend
        start_frontend_dev
        wait
        ;;
    prod)
        start_backend
        start_frontend_prod
        wait
        ;;
    *)
        echo "Usage: ./start-python.sh [dev|prod]"
        exit 1
        ;;
esac
