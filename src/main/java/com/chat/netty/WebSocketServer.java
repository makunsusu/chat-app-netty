package com.chat.netty;

import io.netty.bootstrap.ServerBootstrap;
import io.netty.channel.Channel;
import io.netty.channel.ChannelFuture;
import io.netty.channel.EventLoopGroup;
import io.netty.channel.nio.NioEventLoopGroup;
import io.netty.channel.socket.nio.NioServerSocketChannel;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.annotation.PostConstruct;
import javax.annotation.PreDestroy;

/**
 * WebSocket 服务器
 */
@Slf4j
// @Component  // Disabled: all WebSocket traffic goes through Spring WebSocket on port 8080/ws
public class WebSocketServer {
    
    @Autowired
    private ChatWebSocketFrameHandler chatHandler;
    
    @Value("${websocket.port:8888}")
    private int port;
    
    private EventLoopGroup bossGroup;
    private EventLoopGroup workerGroup;
    private Channel serverChannel;
    
    @PostConstruct
    public void start() {
        new Thread(() -> {
            try {
                bossGroup = new NioEventLoopGroup();
                workerGroup = new NioEventLoopGroup();
                
                ServerBootstrap bootstrap = new ServerBootstrap();
                bootstrap.group(bossGroup, workerGroup)
                        .channel(NioServerSocketChannel.class)
                        .childHandler(new WebSocketServerChannelInitializer(chatHandler));
                
                // 绑定到所有网络接口 (0.0.0.0)
                ChannelFuture future = bootstrap.bind("0.0.0.0", port).sync();
                serverChannel = future.channel();
                
                log.info("WebSocket 服务器启动成功，监听端口: {}", port);
                
                future.channel().closeFuture().sync();
            } catch (Exception e) {
                log.error("WebSocket 服务器启动失败", e);
            } finally {
                shutdown();
            }
        }).start();
    }
    
    @PreDestroy
    public void shutdown() {
        try {
            if (serverChannel != null) {
                serverChannel.close().sync();
            }
        } catch (InterruptedException e) {
            log.error("关闭服务器通道异常", e);
        }
        
        if (bossGroup != null) {
            bossGroup.shutdownGracefully();
        }
        
        if (workerGroup != null) {
            workerGroup.shutdownGracefully();
        }
        
        log.info("WebSocket 服务器已关闭");
    }
}
