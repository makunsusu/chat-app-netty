package com.chat.config;

import com.chat.websocket.SpringWebSocketHandler;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.standard.ServletServerContainerFactoryBean;

/**
 * Spring WebSocket 配置
 * 在同一HTTP端口上处理WebSocket升级请求
 */
@Slf4j
@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
    
    @Autowired
    private SpringWebSocketHandler webSocketHandler;
    
    // 最大消息大小 10MB
    private static final int MAX_MESSAGE_SIZE = 10 * 1024 * 1024;
    
    // WebSocket 空闲超时时间 30分钟
    private static final long SESSION_IDLE_TIMEOUT = 30 * 60 * 1000L;
    
    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(webSocketHandler, "/ws")
                .setAllowedOrigins("*");
        
        log.info("WebSocket 处理器已注册到 /ws 路径");
    }
    
    /**
     * 配置 WebSocket 容器，增加消息缓冲区大小和超时时间
     */
    @Bean
    public ServletServerContainerFactoryBean createWebSocketContainer() {
        ServletServerContainerFactoryBean container = new ServletServerContainerFactoryBean();
        container.setMaxTextMessageBufferSize(MAX_MESSAGE_SIZE);
        container.setMaxBinaryMessageBufferSize(MAX_MESSAGE_SIZE);
        container.setMaxSessionIdleTimeout(SESSION_IDLE_TIMEOUT); // 30分钟超时
        container.setAsyncSendTimeout(60000L); // 异步发送超时 60秒
        log.info("WebSocket 容器配置完成，最大消息大小: {}MB，空闲超时: {}分钟", 
                MAX_MESSAGE_SIZE / 1024 / 1024, SESSION_IDLE_TIMEOUT / 60000);
        return container;
    }
}
