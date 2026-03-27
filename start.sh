#!/bin/bash

# Netty Chat - 快速启动脚本

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

echo "================================"
echo " Netty Chat - 启动中"
echo "================================"
echo ""

# 检查 Java
if ! command -v java &> /dev/null; then
    echo "[ERROR] 未找到 Java，请先安装 JDK 11+"
    exit 1
fi
echo "[OK] $(java -version 2>&1 | head -n 1)"

# 检查 Maven
if ! command -v mvn &> /dev/null; then
    echo "[ERROR] 未找到 Maven，请先安装 Maven 3.6+"
    exit 1
fi
echo "[OK] $(mvn -v 2>&1 | head -n 1)"
echo ""

# 编译
echo "[..] 正在编译项目..."
mvn clean package -DskipTests -q

echo "[OK] 编译成功"
echo ""
echo "================================"
echo " 启动应用"
echo "================================"
echo ""
echo " Web 界面:  http://localhost:8080"
echo " REST API:  http://localhost:8080/api/chat"
echo " WebSocket: ws://localhost:8080/ws"
echo " H2 控制台: http://localhost:8080/h2-console"
echo ""

java -jar target/chat-app-netty-1.0.0.jar
