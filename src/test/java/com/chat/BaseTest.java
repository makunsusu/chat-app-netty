package com.chat;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

/**
 * 测试配置基类
 */
@SpringBootTest
@TestPropertySource(properties = {
    "server.port=0",
    "websocket.port=0",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "logging.level.com.chat=DEBUG"
})
public class BaseTest {
}
