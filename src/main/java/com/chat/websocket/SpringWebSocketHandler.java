package com.chat.websocket;

import com.chat.model.ChatMessage;
import com.chat.storage.ChatMessageStorageService;
import com.google.gson.Gson;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.util.*;
import java.util.concurrent.CopyOnWriteArraySet;

@Slf4j
@Component
public class SpringWebSocketHandler extends TextWebSocketHandler {

    @Autowired
    private ChatMessageStorageService storageService;

    private static final Gson gson = new Gson();
    private static final Set<WebSocketSession> sessions = new CopyOnWriteArraySet<>();

    // ===== 供 Controller 调用的静态方法 =====

    /**
     * 获取去重后的在线用户名列表
     */
    public static String[] getOnlineUsernames() {
        LinkedHashSet<String> names = new LinkedHashSet<>();
        for (WebSocketSession s : sessions) {
            if (s.isOpen()) {
                String u = (String) s.getAttributes().get("username");
                if (u != null) names.add(u);
            }
        }
        return names.toArray(new String[0]);
    }

    /**
     * 检查用户名是否在线
     */
    public static boolean isUserOnline(String username) {
        for (WebSocketSession s : sessions) {
            if (s.isOpen()) {
                String u = (String) s.getAttributes().get("username");
                if (username.equals(u)) return true;
            }
        }
        return false;
    }

    /**
     * 踢出指定用户名的所有会话
     */
    public static void kickUser(String username) {
        for (WebSocketSession s : sessions) {
            String u = (String) s.getAttributes().get("username");
            if (username.equals(u) && s.isOpen()) {
                try {
                    ChatMessage msg = ChatMessage.builder()
                            .action("kicked")
                            .content("您的账号已在其他地方登录")
                            .timestamp(System.currentTimeMillis())
                            .build();
                    s.sendMessage(new TextMessage(gson.toJson(msg)));
                    s.close(CloseStatus.NORMAL);
                    log.info("用户 {} 被踢出 (session={})", username, s.getId());
                } catch (Exception e) {
                    log.error("踢出用户 {} 失败", username, e);
                }
            }
        }
    }

    // ===== 连接生命周期 =====

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        sessions.add(session);
        log.info("WebSocket 连接已建立: {}, 当前连接数: {}", session.getId(), sessions.size());
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        try {
            ChatMessage chatMessage = gson.fromJson(message.getPayload(), ChatMessage.class);
            if (chatMessage == null) return;

            String action = chatMessage.getAction();
            if ("login".equals(action)) {
                handleLogin(session, chatMessage);
            } else if ("chat".equals(action)) {
                handleChat(session, chatMessage);
            } else if ("getHistory".equals(action)) {
                handleGetHistory(session, chatMessage);
            } else if ("ping".equals(action)) {
                handlePing(session);
            } else if ("kick".equals(action)) {
                handleKick(chatMessage);
            } else if ("typing".equals(action)) {
                handleTyping(session, chatMessage);
            }
        } catch (Exception e) {
            log.error("处理WebSocket消息异常", e);
        }
    }

    private void handleLogin(WebSocketSession session, ChatMessage message) {
        String username = message.getUsername();
        if (username == null || username.trim().isEmpty()) return;

        session.getAttributes().put("username", username);

        ChatMessage loginMsg = ChatMessage.builder()
                .username(username)
                .type("system")
                .content(username + " 加入了聊天")
                .timestamp(System.currentTimeMillis())
                .action("login")
                .onlineUsers(getOnlineUsernames())
                .build();

        broadcast(loginMsg);
        log.info("用户 {} 登录成功，当前在线: {}", username, Arrays.toString(getOnlineUsernames()));
    }

    private void handleChat(WebSocketSession session, ChatMessage message) {
        String username = (String) session.getAttributes().get("username");
        if (username == null) return;

        message.setUsername(username);
        message.setTimestamp(System.currentTimeMillis());
        message.setOnlineUsers(getOnlineUsernames());
        storageService.saveMessage(message);
        broadcast(message);
    }

    private void handleGetHistory(WebSocketSession session, ChatMessage message) {
        int pageNum = message.getPageNum() != null ? message.getPageNum() : 1;
        int pageSize = message.getPageSize() != null ? message.getPageSize() : 20;

        Map<String, Object> data = storageService.getHistoryMessages(pageNum, pageSize);
        data.put("action", "getHistory");

        try {
            session.sendMessage(new TextMessage(gson.toJson(data)));
        } catch (Exception e) {
            log.error("发送历史记录失败", e);
        }
    }

    private void handlePing(WebSocketSession session) {
        try {
            ChatMessage pong = ChatMessage.builder().action("pong").timestamp(System.currentTimeMillis()).build();
            session.sendMessage(new TextMessage(gson.toJson(pong)));
        } catch (Exception e) {
            log.error("发送心跳响应失败", e);
        }
    }

    private void handleKick(ChatMessage message) {
        String target = message.getUsername();
        if (target != null && !target.isEmpty()) {
            kickUser(target);
        }
    }

    private void handleTyping(WebSocketSession session, ChatMessage message) {
        String username = (String) session.getAttributes().get("username");
        if (username == null) return;
        ChatMessage typingMsg = ChatMessage.builder()
                .action("typing")
                .username(username)
                .timestamp(System.currentTimeMillis())
                .build();
        String json = gson.toJson(typingMsg);
        TextMessage textMessage = new TextMessage(json);
        for (WebSocketSession s : sessions) {
            if (s.isOpen() && s != session) {
                try { s.sendMessage(textMessage); } catch (Exception ignored) {}
            }
        }
    }

    private void broadcast(ChatMessage message) {
        String json = gson.toJson(message);
        TextMessage textMessage = new TextMessage(json);
        for (WebSocketSession s : sessions) {
            if (s.isOpen()) {
                try {
                    s.sendMessage(textMessage);
                } catch (Exception e) {
                    log.error("发送消息给会话 {} 失败", s.getId(), e);
                }
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        String username = (String) session.getAttributes().get("username");
        sessions.remove(session);

        if (username != null) {
            ChatMessage logoutMsg = ChatMessage.builder()
                    .username(username)
                    .type("system")
                    .content(username + " 离开了聊天")
                    .timestamp(System.currentTimeMillis())
                    .action("logout")
                    .onlineUsers(getOnlineUsernames())
                    .build();
            broadcast(logoutMsg);
            log.info("用户 {} 断开连接，当前在线: {}", username, Arrays.toString(getOnlineUsernames()));
        }
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        log.error("WebSocket 传输错误: {}", session.getId(), exception);
    }
}
