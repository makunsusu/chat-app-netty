# 部署指南

## 环境要求

- **Java**: JDK 11+
- **Maven**: 3.6+
- **内存**: 512MB+
- **系统**: Windows / macOS / Linux

## 本地开发

### 使用启动脚本

```bash
# Linux / macOS
chmod +x start.sh
./start.sh

# Windows
start.bat
```

脚本会自动检查环境、编译项目并启动应用。

### 手动启动

```bash
mvn clean package -DskipTests
java -jar target/chat-app-netty-1.0.0.jar
```

启动后访问 http://localhost:8080

## Docker 部署

项目根目录已提供 `Dockerfile` 和 `docker-compose.yml`。

### 单容器运行

```bash
# 构建镜像（多阶段构建，内含 Maven 编译）
docker build -t chat-app-netty:1.0.0 .

# 运行
docker run -d \
  -p 8080:8080 \
  -p 8888:8888 \
  --name chat-app \
  chat-app-netty:1.0.0
```

### Docker Compose

```bash
docker-compose up -d
```

## Linux 系统服务

### 1. 上传 JAR 包

```bash
mkdir -p /opt/chat-app
cp target/chat-app-netty-1.0.0.jar /opt/chat-app/
```

### 2. 创建 systemd 服务

```bash
sudo tee /etc/systemd/system/chat-app.service > /dev/null <<EOF
[Unit]
Description=Netty Chat Application
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/chat-app
ExecStart=/usr/bin/java -Xmx512m -Xms256m -jar /opt/chat-app/chat-app-netty-1.0.0.jar
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
```

### 3. 启动服务

```bash
sudo systemctl daemon-reload
sudo systemctl enable chat-app
sudo systemctl start chat-app
sudo systemctl status chat-app
```

## Nginx 反向代理

```nginx
server {
    listen 80;
    server_name chat.example.com;

    # HTTP 请求
    location / {
        proxy_pass http://localhost:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # WebSocket
    location /ws {
        proxy_pass http://localhost:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

### HTTPS (Let's Encrypt)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d chat.example.com
```

## 配置调优

### JVM 参数

```bash
java -jar chat-app-netty-1.0.0.jar \
  -Xmx1g \
  -Xms512m \
  -XX:+UseG1GC
```

### 应用配置 (`application.properties`)

```properties
# 端口
server.port=8080
websocket.port=8888

# 数据库连接池
spring.datasource.hikari.maximum-pool-size=20
spring.datasource.hikari.minimum-idle=5

# 生产环境关闭 H2 控制台
spring.h2.console.enabled=false

# 日志级别
logging.level.root=WARN
logging.level.com.chat=INFO
```

## 数据备份

```bash
# 备份数据库文件
cp chat_db.mv.db chat_db.mv.db.bak

# 恢复
cp chat_db.mv.db.bak chat_db.mv.db
```

## 故障排查

### 端口被占用

```bash
# Linux/macOS
lsof -i :8080
kill -9 <PID>

# Windows
netstat -ano | findstr :8080
taskkill /PID <PID> /F
```

### WebSocket 连接失败

1. 确认应用已启动
2. 检查防火墙是否开放端口
3. 浏览器 F12 → Network 标签查看 WebSocket 状态
4. 如果使用 Nginx，确认 WebSocket 代理配置正确

### 内存不足

```bash
# 增加 JVM 堆内存
java -Xmx1g -jar chat-app-netty-1.0.0.jar
```
