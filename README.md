# Netty Chat - 基于 Netty + Spring Boot 的实时群聊应用

一个功能完整的 Web 群聊应用，使用 Netty 处理高并发连接，Spring Boot 提供 REST API 和 WebSocket 服务，H2 内嵌数据库持久化消息。

![项目截图](demo/demo01.png)

## 功能特性

- **实时群聊** - 基于 WebSocket 的低延迟消息推送
- **用户注册/登录** - BCrypt 加密存储密码，Token 认证
- **多媒体消息** - 支持文本、图片（Base64）、Emoji 表情
- **聊天记录** - 内存缓存 + H2 数据库双层存储，支持分页查询
- **在线状态** - 实时显示在线用户列表，上下线系统通知
- **自动清理** - 超过 2 天的消息自动从内存中清除，数据库永久保留
- **响应式设计** - 适配 PC、平板、手机

## 技术栈

| 层次 | 技术 | 版本 |
|------|------|------|
| 后端框架 | Spring Boot | 2.7.18 |
| 网络通讯 | Netty | 4.1.108 |
| WebSocket | Spring WebSocket | - |
| 数据库 | H2 (嵌入式) | 2.2.224 |
| ORM | JPA + Hibernate | - |
| 密码加密 | Spring Security Crypto (BCrypt) | - |
| JSON | Gson | 2.10.1 |
| 构建工具 | Maven | 3.6+ |
| Java | JDK | 11+ |

## 快速开始

### 前置条件

- Java 11+
- Maven 3.6+

### 启动应用

```bash
# 克隆项目
git clone https://github.com/<your-username>/chat-app-netty.git
cd chat-app-netty

# 方式一：使用启动脚本（推荐）
# Linux / macOS
chmod +x start.sh
./start.sh

# Windows
start.bat

# 方式二：手动启动
mvn clean package -DskipTests
java -jar target/chat-app-netty-1.0.0.jar

# 方式三：Maven 插件启动（开发用）
mvn spring-boot:run
```

### 访问应用

| 服务 | 地址 |
|------|------|
| Web 界面 | http://localhost:8080 |
| REST API | http://localhost:8080/api/chat |
| WebSocket | ws://localhost:8080/ws |
| H2 控制台 | http://localhost:8080/h2-console |

打开浏览器访问 `http://localhost:8080`，注册账号后即可开始聊天。可以打开多个标签页用不同用户名体验群聊。

## 项目结构

```
chat-app-netty/
├── pom.xml                                    # Maven 配置
├── start.sh / start.bat                       # 启动脚本
├── src/main/java/com/chat/
│   ├── ChatApplication.java                   # Spring Boot 启动类
│   ├── config/
│   │   ├── WebMvcConfig.java                  # MVC + CORS 配置
│   │   └── WebSocketConfig.java               # Spring WebSocket 配置
│   ├── controller/
│   │   └── ChatController.java                # REST API（注册/登录/消息/状态）
│   ├── model/
│   │   └── ChatMessage.java                   # 消息数据模型
│   ├── entity/
│   │   ├── ChatMessageEntity.java             # 消息数据库实体
│   │   └── UserEntity.java                    # 用户数据库实体
│   ├── repository/
│   │   ├── ChatMessageRepository.java         # 消息数据访问
│   │   └── UserRepository.java                # 用户数据访问
│   ├── storage/
│   │   └── ChatMessageStorageService.java     # 消息双层存储服务
│   ├── manager/
│   │   └── UserManager.java                   # 在线用户管理
│   ├── websocket/
│   │   └── SpringWebSocketHandler.java        # Spring WebSocket 消息处理
│   └── netty/
│       ├── WebSocketServer.java               # Netty WebSocket 服务器
│       ├── WebSocketServerChannelInitializer.java
│       ├── WebSocketServerProtocolHandler.java
│       └── ChatWebSocketFrameHandler.java     # Netty 消息处理器
├── src/main/resources/
│   ├── application.properties                 # 应用配置
│   └── static/
│       ├── index.html                         # 前端页面
│       ├── app.js                             # 前端逻辑
│       └── style.css                          # 前端样式
└── src/test/java/com/chat/
    ├── BaseTest.java                          # 测试基类
    └── storage/
        └── ChatMessageStorageServiceTest.java # 存储服务测试
```

## API 接口

### 用户认证

```
POST /api/chat/register        # 注册新用户
POST /api/chat/login           # 用户登录，返回 token
POST /api/chat/verify-token    # 验证 token 有效性
```

### 聊天数据

```
GET  /api/chat/users/online            # 获取在线用户列表
GET  /api/chat/messages/recent?limit=50    # 获取最近消息
GET  /api/chat/messages/history?pageNum=1&pageSize=20  # 分页历史消息
GET  /api/chat/status                  # 服务器状态
GET  /api/chat/check-online?username=xxx   # 检查用户是否在线
POST /api/chat/kick                    # 踢出用户
```

### WebSocket 消息格式

```jsonc
// 登录
{"action": "login", "username": "Alice", "timestamp": 1234567890}

// 发送消息
{"action": "chat", "username": "Alice", "type": "text|image|emoji", "content": "...", "timestamp": 1234567890}

// 查询历史
{"action": "getHistory", "pageNum": 1, "pageSize": 20, "timestamp": 1234567890}
```

## 系统架构

```
浏览器 (HTML/JS/CSS)
    ↕ HTTP + WebSocket
Spring Boot (8080)
    ├── REST API (ChatController)
    ├── Spring WebSocket (/ws → SpringWebSocketHandler)
    └── Netty WebSocket Server (8888, 可选)
            ↓
    ChatMessageStorageService
        ├── 内存缓存 (最近 10,000 条 / 2 天)
        └── H2 数据库 (永久存储)
```

## 配置说明

编辑 `src/main/resources/application.properties`：

```properties
# 服务端口
server.port=8080
websocket.port=8888

# 数据库（H2 文件数据库，自动创建）
spring.datasource.url=jdbc:h2:./chat_db;AUTO_SERVER=TRUE
```

## Docker 部署

```bash
# 构建镜像
docker build -t chat-app-netty .

# 运行
docker run -d -p 8080:8080 -v chat-data:/app/data --name chat-app chat-app-netty

# 或使用 docker-compose
docker-compose up -d
```

## 开发说明

```bash
# 编译
mvn clean compile

# 运行测试
mvn test

# 打包
mvn clean package -DskipTests
```

## 许可证

[MIT License](LICENSE)
