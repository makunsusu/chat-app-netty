package com.chat.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 聊天消息模型
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatMessage {
    /** 消息ID */
    private String messageId;
    
    /** 发送者用户名 */
    private String username;
    
    /** 消息类型: text, image, emoji */
    private String type;
    
    /** 消息内容 */
    private String content;
    
    /** 时间戳 */
    private Long timestamp;
    
    /** 所有在线用户列表 */
    private String[] onlineUsers;
    
    /** 操作类型: chat, login, logout, getHistory */
    private String action;
    
    /** 分页参数 - 页码 */
    private Integer pageNum;
    
    /** 分页参数 - 页大小 */
    private Integer pageSize;
}
