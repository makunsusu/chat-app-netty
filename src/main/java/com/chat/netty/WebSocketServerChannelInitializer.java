package com.chat.netty;

import io.netty.channel.ChannelInitializer;
import io.netty.channel.ChannelPipeline;
import io.netty.channel.socket.SocketChannel;
import io.netty.handler.codec.http.HttpObjectAggregator;
import io.netty.handler.codec.http.HttpServerCodec;
import io.netty.handler.codec.http.websocketx.WebSocketFrameAggregator;
import io.netty.handler.stream.ChunkedWriteHandler;
import lombok.extern.slf4j.Slf4j;

/**
 * WebSocket 服务器的Channel初始化器
 */
@Slf4j
public class WebSocketServerChannelInitializer extends ChannelInitializer<SocketChannel> {
    
    private final ChatWebSocketFrameHandler chatHandler;
    
    // 最大消息大小 10MB
    private static final int MAX_CONTENT_LENGTH = 10 * 1024 * 1024;
    
    public WebSocketServerChannelInitializer(ChatWebSocketFrameHandler chatHandler) {
        this.chatHandler = chatHandler;
    }
    
    @Override
    protected void initChannel(SocketChannel ch) throws Exception {
        ChannelPipeline pipeline = ch.pipeline();
        
        // HTTP编解码
        pipeline.addLast(new HttpServerCodec());
        
        // 块写处理
        pipeline.addLast(new ChunkedWriteHandler());
        
        // HTTP对象聚合 - 增加到10MB支持图片上传
        pipeline.addLast(new HttpObjectAggregator(MAX_CONTENT_LENGTH));
        
        // WebSocket握手处理
        pipeline.addLast(new WebSocketServerProtocolHandler());
        
        // WebSocket帧聚合器 - 支持大消息
        pipeline.addLast(new WebSocketFrameAggregator(MAX_CONTENT_LENGTH));
        
        // WebSocket消息处理
        pipeline.addLast(chatHandler);
        
        log.info("初始化Channel完成，最大消息大小: {}MB", MAX_CONTENT_LENGTH / 1024 / 1024);
    }
}
