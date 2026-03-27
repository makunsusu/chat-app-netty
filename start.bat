@echo off
REM Netty Chat - 快速启动脚本（Windows）

setlocal enabledelayedexpansion

echo ================================
echo  Netty Chat - 启动中
echo ================================
echo.

REM 检查 Java
java -version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] 未找到 Java，请先安装 JDK 11+
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('java -version 2^>^&1 ^| findstr /R "version"') do set JAVA_VERSION=%%i
echo [OK] %JAVA_VERSION%

REM 检查 Maven
mvn -version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] 未找到 Maven，请先安装 Maven 3.6+
    pause
    exit /b 1
)

echo [OK] Maven 已安装
echo.

REM 编译
echo [..] 正在编译项目...
call mvn clean package -DskipTests -q

if errorlevel 1 (
    echo [ERROR] 编译失败
    pause
    exit /b 1
)

echo [OK] 编译成功
echo.
echo ================================
echo  启动应用
echo ================================
echo.
echo  Web 界面:  http://localhost:8080
echo  REST API:  http://localhost:8080/api/chat
echo  WebSocket: ws://localhost:8080/ws
echo  H2 控制台: http://localhost:8080/h2-console
echo.

java -jar target/chat-app-netty-1.0.0.jar

pause
