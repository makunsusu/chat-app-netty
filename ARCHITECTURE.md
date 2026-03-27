# 系统架构

## 整体架构

```
┌──────────────────────────────────────────────────┐
│              浏览器 (Frontend)                      │
│         HTML5 + CSS3 + JavaScript                  │
│         WebSocket API + Fetch API                  │
└────────────────────┬─────────────────────────────┘
                     │ HTTP / WebSocket
┌────────────────────┴─────────────────────────────┐
│              Spring Boot (8080)                     │
│                                                     │
│  ┌─────────────────┐  ┌──────────────────────┐    │
│  │ ChatController   │  │ SpringWebSocketHandler│    │
│  │ (REST API)       │  │ (/ws)                 │    │
│  └────────┬────────┘  └──────────┬───────────┘    │
│           │                       │                 │
│  ┌────────┴───────────────────────┴──────────┐    │
│  │       ChatMessageStorageService            │    │
│  │       (消息存储 + 缓存管理)                │    │
│  └────────┬────────────────────┬─────────────┘    │
│           │                    │                    │
│  ┌────────┴────────┐  ┌───────┴──────────────┐   │
│  │  内存缓存        │  │  H2 数据库            │   │
│  │  LinkedList      │  │  JPA + Hibernate      │   │
│  │  10K条 / 2天     │  │  永久存储             │   │
│  └─────────────────┘  └──────────────────────┘   │
└──────────────────────────────────────────────────┘
         │
┌────────┴─────────────────────────────────────────┐
│        Netty WebSocket Server (8888, 可选)         │
│        独立的高性能 WebSocket 通道                  │
└──────────────────────────────────────────────────┘
```

## 模块说明

### 控制层

| 类 | 职责 |
|----|------|
| `ChatController` | REST API：用户注册/登录、消息查询、在线状态、踢人 |
| `SpringWebSocketHandler` | Spring WebSocket 消息处理：登录、聊天、历史查询、广播 |

### 数据模型

| 类 | 职责 |
|----|------|
| `ChatMessage` | 运行时消息对象，用于 WebSocket 通信和 API 返回 |
| `ChatMessageEntity` | JPA 实体，映射 `chat_message_history` 表 |
| `UserEntity` | JPA 实体，映射 `chat_user` 表，存储注册用户信息 |

### 业务逻辑

| 类 | 职责 |
|----|------|
| `ChatMessageStorageService` | 核心存储服务：内存缓存 + 数据库双层存储、自动清理、分页查询 |
| `UserManager` | 管理 Netty Channel 与用户名的映射关系 |

### 数据访问

| 类 | 职责 |
|----|------|
| `ChatMessageRepository` | 消息 CRUD，支持时间范围查询和分页 |
| `UserRepository` | 用户 CRUD，按用户名查询 |

### 网络层 (Netty)

| 类 | 职责 |
|----|------|
| `WebSocketServer` | Netty 服务器启动和生命周期管理 |
| `WebSocketServerChannelInitializer` | 配置 Netty Channel Pipeline |
| `WebSocketServerProtocolHandler` | HTTP → WebSocket 升级握手 |
| `ChatWebSocketFrameHandler` | Netty 侧的消息处理 |

### 配置

| 类 | 职责 |
|----|------|
| `WebMvcConfig` | 静态资源映射、CORS 跨域配置 |
| `WebSocketConfig` | Spring WebSocket 注册 `/ws` 端点 |

## 数据流

### 用户注册/登录

```
浏览器 → POST /api/chat/register → ChatController.register()
       → BCrypt 加密密码 → UserRepository.save() → H2 数据库

浏览器 → POST /api/chat/login → ChatController.login()
       → 校验密码 → 生成 Base64 Token → 返回客户端
```

### 发送消息

```
浏览器 → WebSocket TextFrame → SpringWebSocketHandler.handleTextMessage()
       → 解析 JSON → handleChat()
       → ChatMessageStorageService.saveMessage()
           ├→ 写入内存缓存 (LinkedList)
           └→ 写入 H2 数据库 (JPA)
       → broadcast() → 推送给所有在线用户
```

### 查询历史

```
浏览器 → WebSocket {"action":"getHistory"} → handleGetHistory()
       → ChatMessageStorageService.getHistoryMessages(pageNum, pageSize)
       → 从 H2 数据库分页查询 → 返回 JSON
```

## 存储策略

### 内存缓存
- **数据结构**: `LinkedList<ChatMessage>`
- **容量上限**: 10,000 条消息
- **时间窗口**: 最近 2 天
- **清理策略**: 每次写入时检查，移除过期/超量消息

### H2 数据库

```sql
-- 消息表
CREATE TABLE chat_message_history (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(50) NOT NULL,
    type VARCHAR(20) NOT NULL,       -- text / image / emoji
    content CLOB,
    created_time TIMESTAMP NOT NULL,
    timestamp BIGINT NOT NULL
);

-- 用户表
CREATE TABLE chat_user (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(200) NOT NULL,  -- BCrypt hash
    created_time TIMESTAMP NOT NULL
);
```

## 前端结构

| 文件 | 职责 |
|------|------|
| `index.html` | 页面布局：登录/注册面板、聊天区域、用户列表、表情面板 |
| `app.js` | WebSocket 连接管理、消息收发、UI 交互、Token 管理 |
| `style.css` | 响应式样式、动画效果 |
