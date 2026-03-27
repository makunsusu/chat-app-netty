package com.chat.storage;

import com.chat.entity.ChatMessageEntity;
import com.chat.model.ChatMessage;
import com.chat.repository.ChatMessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 消息存储服务测试
 */
@SpringBootTest
public class ChatMessageStorageServiceTest {
    
    @Autowired
    private ChatMessageStorageService storageService;
    
    @Autowired
    private ChatMessageRepository repository;
    
    @BeforeEach
    public void setUp() {
        // 清理数据
        storageService.deleteAllMessages();
    }
    
    @Test
    public void testSaveAndRetrieveMessage() {
        ChatMessage message = ChatMessage.builder()
                .username("testuser")
                .type("text")
                .content("Hello World")
                .timestamp(System.currentTimeMillis())
                .build();
        
        storageService.saveMessage(message);
        
        List<ChatMessage> messages = storageService.getRecentMessages(10);
        
        assertNotNull(messages);
        assertEquals(1, messages.size());
        assertEquals("testuser", messages.get(0).getUsername());
        assertEquals("Hello World", messages.get(0).getContent());
    }
    
    @Test
    public void testMultipleMessages() {
        for (int i = 0; i < 5; i++) {
            ChatMessage message = ChatMessage.builder()
                    .username("user" + i)
                    .type("text")
                    .content("Message " + i)
                    .timestamp(System.currentTimeMillis() + i * 1000)
                    .build();
            
            storageService.saveMessage(message);
        }
        
        List<ChatMessage> messages = storageService.getRecentMessages(10);
        assertEquals(5, messages.size());
    }
    
    @Test
    public void testHistoryPagination() {
        // 添加 50 条消息
        for (int i = 0; i < 50; i++) {
            ChatMessage message = ChatMessage.builder()
                    .username("user" + (i % 5))
                    .type("text")
                    .content("Message " + i)
                    .timestamp(System.currentTimeMillis() + i * 1000)
                    .build();
            
            storageService.saveMessage(message);
        }
        
        // 获取第一页
        Map<String, Object> page1 = storageService.getHistoryMessages(1, 10);
        assertEquals(1, page1.get("pageNum"));
        assertEquals(10, page1.get("pageSize"));
        assertEquals(50, page1.get("total"));
        assertEquals(5, page1.get("totalPages"));
        assertTrue((boolean) page1.get("hasNextPage"));
        
        // 获取最后一页
        Map<String, Object> page5 = storageService.getHistoryMessages(5, 10);
        assertEquals(5, page5.get("pageNum"));
        assertFalse((boolean) page5.get("hasNextPage"));
    }
    
    @Test
    public void testDifferentMessageTypes() {
        // 文本消息
        ChatMessage textMsg = ChatMessage.builder()
                .username("user1")
                .type("text")
                .content("Hello")
                .timestamp(System.currentTimeMillis())
                .build();
        
        // 图片消息
        ChatMessage imageMsg = ChatMessage.builder()
                .username("user2")
                .type("image")
                .content("data:image/png;base64,...")
                .timestamp(System.currentTimeMillis() + 1000)
                .build();
        
        // 表情消息
        ChatMessage emojiMsg = ChatMessage.builder()
                .username("user3")
                .type("emoji")
                .content("😀")
                .timestamp(System.currentTimeMillis() + 2000)
                .build();
        
        storageService.saveMessage(textMsg);
        storageService.saveMessage(imageMsg);
        storageService.saveMessage(emojiMsg);
        
        List<ChatMessage> messages = storageService.getRecentMessages(10);
        assertEquals(3, messages.size());
        assertEquals("text", messages.get(0).getType());
        assertEquals("image", messages.get(1).getType());
        assertEquals("emoji", messages.get(2).getType());
    }
    
    @Test
    public void testPersistenceToDatabase() {
        ChatMessage message = ChatMessage.builder()
                .username("dbtest")
                .type("text")
                .content("Database test")
                .timestamp(System.currentTimeMillis())
                .build();
        
        storageService.saveMessage(message);
        
        // 验证数据库中存在记录
        List<ChatMessageEntity> entities = repository.findAllOrderByTimestampDesc();
        
        assertNotNull(entities);
        assertTrue(entities.size() > 0);
        assertTrue(entities.stream()
                .anyMatch(e -> "dbtest".equals(e.getUsername())));
    }
}
