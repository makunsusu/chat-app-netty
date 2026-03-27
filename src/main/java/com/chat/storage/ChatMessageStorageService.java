package com.chat.storage;

import com.chat.entity.ChatMessageEntity;
import com.chat.model.ChatMessage;
import com.chat.repository.ChatMessageRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 聊天消息存储管理器
 * 实现内存和磁盘双重存储
 */
@Slf4j
@Service
public class ChatMessageStorageService {
    
    private final ChatMessageRepository repository;
    
    // 内存中保存最近48小时的消息
    private final LinkedList<ChatMessage> memoryCache = new LinkedList<>();
    
    // 最大保存2天的消息
    private static final long CACHE_DURATION_MILLIS = 2 * 24 * 60 * 60 * 1000L;
    
    // 内存缓存的最大条数
    private static final int MAX_MEMORY_CACHE_SIZE = 10000;
    
    @Autowired
    public ChatMessageStorageService(ChatMessageRepository repository) {
        this.repository = repository;
        initializeFromDisk();
    }
    
    /**
     * 初始化：从磁盘加载消息到内存
     */
    private void initializeFromDisk() {
        try {
            log.info("从磁盘加载聊天记录...");
            List<ChatMessageEntity> entities = repository.findAllOrderByTimestampDesc();
            
            long currentTime = System.currentTimeMillis();
            
            for (ChatMessageEntity entity : entities) {
                // 只加载2天内的消息
                if (currentTime - entity.getTimestamp() <= CACHE_DURATION_MILLIS) {
                    ChatMessage message = convertEntityToMessage(entity);
                    memoryCache.addFirst(message);
                    
                    if (memoryCache.size() >= MAX_MEMORY_CACHE_SIZE) {
                        break;
                    }
                } else {
                    break;
                }
            }
            
            log.info("成功加载 {} 条聊天记录到内存", memoryCache.size());
        } catch (Exception e) {
            log.error("从磁盘加载消息失败", e);
        }
    }
    
    /**
     * 保存消息到内存和磁盘
     */
    public void saveMessage(ChatMessage message) {
        try {
            // 保存到内存
            memoryCache.addLast(message);
            
            // 清理过期的内存消息
            cleanupExpiredMessages();
            
            // 保存到磁盘
            ChatMessageEntity entity = convertMessageToEntity(message);
            repository.save(entity);
            
            log.debug("消息已保存: {} - {}", message.getUsername(), message.getContent());
        } catch (Exception e) {
            log.error("保存消息失败", e);
        }
    }
    
    /**
     * 获取最近的消息（2天内）
     */
    public List<ChatMessage> getRecentMessages(int limit) {
        List<ChatMessage> result = new ArrayList<>(memoryCache);
        
        if (result.size() > limit) {
            result = result.subList(Math.max(0, result.size() - limit), result.size());
        }
        
        Collections.reverse(result);
        return result;
    }
    
    /**
     * 分页获取历史消息
     */
    public Map<String, Object> getHistoryMessages(int pageNum, int pageSize) {
        Map<String, Object> result = new HashMap<>();
        
        try {
            // 从磁盘查询所有消息
            List<ChatMessageEntity> allMessages = repository.findAllOrderByTimestampDesc();
            
            int total = allMessages.size();
            int totalPages = (total + pageSize - 1) / pageSize;
            
            int startIndex = (pageNum - 1) * pageSize;
            int endIndex = Math.min(startIndex + pageSize, total);
            
            List<ChatMessage> messages = allMessages
                    .subList(startIndex, endIndex)
                    .stream()
                    .map(this::convertEntityToMessage)
                    .collect(Collectors.toList());
            
            Collections.reverse(messages);
            
            result.put("messages", messages);
            result.put("pageNum", pageNum);
            result.put("pageSize", pageSize);
            result.put("total", total);
            result.put("totalPages", totalPages);
            result.put("hasNextPage", pageNum < totalPages);
            
            log.debug("返回历史记录: 第{}页，共{}条", pageNum, total);
        } catch (Exception e) {
            log.error("获取历史消息失败", e);
            result.put("messages", new ArrayList<>());
            result.put("error", e.getMessage());
        }
        
        return result;
    }
    
    /**
     * 清理过期的内存消息
     */
    private void cleanupExpiredMessages() {
        long currentTime = System.currentTimeMillis();
        long expiryTime = currentTime - CACHE_DURATION_MILLIS;
        
        while (!memoryCache.isEmpty() && memoryCache.getFirst().getTimestamp() < expiryTime) {
            memoryCache.removeFirst();
        }
        
        // 如果内存缓存超过最大限制，移除最旧的消息
        while (memoryCache.size() > MAX_MEMORY_CACHE_SIZE) {
            memoryCache.removeFirst();
        }
    }
    
    /**
     * ChatMessage转换为ChatMessageEntity
     */
    private ChatMessageEntity convertMessageToEntity(ChatMessage message) {
        return ChatMessageEntity.builder()
                .username(message.getUsername())
                .type(message.getType())
                .content(message.getContent())
                .timestamp(message.getTimestamp())
                .createdTime(LocalDateTime.now())
                .build();
    }
    
    /**
     * ChatMessageEntity转换为ChatMessage
     */
    private ChatMessage convertEntityToMessage(ChatMessageEntity entity) {
        return ChatMessage.builder()
                .username(entity.getUsername())
                .type(entity.getType())
                .content(entity.getContent())
                .timestamp(entity.getTimestamp())
                .build();
    }
    
    /**
     * 删除所有消息（仅用于测试）
     */
    public void deleteAllMessages() {
        memoryCache.clear();
        repository.deleteAll();
    }
}
