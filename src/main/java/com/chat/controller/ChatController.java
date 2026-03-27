package com.chat.controller;

import com.chat.entity.UserEntity;
import com.chat.repository.UserRepository;
import com.chat.storage.ChatMessageStorageService;
import com.chat.websocket.SpringWebSocketHandler;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

@Slf4j
@RestController
@RequestMapping("/api/chat")
@CrossOrigin(origins = "*")
public class ChatController {

    @Autowired
    private ChatMessageStorageService storageService;

    @Autowired
    private UserRepository userRepository;

    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@RequestBody Map<String, String> request) {
        Map<String, Object> response = new HashMap<>();
        String username = request.get("username");
        String password = request.get("password");

        if (username == null || username.trim().isEmpty()) {
            response.put("success", false);
            response.put("message", "用户名不能为空");
            return ResponseEntity.ok(response);
        }
        if (username.trim().length() > 20) {
            response.put("success", false);
            response.put("message", "用户名不能超过20个字符");
            return ResponseEntity.ok(response);
        }
        if (password == null || password.isEmpty()) {
            response.put("success", false);
            response.put("message", "密码不能为空");
            return ResponseEntity.ok(response);
        }
        if (userRepository.existsByUsername(username.trim())) {
            response.put("success", false);
            response.put("message", "用户名已存在");
            return ResponseEntity.ok(response);
        }

        UserEntity user = UserEntity.builder()
                .username(username.trim())
                .password(passwordEncoder.encode(password))
                .createdTime(LocalDateTime.now())
                .build();
        userRepository.save(user);
        log.info("新用户注册: {}", username.trim());

        response.put("success", true);
        response.put("message", "注册成功");
        return ResponseEntity.ok(response);
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, String> request) {
        Map<String, Object> response = new HashMap<>();
        String username = request.get("username");
        String password = request.get("password");

        if (username == null || username.trim().isEmpty() || password == null) {
            response.put("success", false);
            response.put("message", "用户名或密码不能为空");
            return ResponseEntity.ok(response);
        }

        Optional<UserEntity> userOpt = userRepository.findByUsername(username.trim());
        if (userOpt.isEmpty()) {
            response.put("success", false);
            response.put("message", "用户不存在，请先注册");
            return ResponseEntity.ok(response);
        }
        if (!passwordEncoder.matches(password, userOpt.get().getPassword())) {
            response.put("success", false);
            response.put("message", "密码错误");
            return ResponseEntity.ok(response);
        }

        String token = java.util.Base64.getEncoder().encodeToString(
                (username.trim() + ":" + System.currentTimeMillis()).getBytes());

        response.put("success", true);
        response.put("username", username.trim());
        response.put("token", token);
        log.info("用户登录: {}", username.trim());
        return ResponseEntity.ok(response);
    }

    @PostMapping("/verify-token")
    public ResponseEntity<Map<String, Object>> verifyToken(@RequestBody Map<String, String> request) {
        Map<String, Object> response = new HashMap<>();
        String token = request.get("token");

        if (token == null || token.isEmpty()) {
            response.put("valid", false);
            return ResponseEntity.ok(response);
        }

        try {
            String decoded = new String(java.util.Base64.getDecoder().decode(token));
            String username = decoded.split(":")[0];
            if (username != null && userRepository.existsByUsername(username)) {
                response.put("valid", true);
                response.put("username", username);
            } else {
                response.put("valid", false);
            }
        } catch (Exception e) {
            response.put("valid", false);
        }
        return ResponseEntity.ok(response);
    }

    @GetMapping("/users/online")
    public ResponseEntity<Map<String, Object>> getOnlineUsers() {
        Map<String, Object> response = new HashMap<>();
        String[] users = SpringWebSocketHandler.getOnlineUsernames();
        response.put("users", users);
        response.put("count", users.length);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/messages/recent")
    public ResponseEntity<Map<String, Object>> getRecentMessages(
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        Map<String, Object> response = new HashMap<>();
        response.put("messages", storageService.getRecentMessages(limit));
        response.put("count", Math.min(limit, storageService.getRecentMessages(limit).size()));
        return ResponseEntity.ok(response);
    }

    @GetMapping("/messages/history")
    public ResponseEntity<Map<String, Object>> getHistoryMessages(
            @RequestParam(value = "pageNum", defaultValue = "1") int pageNum,
            @RequestParam(value = "pageSize", defaultValue = "20") int pageSize) {
        if (pageNum < 1) pageNum = 1;
        if (pageSize < 1 || pageSize > 100) pageSize = 20;
        return ResponseEntity.ok(storageService.getHistoryMessages(pageNum, pageSize));
    }

    @GetMapping("/check-online")
    public ResponseEntity<Map<String, Object>> checkOnline(@RequestParam("username") String username) {
        Map<String, Object> response = new HashMap<>();
        response.put("online", SpringWebSocketHandler.isUserOnline(username));
        response.put("username", username);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/kick")
    public ResponseEntity<Map<String, Object>> kickUser(@RequestBody Map<String, String> request) {
        Map<String, Object> response = new HashMap<>();
        String username = request.get("username");
        if (username != null && !username.isEmpty()) {
            SpringWebSocketHandler.kickUser(username);
            response.put("success", true);
        } else {
            response.put("success", false);
        }
        return ResponseEntity.ok(response);
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus() {
        Map<String, Object> response = new HashMap<>();
        String[] users = SpringWebSocketHandler.getOnlineUsernames();
        response.put("onlineUsers", users.length);
        response.put("status", "running");
        response.put("timestamp", System.currentTimeMillis());
        return ResponseEntity.ok(response);
    }
}
