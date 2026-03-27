package com.chat.repository;

import com.chat.entity.ChatMessageEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 聊天消息数据库仓储
 */
@Repository
public interface ChatMessageRepository extends JpaRepository<ChatMessageEntity, Long> {
    /**
     * 获取最近的聊天消息
     */
    @Query("SELECT c FROM ChatMessageEntity c WHERE c.createdTime >= ?1 ORDER BY c.timestamp DESC")
    List<ChatMessageEntity> findRecentMessages(LocalDateTime since);
    
    /**
     * 获取指定时间段的聊天消息
     */
    @Query("SELECT c FROM ChatMessageEntity c WHERE c.createdTime >= ?1 AND c.createdTime <= ?2 ORDER BY c.timestamp DESC")
    List<ChatMessageEntity> findMessagesBetween(LocalDateTime start, LocalDateTime end);
    
    /**
     * 获取所有消息
     */
    @Query("SELECT c FROM ChatMessageEntity c ORDER BY c.timestamp DESC")
    List<ChatMessageEntity> findAllOrderByTimestampDesc();
}
