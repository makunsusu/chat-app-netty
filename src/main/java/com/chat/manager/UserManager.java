package com.chat.manager;

import io.netty.channel.Channel;
import io.netty.channel.group.ChannelGroup;
import io.netty.channel.group.DefaultChannelGroup;
import io.netty.util.concurrent.GlobalEventExecutor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 在线用户管理器
 */
@Slf4j
@Service
public class UserManager {
    
    // 存储Channel和用户名的映射关系
    private final Map<Channel, String> channelUserMap = new ConcurrentHashMap<>();
    
    // 存储用户名和Channel的映射关系
    private final Map<String, Channel> userChannelMap = new ConcurrentHashMap<>();
    
    // 所有连接的Channel组
    private final ChannelGroup channelGroup = new DefaultChannelGroup(GlobalEventExecutor.INSTANCE);
    
    /**
     * 用户上线
     */
    public void addUser(Channel channel, String username) {
        channelUserMap.put(channel, username);
        userChannelMap.put(username, channel);
        channelGroup.add(channel);
        log.info("用户上线: {} - {}", username, channel.remoteAddress());
    }
    
    /**
     * 用户下线
     */
    public String removeUser(Channel channel) {
        String username = channelUserMap.remove(channel);
        if (username != null) {
            userChannelMap.remove(username);
            channelGroup.remove(channel);
            log.info("用户下线: {} - {}", username, channel.remoteAddress());
        }
        return username;
    }
    
    /**
     * 获取用户名
     */
    public String getUsername(Channel channel) {
        return channelUserMap.get(channel);
    }
    
    /**
     * 获取所有在线用户
     */
    public String[] getOnlineUsers() {
        return userChannelMap.keySet().toArray(new String[0]);
    }
    
    /**
     * 获取在线用户数
     */
    public int getOnlineUserCount() {
        return userChannelMap.size();
    }
    
    /**
     * 获取所有Channel
     */
    public ChannelGroup getChannelGroup() {
        return channelGroup;
    }
    
    /**
     * 判断用户是否在线
     */
    public boolean isUserOnline(String username) {
        return userChannelMap.containsKey(username);
    }
    
    /**
     * 获取用户的Channel
     */
    public Channel getUserChannel(String username) {
        return userChannelMap.get(username);
    }
}
