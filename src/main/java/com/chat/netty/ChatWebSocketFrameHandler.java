package com.chat.netty;

import com.chat.manager.UserManager;
import com.chat.model.ChatMessage;
import com.chat.storage.ChatMessageStorageService;
import com.google.gson.Gson;
import io.netty.channel.ChannelHandler;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.SimpleChannelInboundHandler;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * WebSocket 消息处理器
 */
@Slf4j
@Component
@ChannelHandler.Sharable
public class ChatWebSocketFrameHandler extends SimpleChannelInboundHandler<TextWebSocketFrame> {
    
    @Autowired
    private UserManager userManager;
    
    @Autowired
    private ChatMessageStorageService storageService;
    
    private static final Gson gson = new Gson();
    
    @Override
    protected void channelRead0(ChannelHandlerContext ctx, TextWebSocketFrame msg) {
        try {
            String content = msg.text();
            ChatMessage message = gson.fromJson(content, ChatMessage.class);
            
            if (message == null) {
                log.warn("无效的消息格式");
                return;
            }
            
            String action = message.getAction();
            
            if ("login".equals(action)) {
                handleLogin(ctx, message);
            } else if ("chat".equals(action)) {
                handleChat(ctx, message);
            } else if ("getHistory".equals(action)) {
                handleGetHistory(ctx, message);
            } else {
                log.warn("未知的操作: {}", action);
            }
        } catch (Exception e) {
            log.error("处理WebSocket消息异常", e);
        }
    }
    
    /**
     * 处理登录
     */
    private void handleLogin(ChannelHandlerContext ctx, ChatMessage message) {
        String username = message.getUsername();
        
        if (username == null || username.trim().isEmpty()) {
            log.warn("用户名为空");
            return;
        }
        
        userManager.addUser(ctx.channel(), username);
        
        // 广播用户上线消息
        ChatMessage loginMsg = ChatMessage.builder()
                .username(username)
                .type("system")
                .content(username + " 加入了聊天")
                .timestamp(System.currentTimeMillis())
                .action("login")
                .onlineUsers(userManager.getOnlineUsers())
                .build();
        
        broadcast(loginMsg);
        log.info("用户 {} 登录成功，当前在线用户数: {}", username, userManager.getOnlineUserCount());
    }
    
    /**
     * 处理聊天消息
     */
    private void handleChat(ChannelHandlerContext ctx, ChatMessage message) {
        String username = userManager.getUsername(ctx.channel());
        
        if (username == null) {
            log.warn("未登录的用户尝试发送消息");
            return;
        }
        
        message.setUsername(username);
        message.setTimestamp(System.currentTimeMillis());
        message.setOnlineUsers(userManager.getOnlineUsers());
        
        // 保存到存储
        storageService.saveMessage(message);
        
        // 广播消息
        broadcast(message);
        log.info("消息已转发: {} - {}", username, message.getContent());
    }
    
    /**
     * 处理历史记录查询
     */
    private void handleGetHistory(ChannelHandlerContext ctx, ChatMessage message) {
        int pageNum = message.getPageNum() != null ? message.getPageNum() : 1;
        int pageSize = message.getPageSize() != null ? message.getPageSize() : 20;
        
        java.util.Map<String, Object> historyData = storageService.getHistoryMessages(pageNum, pageSize);
        // 添加 action 字段以便前端识别
        historyData.put("action", "getHistory");
        
        // 将历史记录发送给客户端
        String responseJson = gson.toJson(historyData);
        ctx.channel().writeAndFlush(new TextWebSocketFrame(responseJson));
        
        log.info("发送历史记录: 第{}页，共{}条", pageNum, historyData.get("total"));
    }
    
    /**
     * 广播消息给所有客户端
     */
    private void broadcast(ChatMessage message) {
        String json = gson.toJson(message);
        userManager.getChannelGroup().writeAndFlush(new TextWebSocketFrame(json));
    }
    
    @Override
    public void channelInactive(ChannelHandlerContext ctx) {
        String username = userManager.removeUser(ctx.channel());
        
        if (username != null) {
            // 广播用户下线消息
            ChatMessage logoutMsg = ChatMessage.builder()
                    .username(username)
                    .type("system")
                    .content(username + " 离开了聊天")
                    .timestamp(System.currentTimeMillis())
                    .action("logout")
                    .onlineUsers(userManager.getOnlineUsers())
                    .build();
            
            broadcast(logoutMsg);
            log.info("用户 {} 断开连接，当前在线用户数: {}", username, userManager.getOnlineUserCount());
        }
    }
    
    @Override
    public void exceptionCaught(ChannelHandlerContext ctx, Throwable cause) {
        log.error("WebSocket处理异常", cause);
        ctx.close();
    }
}
