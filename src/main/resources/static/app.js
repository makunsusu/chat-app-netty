// WebSocket 连接
let ws = null;
let currentUsername = '';
let historyPageNum = 1;
let isLoadingHistory = false;
let chatPanelVisible = false;
let unreadCount = 0;

// 浏览器通知相关
let notificationPermission = 'default';
let isPageVisible = true;
let originalTitle = document.title;

// 文件查看器相关（改为编辑器标签页模式）
let openedFiles = []; // 存储打开的文件 { name, content, type, size, editorId }
let activeEditorTab = 'default-index'; // 当前激活的编辑器标签页

// 聊天框调整大小相关
let isResizing = false;
let isDragging = false;
let resizeDirection = '';
let startX, startY, startWidth, startHeight, startLeft, startBottom;

// 聊天框失焦自动关闭（默认关）
let _autoCloseChat = localStorage.getItem('autoCloseChat') === 'true';

// WebSocket 重连相关
let heartbeatInterval = null;
let reconnectAttempts = 0;
let maxReconnectAttempts = 10;
let reconnectDelay = 3000; // 初始重连延迟 3 秒
let isReconnecting = false;
let connectionState = 'disconnected'; // 'connected', 'connecting', 'disconnected'

// 表情符号
const emojis = [
    // 表情
    '😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇','🥰','😍','🤩',
    '😘','😗','😚','😙','🥲','😋','😛','😜','🤪','🤨','🧐','🤓','😎','🥸','🤡','🥹',
    '😏','😌','😔','😪','🤤','😴','😷','🤒','🤕','🤢','🤮','🥵','🥶','🥴','😵','🤯',
    '🤠','🥳','🥺','😢','😭','😤','😠','😡','🤬','😈','👿','💀','☠️','💩','👻','👽',
    // 手势
    '👍','👎','👏','🙌','🤝','👋','✋','🤚','🖐️','✌️','🤞','🫰','🤟','🤘','🤙','👌',
    '🤏','👈','👉','👆','👇','☝️','🫵','💪','🦾','🙏','✍️','🤳','💅','🖖','🫶','🫡',
    // 爱心 & 符号
    '❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❤️‍🔥','💕','💞','💓','💗','💖',
    '💘','💝','💟','♥️','🔥','✨','⭐','🌟','💫','💥','💢','💤','💦','🎵','🎶','🔔',
    // 庆祝 & 物品
    '🎉','🎊','🎈','🎁','🎀','🎂','🍰','🧁','🎃','🎄','🎆','🎇','🧨','🏆','🥇','🏅',
    // 食物
    '🍕','🍔','🍟','🌮','🍜','🍣','🍱','🍙','🍩','🍪','☕','🧋','🍺','🍷','🥤','🧃',
    // 动物
    '🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🙈',
    // 自然 & 天气
    '🌈','☀️','🌙','⛈️','❄️','🌊','🌸','🌺','🍀','🌴','🌻','🌹','💐','🍁','🍂','🌾',
    // 交通 & 科技
    '🚀','✈️','🚗','🏠','💻','📱','⌨️','🖥️','💡','🔋','📷','🎮','🎯','🎪','🎨','🎭'
];

// 动态获取主机名和端口
const host = window.location.hostname;
const port = window.location.port || (window.location.protocol === 'https:' ? 443 : 80);
const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';

// 在Codespaces等环境中，使用同一端口和主机
const API_URL = `${window.location.protocol}//${window.location.host}/api/chat`;
const WS_URL = `${protocol}://${window.location.host}/ws`;

/**
 * 页面加载完成
 */
document.addEventListener('DOMContentLoaded', function () {
    // 初始化表情面板
    initEmojiPanel();
    
    // 初始化聊天框调整大小功能
    initChatResize();
    
    // 初始化页面可见性监听
    initPageVisibility();
    
    // 检查通知权限状态
    if ('Notification' in window) {
        notificationPermission = Notification.permission;
    }
    
    // 回车发送消息
    document.getElementById('messageInput').addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });
    
    // 用户名输入框回车跳转到密码框
    document.getElementById('usernameInput').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            document.getElementById('passwordInput').focus();
        }
    });
    
    // 密码输入框回车登录
    document.getElementById('passwordInput').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); login(); }
    });

    // 注册表单回车链
    document.getElementById('regUsername').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); document.getElementById('regPassword').focus(); }
    });
    document.getElementById('regPassword').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); document.getElementById('regPassword2').focus(); }
    });
    document.getElementById('regPassword2').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); register(); }
    });

    // 聊天输入框自动伸缩
    document.getElementById('messageInput').addEventListener('input', function () {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    });

    // 输入时发送 typing 指示
    let _typingTimer = null;
    document.getElementById('messageInput').addEventListener('input', function () {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        if (!_typingTimer) {
            ws.send(JSON.stringify({ action: 'typing' }));
        }
        clearTimeout(_typingTimer);
        _typingTimer = setTimeout(() => { _typingTimer = null; }, 2000);
    });
    
    // 点击其他区域关闭表情面板和聊天面板
    document.addEventListener('click', function (e) {
        const emojiPanel = document.getElementById('emojiPanel');
        const emojiBtn = document.querySelector('[onclick="showEmojiPanel()"]');
        const chatBox = document.getElementById('chatBox');
        const chatTrigger = document.getElementById('chatTrigger');

        // 关闭表情面板
        if (emojiPanel && emojiPanel.style.display !== 'none'
            && !emojiPanel.contains(e.target)
            && (!emojiBtn || !emojiBtn.contains(e.target))) {
            emojiPanel.style.display = 'none';
        }

        // 关闭聊天面板（排除面板自身、触发按钮、表情面板、文件选择中）
        // 仅当 autoCloseChat 开关打开时才生效
        if (chatPanelVisible && !_skipNextClickClose && _autoCloseChat
            && chatBox && !chatBox.contains(e.target)
            && chatTrigger && !chatTrigger.contains(e.target)
            && (!emojiPanel || !emojiPanel.contains(e.target))) {
            closeChatPanel();
        }
    });
    
    // 尝试自动登录（有 token 则直接进入）
    tryAutoLogin();

    // 填充上次用户名
    const savedUsername = localStorage.getItem('chatUsername');
    if (savedUsername) {
        document.getElementById('usernameInput').value = savedUsername;
    }

    // 初始化终端打字动画
    initTerminalAnimation();

    // 初始化底部面板拖拽
    initBottomPanelResize();
});

/**
 * 初始化页面可见性监听
 */
function initPageVisibility() {
    // 监听页面可见性变化
    document.addEventListener('visibilitychange', function() {
        isPageVisible = !document.hidden;
        
        // 页面变为可见时，清除标题中的未读提示
        if (isPageVisible && chatPanelVisible) {
            unreadCount = 0;
            updateUnreadBadge();
            updatePageTitle();
        }
    });
    
    // 监听窗口焦点
    window.addEventListener('focus', function() {
        isPageVisible = true;
        if (chatPanelVisible) {
            unreadCount = 0;
            updateUnreadBadge();
            updatePageTitle();
        }
    });
    
    window.addEventListener('blur', function() {
        isPageVisible = false;
    });
}

/**
 * 请求浏览器通知权限
 */
function requestNotificationPermission() {
    if (!('Notification' in window)) {
        console.log('此浏览器不支持桌面通知');
        return Promise.resolve('denied');
    }
    
    if (Notification.permission === 'granted') {
        notificationPermission = 'granted';
        return Promise.resolve('granted');
    }
    
    if (Notification.permission !== 'denied') {
        return Notification.requestPermission().then(permission => {
            notificationPermission = permission;
            console.log('通知权限状态:', permission);
            return permission;
        });
    }
    
    return Promise.resolve(Notification.permission);
}

/**
 * 显示桌面通知
 */
function showBrowserNotification(title, body, icon) {
    // 如果页面在焦点且聊天面板可见，不显示通知
    if (isPageVisible && chatPanelVisible) {
        return;
    }
    
    if (!('Notification' in window)) {
        return;
    }
    
    if (Notification.permission !== 'granted') {
        return;
    }
    
    try {
        const notification = new Notification(title, {
            body: body,
            icon: icon || '/favicon.ico',
            badge: '/favicon.ico',
            tag: 'chat-message', // 相同 tag 的通知会合并
            renotify: true, // 相同 tag 的新通知仍然提示
            requireInteraction: false, // 自动关闭
            silent: false // 播放声音
        });
        
        // 点击通知时聚焦窗口并打开聊天面板
        notification.onclick = function() {
            window.focus();
            if (!chatPanelVisible) {
                toggleChatPanel();
            }
            notification.close();
        };
        
        // 5秒后自动关闭通知
        setTimeout(() => {
            notification.close();
        }, 5000);
        
    } catch (e) {
        console.error('显示通知失败:', e);
    }
}

/**
 * 更新页面标题（显示未读消息数）
 */
function updatePageTitle() {
    if (unreadCount > 0) {
        document.title = `(${unreadCount}) ${originalTitle}`;
    } else {
        document.title = originalTitle;
    }
}

/**
 * 播放消息提示音（可选）
 */
function playNotificationSound() {
    // 如果页面在焦点且聊天面板可见，不播放声音
    if (isPageVisible && chatPanelVisible) {
        return;
    }
    
    try {
        // 使用 Web Audio API 生成简单提示音
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = 800; // 频率
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.3);
    } catch (e) {
        // 忽略音频播放错误
    }
}

/**
 * 初始化表情面板
 */
function initEmojiPanel() {
    const emojiGrid = document.getElementById('emojiGrid');
    emojis.forEach(emoji => {
        const span = document.createElement('span');
        span.className = 'emoji-item';
        span.textContent = emoji;
        span.onclick = (e) => {
            e.stopPropagation();
            document.getElementById('messageInput').value += emoji;
            document.getElementById('messageInput').focus();
        };
        emojiGrid.appendChild(span);
    });
}

/**
 * 切换聊天面板显示
 */
function toggleChatPanel() {
    if (chatPanelVisible) {
        closeChatPanel();
    } else {
        openChatPanel();
    }
}

function openChatPanel() {
    const chatBox = document.getElementById('chatBox');
    chatPanelVisible = true;
    chatBox.style.display = 'flex';
    const savedW = localStorage.getItem('copilotPanelWidth');
    if (savedW) chatBox.style.width = savedW + 'px';
    document.getElementById('chatTrigger').classList.add('active');
    unreadCount = 0;
    updateUnreadBadge();
    updatePageTitle();
    const container = document.getElementById('messagesContainer');
    container.scrollTop = container.scrollHeight;
    setTimeout(() => document.getElementById('messageInput').focus(), 100);
}

function closeChatPanel() {
    chatPanelVisible = false;
    document.getElementById('chatBox').style.display = 'none';
    document.getElementById('chatTrigger').classList.remove('active');
}

/**
 * 更新未读徽章
 */
function updateUnreadBadge() {
    const badge = document.getElementById('unreadBadge');
    if (unreadCount > 0) {
        badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
    }
}

/**
 * 增加未读计数
 */
function incrementUnread() {
    if (!chatPanelVisible || !isPageVisible) {
        unreadCount++;
        updateUnreadBadge();
        updatePageTitle();
    }
}

// ===== 登录/注册/会话管理 =====

function showLogin() {
    document.getElementById('loginForm').style.display = '';
    document.getElementById('registerForm').style.display = 'none';
    document.getElementById('authTitle').textContent = 'GitHub 账户登录';
    document.getElementById('authSubtitle').textContent = '登录以同步设置和扩展';
}

function showRegister() {
    document.getElementById('loginForm').style.display = 'none';
    document.getElementById('registerForm').style.display = '';
    document.getElementById('authTitle').textContent = '创建账户';
    document.getElementById('authSubtitle').textContent = '注册一个新账户';
}

function register() {
    const username = document.getElementById('regUsername').value.trim();
    const password = document.getElementById('regPassword').value;
    const password2 = document.getElementById('regPassword2').value;
    const errorEle = document.getElementById('registerError');
    errorEle.textContent = '';
    errorEle.style.color = '';

    if (!username) { errorEle.textContent = '请输入用户名'; return; }
    if (!password) { errorEle.textContent = '请输入密码'; return; }
    if (password !== password2) { errorEle.textContent = '两次密码不一致'; return; }

    errorEle.textContent = '正在注册...';
    fetch('/api/chat/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    })
    .then(r => r.json())
    .then(data => {
        if (data.success) {
            errorEle.style.color = '#4ec9b0';
            errorEle.textContent = '注册成功，请登录';
            setTimeout(() => {
                showLogin();
                document.getElementById('usernameInput').value = username;
                document.getElementById('passwordInput').value = '';
                document.getElementById('passwordInput').focus();
            }, 1000);
        } else {
            errorEle.textContent = data.message || '注册失败';
        }
    })
    .catch(() => { errorEle.textContent = '注册失败，请重试'; });
}

function login() {
    const username = document.getElementById('usernameInput').value.trim();
    const password = document.getElementById('passwordInput').value;
    const errorEle = document.getElementById('loginError');
    errorEle.textContent = '';

    if (!username) { errorEle.textContent = '请输入用户名'; return; }
    if (!password) { errorEle.textContent = '请输入密码'; return; }

    errorEle.textContent = '正在登录...';
    fetch('/api/chat/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    })
    .then(r => r.json())
    .then(data => {
        if (!data.success) {
            errorEle.textContent = data.message || '登录失败';
            return;
        }
        localStorage.setItem('chatToken', data.token);
        localStorage.setItem('chatUsername', data.username);
        return fetch(`/api/chat/check-online?username=${encodeURIComponent(data.username)}`)
            .then(r => r.json())
            .then(onlineData => {
                if (onlineData.online) {
                    showKickConfirm(data.username);
                } else {
                    proceedLogin(data.username);
                }
            });
    })
    .catch(() => { errorEle.textContent = '登录失败，请重试'; });
}

function tryAutoLogin() {
    const token = localStorage.getItem('chatToken');
    if (!token) return;

    fetch('/api/chat/verify-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
    })
    .then(r => r.json())
    .then(data => {
        if (data.valid && data.username) {
            proceedLogin(data.username);
        }
    })
    .catch(() => {});
}

function showKickConfirm(username) {
    document.getElementById('loginError').textContent = '';
    const old = document.getElementById('kickConfirmOverlay');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'kickConfirmOverlay';
    overlay.className = 'kick-overlay';
    overlay.innerHTML = `
        <div class="kick-dialog">
            <div class="kick-icon"><i class="codicon codicon-warning"></i></div>
            <div class="kick-title">Account Conflict</div>
            <div class="kick-msg">User <strong>${username}</strong> is already logged in from another session.</div>
            <div class="kick-actions">
                <button class="kick-btn kick-btn-cancel" onclick="closeKickConfirm()">Cancel</button>
                <button class="kick-btn kick-btn-confirm" onclick="kickAndLogin('${username}')">Kick & Login</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
}

function closeKickConfirm() {
    const el = document.getElementById('kickConfirmOverlay');
    if (el) el.remove();
}

function kickAndLogin(username) {
    closeKickConfirm();
    document.getElementById('loginError').textContent = '正在踢出在线用户...';
    fetch('/api/chat/kick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username })
    })
    .then(r => r.json())
    .then(data => {
        if (data.success) setTimeout(() => proceedLogin(username), 600);
        else document.getElementById('loginError').textContent = '踢出失败';
    })
    .catch(() => { document.getElementById('loginError').textContent = '操作失败'; });
}

function proceedLogin(username) {
    const errorEle = document.getElementById('loginError');
    currentUsername = username;
    if (errorEle) errorEle.textContent = '正在连接服务器...';
    connectWebSocket();
}

// ===== Typing 指示器 =====

let _typingIndicatorTimer = {};
function showTypingIndicator(username) {
    if (username === currentUsername) return;
    const container = document.getElementById('messagesContainer');
    let indicator = document.getElementById('typing-indicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.id = 'typing-indicator';
        indicator.className = 'typing-indicator';
        container.appendChild(indicator);
    }
    // 收集正在输入的人
    _typingIndicatorTimer[username] = Date.now();
    const names = Object.keys(_typingIndicatorTimer).filter(n => Date.now() - _typingIndicatorTimer[n] < 3000);
    if (names.length === 0) {
        indicator.style.display = 'none';
        return;
    }
    indicator.style.display = '';
    indicator.innerHTML = '<span class="typing-dots"><span>.</span><span>.</span><span>.</span></span> ' +
        names.join(', ') + ' is typing';
    container.scrollTop = container.scrollHeight;

    // 3秒后自动消失
    setTimeout(() => {
        const still = Object.keys(_typingIndicatorTimer).filter(n => Date.now() - _typingIndicatorTimer[n] < 3000);
        if (still.length === 0 && indicator) indicator.style.display = 'none';
    }, 3200);
}

/**
 * WebSocket连接成功后的处理
 */
function onWebSocketConnected() {
    const errorEle = document.getElementById('loginError');
    errorEle.textContent = '';
    
    // 保存登录信息到localStorage
    localStorage.setItem('chatUsername', currentUsername);
    
    // 隐藏登录面板，显示主界面
    document.getElementById('loginPanel').style.display = 'none';
    document.getElementById('chatPanel').style.display = 'flex';
    
    // 更新用户显示
    const userDisplay = document.getElementById('userDisplay');
    if (userDisplay) {
        userDisplay.textContent = currentUsername;
    }
    
    // 请求浏览器通知权限
    requestNotificationPermission();

    // 自动加载最近消息
    setTimeout(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ action: 'getHistory', pageNum: 1, pageSize: 30 }));
        }
    }, 500);
}

/**
 * 连接WebSocket
 */
function connectWebSocket() {
    try {
        console.log('正在连接到 WebSocket:', WS_URL);
        updateConnectionState('connecting');
        ws = new WebSocket(WS_URL);
        
        ws.onopen = function () {
            console.log('WebSocket连接成功');
            updateConnectionState('connected');
            
            // 重置重连计数
            reconnectAttempts = 0;
            reconnectDelay = 3000;
            isReconnecting = false;
            
            // 发送登录消息
            const loginMsg = {
                action: 'login',
                username: currentUsername,
                timestamp: Date.now()
            };
            
            ws.send(JSON.stringify(loginMsg));
            
            // 启动心跳
            startHeartbeat();
            
            // 连接成功，执行登录后处理
            onWebSocketConnected();
        };
        
        ws.onmessage = function (event) {
            try {
                const message = JSON.parse(event.data);
                // 处理心跳响应
                if (message.action === 'pong') {
                    console.log('收到心跳响应');
                    return;
                }
                handleMessage(message);
            } catch (e) {
                console.error('消息解析错误:', e);
            }
        };
        
        ws.onerror = function (error) {
            console.error('WebSocket错误:', error);
            updateConnectionState('disconnected');
        };
        
        ws.onclose = function (event) {
            console.log('WebSocket连接已关闭, code:', event.code, 'reason:', event.reason);
            updateConnectionState('disconnected');
            stopHeartbeat();
            
            // 如果已登录且不是主动关闭，尝试自动重连
            if (currentUsername && !event.wasClean && reconnectAttempts < maxReconnectAttempts) {
                scheduleReconnect();
            }
        };
    } catch (e) {
        console.error('WebSocket 创建失败:', e);
        updateConnectionState('disconnected');
    }
}

/**
 * 启动心跳
 */
function startHeartbeat() {
    stopHeartbeat(); // 先清除旧的心跳
    
    // 每 25 秒发送一次心跳（小于服务端 30 分钟超时）
    heartbeatInterval = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
            const pingMsg = {
                action: 'ping',
                timestamp: Date.now()
            };
            ws.send(JSON.stringify(pingMsg));
            console.log('发送心跳');
        }
    }, 25000);
    
    console.log('心跳已启动');
}

/**
 * 停止心跳
 */
function stopHeartbeat() {
    if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
        console.log('心跳已停止');
    }
}

/**
 * 计划重连
 */
function scheduleReconnect() {
    if (isReconnecting) return;
    
    isReconnecting = true;
    reconnectAttempts++;
    
    // 指数退避，最大 30 秒
    const delay = Math.min(reconnectDelay * Math.pow(1.5, reconnectAttempts - 1), 30000);
    
    console.log(`将在 ${delay / 1000} 秒后尝试第 ${reconnectAttempts} 次重连...`);
    displaySystemMessage({
        content: `连接已断开，将在 ${Math.round(delay / 1000)} 秒后尝试重连 (${reconnectAttempts}/${maxReconnectAttempts})...`,
        type: 'system'
    });
    
    setTimeout(() => {
        if (currentUsername && connectionState !== 'connected') {
            console.log(`尝试第 ${reconnectAttempts} 次重连...`);
            connectWebSocket();
        }
        isReconnecting = false;
    }, delay);
}

/**
 * 手动重连
 */
function manualReconnect() {
    if (connectionState === 'connecting') {
        console.log('正在连接中，请稍候...');
        return;
    }
    
    console.log('手动触发重连...');
    reconnectAttempts = 0;
    reconnectDelay = 3000;
    
    displaySystemMessage({
        content: '正在尝试重新连接...',
        type: 'system'
    });
    
    // 关闭旧连接
    if (ws) {
        ws.close();
    }
    
    // 开始新连接
    setTimeout(() => {
        connectWebSocket();
    }, 500);
}

/**
 * 更新连接状态
 */
function updateConnectionState(state) {
    connectionState = state;
    const indicator = document.getElementById('onlineIndicator');
    const reconnectBtn = document.getElementById('reconnectBtn');
    
    // 更新指示器样式
    if (indicator) {
        indicator.className = 'copilot-online-dot';
        if (state === 'connected') {
            indicator.style.background = '#4ec9b0';
        } else if (state === 'connecting') {
            indicator.classList.add('connecting');
            indicator.style.background = '#dcdcaa';
        } else {
            indicator.classList.add('disconnected');
            indicator.style.background = '#f14c4c';
        }
    }
    
    // 更新重连按钮
    if (reconnectBtn) {
        if (state === 'connected') {
            reconnectBtn.style.display = 'none';
            reconnectBtn.classList.remove('connecting');
        } else if (state === 'connecting') {
            reconnectBtn.style.display = 'flex';
            reconnectBtn.classList.add('connecting');
        } else {
            reconnectBtn.style.display = 'flex';
            reconnectBtn.classList.remove('connecting');
        }
    }
}

/**
 * 更新连接状态显示（兼容旧调用）
 */
function updateConnectionStatus(connected) {
    updateConnectionState(connected ? 'connected' : 'disconnected');
}

/**
 * 处理接收到的消息
 */
function handleMessage(message) {
    // 被踢出处理
    if (message.action === 'kicked') { handleKicked(message); return; }
    // typing 指示
    if (message.action === 'typing') { showTypingIndicator(message.username); return; }
    // pong 不处理
    if (message.action === 'pong') return;

    // 检查是否是历史记录响应（包含 messages 数组）
    if (message.messages !== undefined && Array.isArray(message.messages)) {
        displayHistory(message);
        return;
    }

    if (message.action === 'login' || message.action === 'logout' || message.type === 'system') {
        displaySystemMessage(message);
        // 系统消息也增加未读
        if (message.username !== currentUsername) {
            incrementUnread();
            // 显示系统通知（用户加入/离开）
            showBrowserNotification(
                '群聊通知',
                message.content,
                null
            );
        }
    } else if (message.action === 'getHistory') {
        displayHistory(message);
    } else {
        displayMessage(message);
        // 其他用户的消息增加未读
        if (message.username !== currentUsername) {
            incrementUnread();
            // 显示消息通知
            let notificationBody = message.content;
            if (message.type === 'image') {
                notificationBody = '[图片消息]';
            } else if (message.type === 'emoji') {
                notificationBody = message.content;
            } else if (notificationBody && notificationBody.length > 50) {
                notificationBody = notificationBody.substring(0, 50) + '...';
            }
            showBrowserNotification(
                `${message.username} 发来消息`,
                notificationBody,
                null
            );
            // 播放提示音
            playNotificationSound();
        }
    }
    
    // 更新在线用户列表
    if (message.onlineUsers) {
        updateOnlineUsers(message.onlineUsers);
    }
}

/**
 * 获取用户头像字母
 */
function getAvatarLetter(username) {
    return username ? username.charAt(0).toUpperCase() : '?';
}

/**
 * 根据用户名生成头像颜色
 */
function getAvatarColor(username) {
    const colors = [
        '#007acc', '#4ec9b0', '#dcdcaa', '#ce9178', '#c586c0',
        '#569cd6', '#6a9955', '#d7ba7d', '#f14c4c', '#608b4e'
    ];
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
        hash = username.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

/**
 * 显示聊天消息
 */
let _lastMessageDate = '';
function displayMessage(message) {
    const container = document.getElementById('messagesContainer');

    // 时间分组分隔线
    if (message.timestamp) {
        const d = new Date(message.timestamp);
        const dateStr = d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
        const now = new Date();
        const today = now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
        const yesterday = new Date(now - 86400000).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
        let label = dateStr;
        if (dateStr === today) label = 'Today';
        else if (dateStr === yesterday) label = 'Yesterday';

        if (label !== _lastMessageDate) {
            _lastMessageDate = label;
            const sep = document.createElement('div');
            sep.className = 'msg-date-separator';
            sep.innerHTML = '<span>' + label + '</span>';
            container.appendChild(sep);
        }
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = 'message';

    const isMe = message.username === currentUsername;
    const color = getAvatarColor(message.username);
    const time = formatTime(message.timestamp);
    const SHORT_THRESHOLD = 60;

    if (message.type === 'image') {
        // 图片消息：用户名 + 图片
        messageDiv.innerHTML = `<div class="msg-line"><span class="msg-user" style="color:${color}">${message.username}</span><span class="msg-time">${time}</span></div>`;
        const imgWrap = document.createElement('div');
        imgWrap.className = 'msg-block';
        const img = document.createElement('img');
        img.className = 'message-image loading';
        img.onload = () => img.classList.remove('loading');
        img.onerror = () => { img.style.display='none'; imgWrap.innerHTML += '<div class="message-image-error">图片加载失败</div>'; };
        img.onclick = () => {
            if (message.content && message.content.startsWith('data:image/')) {
                const w = window.open('');
                if (w) w.document.write('<html><head><title>Preview</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#1e1e1e;}img{max-width:100%;max-height:100vh;}</style></head><body><img src="'+message.content+'"/></body></html>');
            }
        };
        img.src = message.content;
        imgWrap.appendChild(img);
        messageDiv.appendChild(imgWrap);
    } else if (message.type === 'emoji') {
        messageDiv.innerHTML = `<div class="msg-line"><span class="msg-user" style="color:${color}">${message.username}</span><span class="msg-inline-emoji">${message.content}</span><span class="msg-time">${time}</span></div>`;
    } else {
        // 文字消息
        const text = message.content || '';
        if (text.length <= SHORT_THRESHOLD && !text.includes('\n')) {
            // 短消息：用户名 + 内容在同一行
            const line = document.createElement('div');
            line.className = 'msg-line';
            line.innerHTML = `<span class="msg-user" style="color:${color}">${message.username}</span>`;
            const contentSpan = document.createElement('span');
            contentSpan.className = 'msg-inline-text';
            contentSpan.textContent = text;
            line.appendChild(contentSpan);
            line.innerHTML += `<span class="msg-time">${time}</span>`;
            messageDiv.appendChild(line);
        } else {
            // 长消息：用户名行 + 代码块（带语法高亮）
            messageDiv.innerHTML = `<div class="msg-line"><span class="msg-user" style="color:${color}">${message.username}</span><span class="msg-time">${time}</span></div>`;
            const block = document.createElement('div');
            block.className = 'msg-block';
            const pre = document.createElement('pre');
            pre.className = 'msg-codeblock';
            const lang = detectLanguage(text);
            if (lang) {
                pre.innerHTML = applySyntaxHighlight(text, lang);
            } else {
                pre.textContent = text;
            }
            block.appendChild(pre);
            messageDiv.appendChild(block);
        }
    }

    container.appendChild(messageDiv);
    container.scrollTop = container.scrollHeight;
}

/**
 * 显示系统消息
 */
function displaySystemMessage(message) {
    const container = document.getElementById('messagesContainer');
    
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content system';
    contentDiv.textContent = message.content;
    
    messageDiv.appendChild(contentDiv);
    container.appendChild(messageDiv);
    
    // 自动滚动到底部
    container.scrollTop = container.scrollHeight;
}

/**
 * 显示历史记录
 */
function displayHistory(message) {
    const container = document.getElementById('messagesContainer');
    
    if (message.messages && Array.isArray(message.messages)) {
        // 清空当前消息
        container.innerHTML = '';
        
        if (message.messages.length === 0) {
            // 没有历史消息
            const emptyDiv = document.createElement('div');
            emptyDiv.className = 'message';
            const contentDiv = document.createElement('div');
            contentDiv.className = 'message-content system';
            contentDiv.textContent = '暂无历史消息';
            emptyDiv.appendChild(contentDiv);
            container.appendChild(emptyDiv);
            return;
        }
        
        // 显示历史消息（保持时间顺序）
        message.messages.forEach(msg => {
            if (msg.type === 'system') {
                displaySystemMessage(msg);
            } else {
                displayMessage(msg);
            }
        });
        
        // 显示加载信息
        if (message.total) {
            console.log(`已加载历史记录：第 ${message.pageNum} 页，共 ${message.total} 条，${message.totalPages} 页`);
        }
        
        // 滚动到底部
        container.scrollTop = container.scrollHeight;
    } else {
        console.warn('历史记录格式错误:', message);
    }
}

/**
 * 发送消息
 */
function sendMessage() {
    const content = document.getElementById('messageInput').value.trim();
    
    if (!content) {
        return;
    }
    
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        alert('连接已断开，请刷新页面');
        return;
    }
    
    try {
        const message = {
            action: 'chat',
            username: currentUsername,
            type: 'text',
            content: content,
            timestamp: Date.now()
        };
        
        ws.send(JSON.stringify(message));
        document.getElementById('messageInput').value = '';
        document.getElementById('messageInput').focus();
    } catch (e) {
        console.error('发送消息错误:', e);
    }
}

/**
 * 显示图片上传
 */
let _skipNextClickClose = false;
function showImageUpload() {
    _skipNextClickClose = true;
    document.getElementById('imageInput').click();
    setTimeout(() => { _skipNextClickClose = false; }, 300);
}

/**
 * 处理图片上传
 */
function handleImageUpload(event) {
    const file = event.target.files[0];
    
    if (!file) {
        return;
    }
    
    if (!file.type.startsWith('image/')) {
        alert('请选择图片文件');
        event.target.value = '';
        return;
    }
    
    // 限制图片大小为5MB
    if (file.size > 5 * 1024 * 1024) {
        alert('图片大小不能超过5MB');
        event.target.value = '';
        return;
    }
    
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        alert('连接已断开，请刷新页面');
        event.target.value = '';
        return;
    }
    
    // 使用 Canvas 压缩图片
    compressAndSendImage(file);
    event.target.value = '';
}

/**
 * 压缩图片并发送
 */
function compressAndSendImage(file) {
    const reader = new FileReader();
    
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            // 计算压缩后的尺寸，最大宽高800px
            let width = img.width;
            let height = img.height;
            const maxSize = 800;
            
            if (width > maxSize || height > maxSize) {
                if (width > height) {
                    height = Math.round(height * maxSize / width);
                    width = maxSize;
                } else {
                    width = Math.round(width * maxSize / height);
                    height = maxSize;
                }
            }
            
            // 创建 Canvas 进行压缩
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            
            // 转换为 base64，质量0.8
            const base64 = canvas.toDataURL('image/jpeg', 0.8);
            
            // 检查压缩后的大小
            const sizeKB = Math.round(base64.length / 1024);
            console.log('图片压缩后大小:', sizeKB, 'KB');
            
            if (base64.length > 5 * 1024 * 1024) {
                alert('图片太大，请选择更小的图片');
                return;
            }
            
            try {
                const message = {
                    action: 'chat',
                    username: currentUsername,
                    type: 'image',
                    content: base64,
                    timestamp: Date.now()
                };
                
                ws.send(JSON.stringify(message));
                console.log('图片消息已发送，大小：', sizeKB, 'KB');
            } catch (err) {
                console.error('发送图片失败:', err);
                alert('发送图片失败，请重试');
            }
        };
        
        img.onerror = function() {
            alert('图片加载失败，请重试');
        };
        
        img.src = e.target.result;
    };
    
    reader.onerror = function(err) {
        console.error('读取图片失败:', err);
        alert('读取图片失败，请重试');
    };
    
    reader.readAsDataURL(file);
}

/**
 * 显示/隐藏表情面板
 */
function showEmojiPanel() {
    toggleEmojiPanel();
}

function toggleEmojiPanel() {
    const panel = document.getElementById('emojiPanel');
    if (panel.style.display === 'none') {
        panel.style.display = 'block';
    } else {
        panel.style.display = 'none';
    }
}

/**
 * 加载历史记录
 */
function loadHistory() {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        alert('连接已断开');
        return;
    }
    
    historyPageNum = 1;
    const message = {
        action: 'getHistory',
        pageNum: historyPageNum,
        pageSize: 50,
        timestamp: Date.now()
    };
    
    ws.send(JSON.stringify(message));
}

/**
 * 加载更多历史记录
 */
function loadMoreHistory() {
    if (isLoadingHistory || !ws || ws.readyState !== WebSocket.OPEN) {
        return;
    }
    
    isLoadingHistory = true;
    historyPageNum++;
    
    const message = {
        action: 'getHistory',
        pageNum: historyPageNum,
        pageSize: 50,
        timestamp: Date.now()
    };
    
    ws.send(JSON.stringify(message));
    
    setTimeout(() => {
        isLoadingHistory = false;
    }, 500);
}

/**
 * 更新在线用户列表
 */
function updateOnlineUsers(users) {
    // 前端去重
    const unique = [...new Set(users)];

    const onlineCount = document.getElementById('onlineCount');
    if (onlineCount) {
        onlineCount.textContent = unique.length;
    }

    const usersListInline = document.getElementById('usersListInline');
    if (usersListInline) {
        const displayUsers = unique.map(user =>
            user === currentUsername ? `${user}(me)` : user
        ).join(', ');
        usersListInline.textContent = displayUsers;
    }
}

/**
 * 退出登录
 */
function logout() {
    // 弹出确认
    const old = document.getElementById('kickConfirmOverlay');
    if (old) old.remove();
    const overlay = document.createElement('div');
    overlay.id = 'kickConfirmOverlay';
    overlay.className = 'kick-overlay';
    overlay.innerHTML = `
        <div class="kick-dialog">
            <div class="kick-icon"><i class="codicon codicon-sign-out"></i></div>
            <div class="kick-title">Sign Out</div>
            <div class="kick-msg">确定要退出登录吗？</div>
            <div class="kick-actions">
                <button class="kick-btn kick-btn-cancel" onclick="document.getElementById('kickConfirmOverlay').remove()">取消</button>
                <button class="kick-btn kick-btn-confirm" onclick="doLogout()">退出</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
}

function doLogout() {
    const overlay = document.getElementById('kickConfirmOverlay');
    if (overlay) overlay.remove();

    stopHeartbeat();
    reconnectAttempts = maxReconnectAttempts;
    isReconnecting = false;
    if (ws) ws.close();

    currentUsername = '';
    historyPageNum = 1;
    unreadCount = 0;
    chatPanelVisible = false;

    localStorage.removeItem('chatUsername');
    localStorage.removeItem('chatToken');

    document.getElementById('chatPanel').style.display = 'none';
    document.getElementById('chatBox').style.display = 'none';
    document.getElementById('loginPanel').style.display = 'flex';
    document.getElementById('usernameInput').value = '';
    document.getElementById('messagesContainer').innerHTML = '';
    document.getElementById('messageInput').value = '';
    document.getElementById('loginError').textContent = '';
    updateUnreadBadge();
    document.getElementById('usernameInput').focus();
    reconnectAttempts = 0;
}

/**
 * 被踢出处理 - 返回登录页
 */
function handleKicked(message) {
    // 阻止自动重连
    reconnectAttempts = maxReconnectAttempts;
    isReconnecting = false;
    stopHeartbeat();

    if (ws) {
        ws.onclose = null; // 防止触发重连
        ws.close();
        ws = null;
    }

    currentUsername = '';
    chatPanelVisible = false;
    localStorage.removeItem('chatToken');

    document.getElementById('chatPanel').style.display = 'none';
    document.getElementById('chatBox').style.display = 'none';
    document.getElementById('loginPanel').style.display = 'flex';
    document.getElementById('messagesContainer').innerHTML = '';

    const errorEle = document.getElementById('loginError');
    errorEle.textContent = message.content || '您的账号已在其他地方登录';
    errorEle.style.color = '#f14c4c';

    // 3秒后清除错误提示
    setTimeout(() => {
        if (errorEle.textContent === (message.content || '您的账号已在其他地方登录')) {
            errorEle.textContent = '';
            errorEle.style.color = '';
        }
    }, 5000);

    reconnectAttempts = 0;
}

/**
 * 格式化时间
 */
function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    
    if (isToday) {
        return `${hours}:${minutes}`;
    } else {
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${month}-${day} ${hours}:${minutes}`;
    }
}

// ===== 文件查看器功能 =====

/**
 * 切换文件菜单显示
 */
function toggleFileMenu(event) {
    event.stopPropagation();
    const menu = document.getElementById('fileMenu');
    if (menu.style.display === 'none') {
        menu.style.display = 'block';
        // 点击其他地方关闭菜单
        setTimeout(() => {
            document.addEventListener('click', closeFileMenu);
        }, 0);
    } else {
        menu.style.display = 'none';
    }
}

/**
 * 关闭文件菜单
 */
function closeFileMenu() {
    const menu = document.getElementById('fileMenu');
    if (menu) {
        menu.style.display = 'none';
    }
    document.removeEventListener('click', closeFileMenu);
}

/**
 * 打开文件选择对话框
 */
function openFileDialog() {
    closeFileMenu();
    document.getElementById('fileViewerInput').click();
}

/**
 * 处理文件打开
 */
function handleFileOpen(event) {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    
    // 支持的文件类型
    const supportedExtensions = ['txt', 'js', 'css', 'html', 'java', 'py', 'json', 'xml', 'md', 'yml', 'yaml', 'sh', 'bat', 'sql', 'ts', 'tsx', 'jsx', 'vue', 'go', 'rs', 'c', 'cpp', 'h', 'hpp'];
    
    Array.from(files).forEach(file => {
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (!supportedExtensions.includes(ext)) {
            alert(`不支持的文件类型: ${file.name}\n支持的类型: ${supportedExtensions.join(', ')}`);
            return;
        }
        
        // 限制文件大小为 2MB
        if (file.size > 2 * 1024 * 1024) {
            alert(`文件过大: ${file.name}\n最大支持 2MB`);
            return;
        }
        
        // 生成唯一的编辑器ID
        const editorId = 'file-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
        
        // 检查是否已经打开
        const existingIndex = openedFiles.findIndex(f => f.name === file.name);
        if (existingIndex !== -1) {
            // 已打开，切换到该文件
            switchEditorTab(openedFiles[existingIndex].editorId);
            return;
        }
        
        // 读取文件内容
        const reader = new FileReader();
        reader.onload = function(e) {
            const fileData = {
                name: file.name,
                content: e.target.result,
                type: ext,
                size: file.size,
                editorId: editorId
            };
            
            openedFiles.push(fileData);
            
            // 添加标签页和编辑器
            addEditorTab(fileData);
            createFileEditor(fileData);
            
            // 切换到新文件
            switchEditorTab(editorId);
        };
        
        reader.onerror = function() {
            alert(`读取文件失败: ${file.name}`);
        };
        
        reader.readAsText(file);
    });
    
    // 清空 input 以便重复选择同一文件
    event.target.value = '';
}

/**
 * 添加编辑器标签页
 */
function addEditorTab(fileData) {
    const tabsBar = document.getElementById('editorTabsBar');
    const tabsActions = tabsBar.querySelector('.tabs-actions');
    
    const iconClass = getFileIconClass(fileData.type);
    
    const tab = document.createElement('div');
    tab.className = 'tab';
    tab.setAttribute('data-tab', fileData.editorId);
    tab.onclick = function(e) {
        if (!e.target.closest('.tab-close')) {
            switchEditorTab(fileData.editorId);
        }
    };
    
    tab.innerHTML = `
        <i class="codicon codicon-file ${iconClass} tab-icon"></i>
        <span class="tab-title">${fileData.name}</span>
        <span class="tab-close" onclick="closeEditorTab('${fileData.editorId}', event)"><i class="codicon codicon-close"></i></span>
    `;
    
    // 在 tabs-actions 之前插入
    tabsBar.insertBefore(tab, tabsActions);
}

/**
 * 创建文件编辑器内容区域
 */
function createFileEditor(fileData) {
    const container = document.getElementById('fileEditorsContainer');
    
    // 计算行数
    const lines = fileData.content.split('\n');
    const lineCount = lines.length;
    
    // 生成行号
    let lineNumbersHtml = '';
    for (let i = 1; i <= lineCount; i++) {
        lineNumbersHtml += `<span>${i}</span>`;
    }
    
    // 应用语法高亮
    const highlightedCode = applySyntaxHighlight(fileData.content, fileData.type);
    
    const editor = document.createElement('div');
    editor.className = 'code-editor active';  // 直接添加 active
    editor.id = 'editor-' + fileData.editorId;
    editor.setAttribute('data-editor', fileData.editorId);
    
    editor.innerHTML = `
        <div class="line-numbers">${lineNumbersHtml}</div>
        <div class="code-content">
            <pre><code>${highlightedCode}</code></pre>
        </div>
    `;
    
    // 先移除其他编辑器的 active
    container.querySelectorAll('.code-editor').forEach(e => e.classList.remove('active'));
    
    container.appendChild(editor);
    
    // 显示容器
    container.classList.add('show');
    
    // 隐藏默认编辑器
    const defaultEditor = document.getElementById('editor-default-index');
    if (defaultEditor) {
        defaultEditor.style.display = 'none';
    }
    
    console.log('创建编辑器:', fileData.editorId, '内容长度:', fileData.content.length, '行数:', lineCount);
}

/**
 * 切换编辑器标签页
 */
function switchEditorTab(editorId) {
    console.log('切换到编辑器:', editorId);
    
    // 更新标签页状态
    const tabsBar = document.getElementById('editorTabsBar');
    const tabs = tabsBar.querySelectorAll('.tab');
    tabs.forEach(tab => {
        if (tab.getAttribute('data-tab') === editorId) {
            tab.classList.add('active');
        } else {
            tab.classList.remove('active');
        }
    });
    
    // 获取默认编辑器
    const defaultEditor = document.getElementById('editor-default-index');
    
    // 获取动态编辑器容器
    const fileEditorsContainer = document.getElementById('fileEditorsContainer');
    const dynamicEditors = fileEditorsContainer.querySelectorAll('.code-editor');
    
    if (editorId === 'default-index') {
        // 显示默认编辑器
        if (defaultEditor) {
            defaultEditor.style.display = 'flex';
        }
        // 隐藏文件编辑器容器
        fileEditorsContainer.classList.remove('show');
        // 移除所有动态编辑器的active
        dynamicEditors.forEach(editor => {
            editor.classList.remove('active');
        });
    } else {
        // 隐藏默认编辑器
        if (defaultEditor) {
            defaultEditor.style.display = 'none';
        }
        // 显示文件编辑器容器
        fileEditorsContainer.classList.add('show');
        
        // 切换动态编辑器的显示状态
        dynamicEditors.forEach(editor => {
            if (editor.getAttribute('data-editor') === editorId) {
                editor.classList.add('active');
                console.log('激活编辑器:', editor.id);
            } else {
                editor.classList.remove('active');
            }
        });
    }
    
    // 更新面包屑
    updateBreadcrumb(editorId);
    
    activeEditorTab = editorId;
}

/**
 * 更新面包屑导航
 */
function updateBreadcrumb(editorId) {
    const breadcrumbFileName = document.getElementById('breadcrumbFileName');
    let filename = 'index.js';

    if (editorId === 'default-index') {
        breadcrumbFileName.textContent = 'index.js';
    } else {
        const file = openedFiles.find(f => f.editorId === editorId);
        if (file) {
            breadcrumbFileName.textContent = file.name;
            filename = file.name;
        }
    }
    // 更新状态栏语言
    if (typeof updateStatusBar === 'function') updateStatusBar(filename);
}

/**
 * 关闭编辑器标签页
 */
function closeEditorTab(editorId, event) {
    event.stopPropagation();
    
    // 不允许关闭默认的 index.js
    if (editorId === 'default-index') {
        return;
    }
    
    // 从数组中移除
    const fileIndex = openedFiles.findIndex(f => f.editorId === editorId);
    if (fileIndex !== -1) {
        openedFiles.splice(fileIndex, 1);
    }
    
    // 移除标签页
    const tab = document.querySelector(`.tab[data-tab="${editorId}"]`);
    if (tab) {
        tab.remove();
    }
    
    // 移除编辑器
    const editor = document.getElementById('editor-' + editorId);
    if (editor) {
        editor.remove();
    }
    
    // 如果关闭的是当前活动的标签页，切换到其他标签页
    if (activeEditorTab === editorId) {
        // 优先切换到上一个打开的文件，否则切换到默认的 index.js
        if (openedFiles.length > 0) {
            switchEditorTab(openedFiles[openedFiles.length - 1].editorId);
        } else {
            switchEditorTab('default-index');
        }
    }
}

/**
 * 显示文件查看器（兼容旧调用，现在直接切换标签页）
 */
function showFileViewer() {
    // 不再需要显示弹窗，文件直接在编辑器标签页中打开
}

/**
 * 关闭文件查看器（兼容旧调用）
 */
function closeFileViewer() {
    // 不再需要
}

/**
 * 简单语法高亮
 */
/**
 * 自动检测文本的语言类型（用于聊天代码块高亮）
 */
function detectLanguage(text) {
    const t = text.trim();
    // Java
    if (/\b(public|private|protected)\s+(static\s+)?(void|int|String|class|boolean)\b/.test(t) ||
        /\bSystem\.out\.print/.test(t) || /@(Override|Autowired|Component|Service|Controller)\b/.test(t) ||
        /\bpackage\s+[\w.]+;/.test(t) || /\bimport\s+java\./.test(t)) return 'java';
    // Python
    if (/^\s*(def |class |import |from .+ import |if __name__)/m.test(t) ||
        /\bprint\s*\(/.test(t) && /:\s*$/m.test(t)) return 'py';
    // SQL
    if (/\b(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE|ALTER TABLE|DROP)\b/i.test(t) &&
        /\b(FROM|INTO|SET|WHERE|VALUES)\b/i.test(t)) return 'sql';
    // HTML/XML
    if (/^\s*<(!DOCTYPE|html|div|span|head|body|p|a |script|style|link|meta|xml)/im.test(t)) return 'html';
    // CSS
    if (/[.#@][\w-]+\s*\{[\s\S]*?[\w-]+\s*:/.test(t)) return 'css';
    // JSON
    if (/^\s*[\[{]/.test(t) && /"\w+"\s*:/.test(t)) {
        try { JSON.parse(t); return 'json'; } catch(e) {}
    }
    // JavaScript/TypeScript (broad check last)
    if (/\b(const|let|var|function|=>|import .+ from|export|require\(|console\.log|document\.|window\.)\b/.test(t) ||
        /\b(async|await)\s+(function|\()/.test(t)) return 'js';
    // Shell
    if (/^\s*(#!\/bin\/(bash|sh)|npm |mvn |java |git |cd |ls |mkdir |curl |chmod )/m.test(t) ||
        /\$\(.*\)/.test(t) && /\b(echo|export|if|then|fi)\b/.test(t)) return 'sh';
    // 通用：包含多个编程关键字组合就尝试 JS 高亮
    const codeScore = (t.match(/\b(if|else|for|while|return|function|class|import|const|let|var|try|catch|throw|new)\b/g) || []).length;
    if (codeScore >= 3) return 'js';
    // 纯文本 - 不高亮
    return null;
}

function applySyntaxHighlight(code, ext) {
    // HTML 转义
    code = code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    
    // 根据文件类型应用不同的高亮规则
    switch (ext) {
        case 'js':
        case 'jsx':
        case 'ts':
        case 'tsx':
            return highlightJavaScript(code);
        case 'java':
            return highlightJava(code);
        case 'py':
            return highlightPython(code);
        case 'html':
        case 'xml':
        case 'vue':
            return highlightHTML(code);
        case 'css':
            return highlightCSS(code);
        case 'json':
            return highlightJSON(code);
        case 'sql':
            return highlightSQL(code);
        case 'sh':
        case 'bash':
        case 'bat':
            return highlightShell(code);
        default:
            return code;
    }
}

/**
 * JavaScript 语法高亮
 */
function highlightJavaScript(code) {
    // 字符串
    code = code.replace(/(["'`])(?:(?!\1|\\).|\\.)*\1/g, '<span class="syntax-string">$&</span>');
    // 注释
    code = code.replace(/(\/\/.*$)/gm, '<span class="syntax-comment">$1</span>');
    code = code.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="syntax-comment">$1</span>');
    // 关键字
    const keywords = ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'class', 'extends', 'new', 'this', 'super', 'import', 'export', 'from', 'default', 'async', 'await', 'try', 'catch', 'finally', 'throw', 'typeof', 'instanceof', 'true', 'false', 'null', 'undefined'];
    keywords.forEach(kw => {
        const regex = new RegExp(`\\b(${kw})\\b`, 'g');
        code = code.replace(regex, '<span class="syntax-keyword">$1</span>');
    });
    // 数字
    code = code.replace(/\b(\d+\.?\d*)\b/g, '<span class="syntax-number">$1</span>');
    return code;
}

/**
 * Java 语法高亮
 */
function highlightJava(code) {
    // 字符串
    code = code.replace(/(["'])(?:(?!\1|\\).|\\.)*\1/g, '<span class="syntax-string">$&</span>');
    // 注释
    code = code.replace(/(\/\/.*$)/gm, '<span class="syntax-comment">$1</span>');
    code = code.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="syntax-comment">$1</span>');
    // 关键字
    const keywords = ['public', 'private', 'protected', 'static', 'final', 'class', 'interface', 'extends', 'implements', 'new', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'throws', 'void', 'int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'true', 'false', 'null', 'this', 'super', 'import', 'package', 'abstract', 'synchronized', 'volatile', 'transient', 'native', 'enum', 'assert'];
    keywords.forEach(kw => {
        const regex = new RegExp(`\\b(${kw})\\b`, 'g');
        code = code.replace(regex, '<span class="syntax-keyword">$1</span>');
    });
    // 数字
    code = code.replace(/\b(\d+\.?\d*[fFdDlL]?)\b/g, '<span class="syntax-number">$1</span>');
    // 注解
    code = code.replace(/(@\w+)/g, '<span class="syntax-class">$1</span>');
    return code;
}

/**
 * Python 语法高亮
 */
function highlightPython(code) {
    // 注释
    code = code.replace(/(#.*$)/gm, '<span class="syntax-comment">$1</span>');
    // 字符串
    code = code.replace(/(["'])(?:(?!\1|\\).|\\.)*\1/g, '<span class="syntax-string">$&</span>');
    // 关键字
    const keywords = ['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'break', 'continue', 'pass', 'try', 'except', 'finally', 'raise', 'import', 'from', 'as', 'with', 'lambda', 'True', 'False', 'None', 'and', 'or', 'not', 'in', 'is', 'global', 'nonlocal', 'async', 'await', 'yield'];
    keywords.forEach(kw => {
        const regex = new RegExp(`\\b(${kw})\\b`, 'g');
        code = code.replace(regex, '<span class="syntax-keyword">$1</span>');
    });
    // 数字
    code = code.replace(/\b(\d+\.?\d*)\b/g, '<span class="syntax-number">$1</span>');
    // 装饰器
    code = code.replace(/(@\w+)/g, '<span class="syntax-class">$1</span>');
    return code;
}

/**
 * HTML 语法高亮
 */
function highlightHTML(code) {
    // 注释
    code = code.replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="syntax-comment">$1</span>');
    // 标签
    code = code.replace(/(&lt;\/?)([\w-]+)/g, '$1<span class="syntax-tag">$2</span>');
    // 属性
    code = code.replace(/([\w-]+)(=)/g, '<span class="syntax-attr">$1</span>$2');
    // 属性值
    code = code.replace(/(=)(["'][^"']*["'])/g, '$1<span class="syntax-value">$2</span>');
    return code;
}

/**
 * CSS 语法高亮
 */
function highlightCSS(code) {
    // 注释
    code = code.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="syntax-comment">$1</span>');
    // 选择器 (简化版)
    code = code.replace(/^([^{]+)(\{)/gm, '<span class="syntax-tag">$1</span>$2');
    // 属性值
    code = code.replace(/(:\s*)([^;]+)(;)/g, '$1<span class="syntax-value">$2</span>$3');
    // 属性名
    code = code.replace(/(\s+)([\w-]+)(\s*:)/g, '$1<span class="syntax-attr">$2</span>$3');
    return code;
}

/**
 * JSON 语法高亮
 */
function highlightJSON(code) {
    // 属性名
    code = code.replace(/"([^"]+)"(\s*:)/g, '<span class="syntax-attr">"$1"</span>$2');
    // 字符串值
    code = code.replace(/(:\s*)"([^"]*)"(?=[,\}\]\n])/g, '$1<span class="syntax-string">"$2"</span>');
    // 数字
    code = code.replace(/(:\s*)(-?\d+\.?\d*)(?=[,\}\]\n])/g, '$1<span class="syntax-number">$2</span>');
    // 布尔值和 null
    code = code.replace(/(:\s*)(true|false|null)(?=[,\}\]\n])/g, '$1<span class="syntax-keyword">$2</span>');
    return code;
}

/**
 * SQL 语法高亮
 */
function highlightSQL(code) {
    // 字符串
    code = code.replace(/(["'])(?:(?!\1|\\).|\\.)*\1/g, '<span class="syntax-string">$&</span>');
    // 注释
    code = code.replace(/(--.*$)/gm, '<span class="syntax-comment">$1</span>');
    code = code.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="syntax-comment">$1</span>');
    // 关键字
    const keywords = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'DROP', 'ALTER', 'INDEX', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'AS', 'DISTINCT', 'COUNT', 'SUM', 'AVG', 'MAX', 'MIN', 'NULL', 'NOT', 'IN', 'LIKE', 'BETWEEN', 'EXISTS', 'UNION', 'ALL', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'CASCADE', 'DATABASE', 'USE', 'SHOW', 'DESCRIBE', 'EXPLAIN'];
    keywords.forEach(kw => {
        const regex = new RegExp(`\\b(${kw})\\b`, 'gi');
        code = code.replace(regex, '<span class="syntax-keyword">$1</span>');
    });
    // 数字
    code = code.replace(/\b(\d+\.?\d*)\b/g, '<span class="syntax-number">$1</span>');
    return code;
}

/**
 * Shell 语法高亮
 */
function highlightShell(code) {
    // 注释
    code = code.replace(/(#.*$)/gm, '<span class="syntax-comment">$1</span>');
    // 字符串
    code = code.replace(/(["'])(?:(?!\1|\\).|\\.)*\1/g, '<span class="syntax-string">$&</span>');
    // 关键字
    const keywords = ['if','then','else','elif','fi','for','do','done','while','case','esac','function','return','in','export','source','local','readonly','declare','typeset','unset','shift','exit','break','continue'];
    keywords.forEach(kw => {
        code = code.replace(new RegExp(`\\b(${kw})\\b`, 'g'), '<span class="syntax-keyword">$1</span>');
    });
    // 常见命令
    const cmds = ['echo','cd','ls','mkdir','rm','cp','mv','cat','grep','sed','awk','find','chmod','chown','curl','wget','git','npm','mvn','java','python','pip','docker','sudo','apt','yum','brew','kill','ps','tar','unzip','ssh','scp'];
    cmds.forEach(cmd => {
        code = code.replace(new RegExp(`\\b(${cmd})\\b`, 'g'), '<span class="syntax-function">$1</span>');
    });
    // 变量 $VAR ${VAR}
    code = code.replace(/(\$\{?\w+\}?)/g, '<span class="syntax-variable">$1</span>');
    // 数字
    code = code.replace(/\b(\d+)\b/g, '<span class="syntax-number">$1</span>');
    return code;
}

/**
 * 获取文件图标类名
 */
function getFileIconClass(ext) {
    const iconMap = {
        'js': 'js-icon',
        'jsx': 'js-icon',
        'ts': 'ts-icon',
        'tsx': 'ts-icon',
        'html': 'html-icon',
        'css': 'css-icon',
        'json': 'json-icon',
        'java': 'java-icon',
        'py': 'py-icon',
        'md': 'md-icon',
        'txt': 'txt-icon',
        'xml': 'xml-icon',
        'yml': 'yml-icon',
        'yaml': 'yml-icon',
        'sh': 'sh-icon',
        'bat': 'sh-icon',
        'sql': 'sql-icon',
        'go': 'go-icon',
        'rs': 'rs-icon',
        'c': 'c-icon',
        'cpp': 'cpp-icon',
        'h': 'c-icon',
        'hpp': 'cpp-icon',
        'vue': 'vue-icon'
    };
    return iconMap[ext] || 'txt-icon';
}

// 键盘快捷键支持
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        e.preventDefault();
        if (document.getElementById('chatPanel').style.display !== 'none') openFileDialog();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'w') {
        e.preventDefault();
        if (activeEditorTab && activeEditorTab !== 'default-index') {
            closeEditorTab(activeEditorTab, { stopPropagation: () => {} });
        }
    }
});

// ===== 聊天框自动关闭开关 =====

function toggleAutoClose() {
    _autoCloseChat = !_autoCloseChat;
    localStorage.setItem('autoCloseChat', _autoCloseChat);
    refreshAutoCloseUI();
}

function refreshAutoCloseUI() {
    const sw = document.getElementById('autoCloseSwitch');
    const label = document.getElementById('autoCloseLabel');
    const toggle = document.getElementById('autoCloseToggle');
    if (!sw) return;
    // switch ON = pinned (auto-close OFF), switch OFF = auto-close ON
    const pinned = !_autoCloseChat;
    if (pinned) {
        sw.classList.add('on');
        label.textContent = 'Pin Chat';
        if (toggle) toggle.title = 'Chat pinned (click to enable auto-close)';
    } else {
        sw.classList.remove('on');
        label.textContent = 'Pin Chat';
        if (toggle) toggle.title = 'Chat unpinned (click to pin)';
    }
}

// 页面加载时刷新UI
document.addEventListener('DOMContentLoaded', refreshAutoCloseUI);

// ===== 动态状态栏 =====

function updateStatusBar(filename) {
    const extMap = {
        'js': 'JavaScript', 'jsx': 'JavaScript JSX', 'ts': 'TypeScript', 'tsx': 'TypeScript JSX',
        'java': 'Java', 'py': 'Python', 'css': 'CSS', 'html': 'HTML', 'json': 'JSON',
        'xml': 'XML', 'md': 'Markdown', 'sql': 'SQL', 'sh': 'Shell Script', 'bat': 'Batch',
        'yml': 'YAML', 'yaml': 'YAML', 'properties': 'Properties'
    };
    const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
    const lang = extMap[ext] || 'Plain Text';
    const langEl = document.querySelector('.statusbar-right .status-item:nth-child(5) span');
    if (langEl) langEl.textContent = lang;
}

// 在 switchEditorTab 里调用 — 通过覆写 updateBreadcrumb
const _origUpdateBreadcrumb = typeof updateBreadcrumb === 'function' ? updateBreadcrumb : null;

// ===== 标题栏按钮 =====

document.addEventListener('DOMContentLoaded', function() {
    // 最小化/最大化/关闭按钮
    document.querySelector('.window-btn.minimize')?.addEventListener('click', () => {
        document.querySelector('.main-content').style.display =
            document.querySelector('.main-content').style.display === 'none' ? 'flex' : 'none';
    });
    document.querySelector('.window-btn.maximize')?.addEventListener('click', () => {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.style.display = sidebar.style.display === 'none' ? '' : 'none';
    });
    document.querySelector('.window-btn.close')?.addEventListener('click', () => {
        if (confirm('Close window? (This will log you out)')) doLogout();
    });

    // 菜单项提示
    document.querySelectorAll('.titlebar-menus .menu-item').forEach(item => {
        if (item.textContent !== 'File') {
            item.addEventListener('click', function() {
                // 简单提示
            });
        }
    });
});

// ===== Copilot 面板宽度调整 =====

function initChatResize() {
    const handle = document.getElementById('copilotResizeHandle');
    if (!handle) return;

    handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const chatBox = document.getElementById('chatBox');
        isResizing = true;
        startX = e.clientX;
        startWidth = chatBox.offsetWidth;
        document.body.style.cursor = 'ew-resize';
        document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        const chatBox = document.getElementById('chatBox');
        const delta = startX - e.clientX;
        const newWidth = Math.max(260, Math.min(startWidth + delta, window.innerWidth * 0.5));
        chatBox.style.width = newWidth + 'px';
    });

    document.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            const chatBox = document.getElementById('chatBox');
            if (chatBox) localStorage.setItem('copilotPanelWidth', chatBox.offsetWidth);
        }
    });
}

// ===== 活动栏 Tab 切换 =====

function switchActivityTab(panelId) {
    // 切换活动栏高亮
    document.querySelectorAll('.activity-bar .activity-item').forEach(item => item.classList.remove('active'));
    const items = document.querySelectorAll('.activity-bar .activity-item');
    const map = { explorer: 0, search: 1, scm: 2, debug: 3, extensions: 4 };
    if (map[panelId] !== undefined && items[map[panelId]]) {
        items[map[panelId]].classList.add('active');
    }

    // 切换侧边栏面板
    document.querySelectorAll('.sidebar-panel').forEach(p => p.style.display = 'none');
    const panel = document.getElementById('panel-' + panelId);
    if (panel) panel.style.display = '';

    // 更新侧边栏标题
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.style.display = '';

    // 聚焦搜索输入框
    if (panelId === 'search') {
        setTimeout(() => {
            const si = document.getElementById('searchInput');
            if (si) si.focus();
        }, 100);
    }
}

// ===== 文件夹展开/折叠 =====

function toggleFolder(el) {
    const children = el.nextElementSibling;
    if (!children || !children.classList.contains('tree-children')) return;
    const isOpen = children.classList.toggle('open');
    const chevron = el.querySelector('.codicon-chevron-down, .codicon-chevron-right');
    const folderIcon = el.querySelector('.codicon-folder, .codicon-folder-opened');
    if (chevron) {
        chevron.classList.toggle('codicon-chevron-down', isOpen);
        chevron.classList.toggle('codicon-chevron-right', !isOpen);
    }
    if (folderIcon) {
        folderIcon.classList.toggle('codicon-folder-opened', isOpen);
        folderIcon.classList.toggle('codicon-folder', !isOpen);
    }
}

// ===== Mock 文件内容 =====

const mockFiles = {
    'index.js': {
        ext: 'js',
        content: `/**
 * Main Application Entry Point
 * @author Developer
 * @version 1.0.0
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

// Initialize the application
const root = ReactDOM.createRoot(
    document.getElementById('root')
);

const config = {
    apiUrl: process.env.REACT_APP_API_URL,
    debug: process.env.NODE_ENV === 'development',
    version: '1.0.0'
};

root.render(
    <React.StrictMode>
        <App config={config} />
    </React.StrictMode>
);

export default config;`
    },
    'app.js': {
        ext: 'js',
        content: `import React, { useState, useEffect } from 'react';
import ChatPanel from './components/ChatPanel';
import { WebSocketProvider } from './hooks/useWebSocket';

function App({ config }) {
    const [theme, setTheme] = useState('dark');
    const [connected, setConnected] = useState(false);

    useEffect(() => {
        document.body.className = theme;
        console.log('App initialized with config:', config);
    }, [theme, config]);

    const handleConnection = (status) => {
        setConnected(status);
        console.log('Connection status:', status);
    };

    return (
        <WebSocketProvider url={config.apiUrl}>
            <div className={\`app \${theme}\`}>
                <header className="app-header">
                    <h1>Netty Chat</h1>
                    <span className={\`status \${connected ? 'online' : 'offline'}\`}>
                        {connected ? 'Connected' : 'Disconnected'}
                    </span>
                </header>
                <main>
                    <ChatPanel onConnection={handleConnection} />
                </main>
            </div>
        </WebSocketProvider>
    );
}

export default App;`
    },
    'styles.css': {
        ext: 'css',
        content: `:root {
    --bg-primary: #1e1e1e;
    --bg-secondary: #252526;
    --text-primary: #cccccc;
    --accent: #007acc;
    --success: #4ec9b0;
    --error: #f14c4c;
}

body {
    margin: 0;
    padding: 0;
    font-family: 'Segoe UI', sans-serif;
    background: var(--bg-primary);
    color: var(--text-primary);
}

.app {
    display: flex;
    flex-direction: column;
    height: 100vh;
}

.app-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 16px;
    height: 48px;
    background: var(--bg-secondary);
    border-bottom: 1px solid #333;
}

.chat-container {
    flex: 1;
    display: flex;
    overflow: hidden;
}

.message-list {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
}

.message {
    margin-bottom: 12px;
    padding: 8px 12px;
    border-radius: 6px;
    background: var(--bg-secondary);
    animation: fadeIn 0.25s ease;
}

@keyframes fadeIn {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
}`
    },
    'ChatRoom.java': {
        ext: 'java',
        content: `package com.chat.components;

import io.netty.channel.Channel;
import io.netty.channel.group.ChannelGroup;
import io.netty.channel.group.DefaultChannelGroup;
import io.netty.util.concurrent.GlobalEventExecutor;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Chat room manager for handling connected users and broadcasting messages.
 */
public class ChatRoom {
    private static final ChannelGroup channels =
        new DefaultChannelGroup(GlobalEventExecutor.INSTANCE);
    private static final ConcurrentHashMap<Channel, String> userMap =
        new ConcurrentHashMap<>();

    public static void addUser(Channel channel, String username) {
        channels.add(channel);
        userMap.put(channel, username);
        broadcastSystem(username + " joined the chat");
    }

    public static void removeUser(Channel channel) {
        String username = userMap.remove(channel);
        channels.remove(channel);
        if (username != null) {
            broadcastSystem(username + " left the chat");
        }
    }

    public static void broadcast(String sender, String message) {
        String json = String.format(
            "{\\"type\\":\\"chat\\",\\"sender\\":\\"%s\\",\\"content\\":\\"%s\\",\\"time\\":%d}",
            sender, message, System.currentTimeMillis()
        );
        channels.writeAndFlush(new TextWebSocketFrame(json));
    }

    private static void broadcastSystem(String message) {
        String json = String.format(
            "{\\"type\\":\\"system\\",\\"content\\":\\"%s\\",\\"time\\":%d}",
            message, System.currentTimeMillis()
        );
        channels.writeAndFlush(new TextWebSocketFrame(json));
    }

    public static int getOnlineCount() {
        return channels.size();
    }
}`
    },
    'MessageHandler.java': {
        ext: 'java',
        content: `package com.chat.components;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.SimpleChannelInboundHandler;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Handles incoming WebSocket messages and routes them to the appropriate handler.
 */
public class MessageHandler extends SimpleChannelInboundHandler<TextWebSocketFrame> {
    private static final Logger log = LoggerFactory.getLogger(MessageHandler.class);
    private static final Gson gson = new Gson();

    @Override
    protected void channelRead0(ChannelHandlerContext ctx, TextWebSocketFrame frame) {
        String text = frame.text();
        log.debug("Received message: {}", text);

        try {
            JsonObject json = gson.fromJson(text, JsonObject.class);
            String type = json.get("type").getAsString();

            switch (type) {
                case "login":
                    handleLogin(ctx, json);
                    break;
                case "chat":
                    handleChat(ctx, json);
                    break;
                case "ping":
                    ctx.writeAndFlush(new TextWebSocketFrame("{\\"type\\":\\"pong\\"}"));
                    break;
                default:
                    log.warn("Unknown message type: {}", type);
            }
        } catch (Exception e) {
            log.error("Error processing message", e);
        }
    }

    private void handleLogin(ChannelHandlerContext ctx, JsonObject json) {
        String username = json.get("username").getAsString();
        ChatRoom.addUser(ctx.channel(), username);
        log.info("User logged in: {}", username);
    }

    private void handleChat(ChannelHandlerContext ctx, JsonObject json) {
        String content = json.get("content").getAsString();
        String sender = ChatRoom.getUsername(ctx.channel());
        ChatRoom.broadcast(sender, content);
    }

    @Override
    public void handlerRemoved(ChannelHandlerContext ctx) {
        ChatRoom.removeUser(ctx.channel());
    }

    @Override
    public void exceptionCaught(ChannelHandlerContext ctx, Throwable cause) {
        log.error("Channel exception", cause);
        ctx.close();
    }
}`
    },
    'WebSocketConfig.java': {
        ext: 'java',
        content: `package com.chat.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

/**
 * WebSocket configuration for the chat application.
 * Registers WebSocket handlers and configures CORS settings.
 */
@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final ChatWebSocketHandler chatHandler;

    public WebSocketConfig(ChatWebSocketHandler chatHandler) {
        this.chatHandler = chatHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(chatHandler, "/ws")
                .setAllowedOrigins("*");
    }
}`
    },
    'application.properties': {
        ext: 'txt',
        content: `# Application Configuration
spring.application.name=chat-app-netty
server.port=8080

# WebSocket Configuration
websocket.port=8888

# Database (H2 Embedded)
spring.datasource.url=jdbc:h2:./chat_db;AUTO_SERVER=TRUE
spring.datasource.driverClassName=org.h2.Driver
spring.datasource.username=sa
spring.datasource.password=

# JPA / Hibernate
spring.jpa.database-platform=org.hibernate.dialect.H2Dialect
spring.jpa.hibernate.ddl-auto=update
spring.jpa.show-sql=false

# H2 Console (dev only, disabled by default)
spring.h2.console.enabled=false
spring.h2.console.path=/h2-console

# Logging
logging.level.root=INFO
logging.level.com.chat=DEBUG

# File upload limits
spring.servlet.multipart.max-file-size=10MB
spring.servlet.multipart.max-request-size=10MB`
    },
    'package.json': {
        ext: 'json',
        content: `{
  "name": "chat-app-netty",
  "version": "1.0.0",
  "description": "Real-time group chat powered by Netty WebSocket",
  "main": "src/index.js",
  "scripts": {
    "start": "react-scripts start",
    "build": "react-scripts build",
    "test": "react-scripts test",
    "lint": "eslint src/**/*.{js,jsx}",
    "format": "prettier --write src/**/*.{js,jsx,css}"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "react-scripts": "5.0.1"
  },
  "devDependencies": {
    "eslint": "^8.50.0",
    "prettier": "^3.0.3"
  },
  "browserslist": {
    "production": [">0.2%", "not dead", "not op_mini all"],
    "development": ["last 1 chrome version", "last 1 firefox version"]
  }
}`
    },
    'README.md': {
        ext: 'md',
        content: `# Netty Chat Application

A real-time group chat tool built with **Spring Boot** + **Netty WebSocket**.

## Features
- Real-time messaging via WebSocket
- Online user tracking
- Message history with pagination
- Image sharing with compression
- Desktop notifications
- VS Code themed dark UI

## Quick Start

\`\`\`bash
# Build
mvn clean package -DskipTests

# Run
java -jar target/chat-app-netty-1.0.0.jar
\`\`\`

## Architecture
- **Backend**: Spring Boot 2.7 + Netty 4.1
- **Frontend**: Vanilla JS + CSS (VS Code theme)
- **Database**: H2 (embedded)
- **Protocol**: WebSocket on port 8888

## API Endpoints
| Method | Path              | Description       |
|--------|-------------------|-------------------|
| GET    | /api/chat/history | Message history   |
| POST   | /api/chat/verify  | Verify password   |
| GET    | /api/chat/online  | Online user list  |

## License
MIT`
    },
    'pom.xml': {
        ext: 'xml',
        content: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
    <modelVersion>4.0.0</modelVersion>

    <groupId>com.chat</groupId>
    <artifactId>chat-app-netty</artifactId>
    <version>1.0.0</version>
    <packaging>jar</packaging>

    <name>Chat App Netty</name>
    <description>Simple group chat tool based on Netty</description>

    <properties>
        <maven.compiler.source>11</maven.compiler.source>
        <maven.compiler.target>11</maven.compiler.target>
        <netty.version>4.1.108.Final</netty.version>
        <spring-boot.version>2.7.18</spring-boot.version>
    </properties>

    <dependencies>
        <dependency>
            <groupId>io.netty</groupId>
            <artifactId>netty-all</artifactId>
            <version>\${netty.version}</version>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-websocket</artifactId>
        </dependency>
        <dependency>
            <groupId>com.google.code.gson</groupId>
            <artifactId>gson</artifactId>
            <version>2.10.1</version>
        </dependency>
        <dependency>
            <groupId>com.h2database</groupId>
            <artifactId>h2</artifactId>
            <version>2.2.224</version>
        </dependency>
    </dependencies>
</project>`
    },
    '.gitignore': {
        ext: 'txt',
        content: `# Compiled class files
target/
*.class

# IDE
.idea/
*.iml
.vscode/
.settings/
.project
.classpath

# OS files
.DS_Store
Thumbs.db

# Logs
*.log
logs/

# Package files
*.jar
*.war
!target/*.jar

# H2 Database
*.mv.db
*.trace.db

# Environment
.env
.env.local

# Node modules
node_modules/
dist/
build/`
    },
    'ChatTest.java': {
        ext: 'java',
        content: `package com.chat.test;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests for the Chat application.
 */
class ChatTest {
    private ChatRoom chatRoom;

    @BeforeEach
    void setUp() {
        chatRoom = new ChatRoom();
    }

    @Test
    void testUserJoin() {
        chatRoom.addUser(mockChannel(), "Alice");
        assertEquals(1, chatRoom.getOnlineCount());
    }

    @Test
    void testUserLeave() {
        Channel ch = mockChannel();
        chatRoom.addUser(ch, "Bob");
        chatRoom.removeUser(ch);
        assertEquals(0, chatRoom.getOnlineCount());
    }

    @Test
    void testBroadcastMessage() {
        chatRoom.addUser(mockChannel(), "Alice");
        chatRoom.addUser(mockChannel(), "Bob");
        // Broadcast should reach both users
        assertDoesNotThrow(() -> chatRoom.broadcast("Alice", "Hello!"));
    }

    @Test
    void testDuplicateUsername() {
        chatRoom.addUser(mockChannel(), "Alice");
        chatRoom.addUser(mockChannel(), "Alice");
        assertEquals(2, chatRoom.getOnlineCount());
    }

    private Channel mockChannel() {
        return new EmbeddedChannel();
    }
}`
    }
};

function openMockFile(filename) {
    // 高亮文件树
    document.querySelectorAll('#fileTree .tree-item.file').forEach(f => f.classList.remove('active'));
    event.currentTarget.classList.add('active');

    if (filename === 'index.js') {
        switchEditorTab('default-index');
        return;
    }

    const mock = mockFiles[filename];
    if (!mock) return;

    // 检查是否已打开
    const existing = openedFiles.find(f => f.name === filename);
    if (existing) {
        switchEditorTab(existing.editorId);
        return;
    }

    // 模拟打开文件
    const editorId = 'mock-' + filename.replace(/[^a-zA-Z0-9]/g, '-');
    const fileData = {
        name: filename,
        content: mock.content,
        type: mock.ext,
        size: mock.content.length,
        editorId: editorId
    };
    openedFiles.push(fileData);
    addEditorTab(fileData);
    createFileEditor(fileData);
    switchEditorTab(editorId);
}

// ===== 底部面板 Tab 切换 =====

// ===== 底部面板拖拽调整高度 =====

function initBottomPanelResize() {
    const handle = document.getElementById('bottomPanelResize');
    const panel = document.getElementById('bottomPanel');
    if (!handle || !panel) return;

    let dragging = false, startY = 0, startH = 0;

    handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        startY = e.clientY;
        startH = panel.offsetHeight;
        document.body.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const delta = startY - e.clientY;
        const newH = Math.max(60, Math.min(startH + delta, window.innerHeight * 0.7));
        panel.style.height = newH + 'px';
    });

    document.addEventListener('mouseup', () => {
        if (dragging) {
            dragging = false;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        }
    });
}

function switchBottomTab(viewId, tabEl) {
    document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
    if (tabEl) tabEl.classList.add('active');
    document.querySelectorAll('.panel-view').forEach(v => v.style.display = 'none');
    const view = document.getElementById('view-' + viewId);
    if (view) view.style.display = '';
}

// ===== 终端打字动画 =====

function initTerminalAnimation() {
    const terminal = document.getElementById('terminalContent');
    if (!terminal) return;

    const lines = [
        // git pull
        { text: 'user@dev:~/my-project$ ', cls: 'terminal-prompt', then: 'git pull origin main', typingSpeed: 45 },
        { text: '', delay: 400 },
        { text: 'remote: Enumerating objects: 47, done.', cls: 'terminal-info' },
        { text: 'remote: Counting objects: 100% (47/47), done.', cls: 'terminal-info' },
        { text: 'remote: Compressing objects: 100% (28/28), done.', cls: 'terminal-info' },
        { text: 'remote: Total 35 (delta 19), reused 22 (delta 7), pack-reused 0', cls: 'terminal-info' },
        { text: 'Unpacking objects: 100% (35/35), 12.86 KiB | 1.07 MiB/s, done.', cls: '' },
        { text: 'From github.com:user/chat-app-netty', cls: '' },
        { text: ' * branch            main       -> FETCH_HEAD', cls: '' },
        { text: '   a3f2e1d..c7b9a4f  main       -> origin/main', cls: '' },
        { text: 'Updating a3f2e1d..c7b9a4f', cls: '' },
        { text: 'Fast-forward', cls: '' },
        { text: ' src/main/java/com/chat/websocket/SpringWebSocketHandler.java | 42 +++++++---', cls: '' },
        { text: ' src/main/java/com/chat/controller/ChatController.java        | 38 ++++++--', cls: '' },
        { text: ' src/main/java/com/chat/entity/UserEntity.java                | 31 ++++++', cls: 'terminal-success' },
        { text: ' src/main/resources/static/app.js                             | 86 +++++++++++++', cls: '' },
        { text: ' src/main/resources/static/style.css                          | 24 ++++-', cls: '' },
        { text: ' 5 files changed, 187 insertions(+), 34 deletions(-)', cls: '' },
        { text: '' },
        // mvn build
        { text: 'user@dev:~/my-project$ ', cls: 'terminal-prompt', then: 'mvn clean package -DskipTests', typingSpeed: 40 },
        { text: '', delay: 600 },
        { text: '[INFO] Scanning for projects...', cls: 'terminal-info' },
        { text: '[INFO] ', cls: '' },
        { text: '[INFO] ----------------------< com.chat:chat-app-netty >-----------------------', cls: 'terminal-info' },
        { text: '[INFO] Building Chat App Netty 1.0.0', cls: 'terminal-info' },
        { text: '[INFO]   from pom.xml', cls: 'terminal-info' },
        { text: '[INFO] --------------------------------[ jar ]---------------------------------', cls: 'terminal-info' },
        { text: '[INFO] ', cls: '' },
        { text: '[INFO] --- maven-clean-plugin:2.5:clean (default-clean) ---', cls: 'terminal-info' },
        { text: '[INFO] Deleting /home/user/my-project/target', cls: '' },
        { text: '[INFO] ', cls: '' },
        { text: '[INFO] --- maven-resources-plugin:2.6:resources (default-resources) ---', cls: 'terminal-info' },
        { text: '[INFO] Using \'UTF-8\' encoding to copy filtered resources.', cls: '' },
        { text: '[INFO] Copying 6 resources', cls: '' },
        { text: '[INFO] ', cls: '' },
        { text: '[INFO] --- maven-compiler-plugin:3.11.0:compile (default-compile) ---', cls: 'terminal-info' },
        { text: '[INFO] Changes detected - recompiling the module!', cls: '' },
        { text: '[INFO] Compiling 14 source files with javac [debug target 11]', cls: '' },
        { text: '[INFO] ', cls: '' },
        { text: '[INFO] --- maven-jar-plugin:2.4:jar (default-jar) ---', cls: 'terminal-info' },
        { text: '[INFO] Building jar: /home/user/my-project/target/chat-app-netty-1.0.0.jar', cls: '' },
        { text: '[INFO] ', cls: '' },
        { text: '[INFO] --- spring-boot-maven-plugin:2.7.18:repackage (default) ---', cls: 'terminal-info' },
        { text: '[INFO] Replacing main artifact with repackaged archive', cls: '' },
        { text: '[INFO] ------------------------------------------------------------------------', cls: '' },
        { text: '✓ BUILD SUCCESS', cls: 'terminal-success' },
        { text: '[INFO] ------------------------------------------------------------------------', cls: '' },
        { text: '[INFO] Total time:  6.600 s', cls: 'terminal-info' },
        { text: '[INFO] Finished at: 2026-03-27T10:42:08+08:00', cls: 'terminal-info' },
        { text: '' },
        // java run
        { text: 'user@dev:~/my-project$ ', cls: 'terminal-prompt', then: 'java -jar target/chat-app-netty-1.0.0.jar', typingSpeed: 35 },
        { text: '', delay: 500 },
        { text: '', cls: '' },
        { text: '  .   ____          _            __ _ _', cls: '' },
        { text: ' /\\\\ / ___\'_ __ _ _(_)_ __  __ _ \\ \\ \\ \\', cls: '' },
        { text: '( ( )\\___ | \'_ | \'_| | \'_ \\/ _` | \\ \\ \\ \\', cls: '' },
        { text: ' \\\\/  ___)| |_)| | | | | || (_| |  ) ) ) )', cls: '' },
        { text: '  \'  |____| .__|_| |_|_| |_\\__, | / / / /', cls: '' },
        { text: ' =========|_|==============|___/=/_/_/_/', cls: '' },
        { text: ' :: Spring Boot ::               (v2.7.18)', cls: 'terminal-info' },
        { text: '' },
        { text: '2026-03-27 10:42:10.505  INFO --- [main] com.chat.ChatApplication  : Starting ChatApplication using Java 11.0.23', cls: 'terminal-info' },
        { text: '2026-03-27 10:42:10.508 DEBUG --- [main] com.chat.ChatApplication  : Running with Spring Boot v2.7.18, Spring v5.3.31', cls: '' },
        { text: '2026-03-27 10:42:10.509  INFO --- [main] com.chat.ChatApplication  : No active profile set, falling back to default', cls: 'terminal-info' },
        { text: '2026-03-27 10:42:10.845  INFO --- [main] .s.d.r.c.RepositoryConfigurationDelegate : Bootstrapping Spring Data JPA repositories in DEFAULT mode.', cls: '' },
        { text: '2026-03-27 10:42:10.879  INFO --- [main] .s.d.r.c.RepositoryConfigurationDelegate : Finished Spring Data repository scanning in 28 ms. Found 2 JPA repository interfaces.', cls: '' },
        { text: '2026-03-27 10:42:11.326  INFO --- [main] o.s.b.w.embedded.tomcat.TomcatWebServer  : Tomcat initialized with port(s): 8080 (http)', cls: 'terminal-info' },
        { text: '2026-03-27 10:42:11.332  INFO --- [main] o.apache.catalina.core.StandardService   : Starting service [Tomcat]', cls: '' },
        { text: '2026-03-27 10:42:11.332  INFO --- [main] org.apache.catalina.core.StandardEngine  : Starting Servlet engine: [Apache Tomcat/9.0.83]', cls: '' },
        { text: '2026-03-27 10:42:11.380  INFO --- [main] o.a.c.c.C.[Tomcat].[localhost].[/]       : Initializing Spring embedded WebApplicationContext', cls: '' },
        { text: '2026-03-27 10:42:11.397  INFO --- [main] com.zaxxer.hikari.HikariDataSource       : HikariPool-1 - Starting...', cls: '' },
        { text: '2026-03-27 10:42:11.605  INFO --- [main] com.zaxxer.hikari.HikariDataSource       : HikariPool-1 - Start completed.', cls: 'terminal-success' },
        { text: '2026-03-27 10:42:11.611  INFO --- [main] o.s.b.a.h2.H2ConsoleAutoConfiguration    : H2 console available at \'/h2-console\'. Database available at \'jdbc:h2:./chat_db\'', cls: 'terminal-info' },
        { text: '2026-03-27 10:42:11.726  INFO --- [main] org.hibernate.Version                    : HHH000412: Hibernate ORM core version 5.6.15.Final', cls: '' },
        { text: '2026-03-27 10:42:11.952  INFO --- [main] org.hibernate.dialect.Dialect            : HHH000400: Using dialect: org.hibernate.dialect.H2Dialect', cls: '' },
        { text: '2026-03-27 10:42:12.278  INFO --- [main] o.h.e.t.j.p.i.JtaPlatformInitiator      : HHH000490: Using JtaPlatform implementation: [org.hibernate.engine.transaction.jta.platform.internal.NoJtaPlatform]', cls: '' },
        { text: '2026-03-27 10:42:12.283  INFO --- [main] j.LocalContainerEntityManagerFactoryBean : Initialized JPA EntityManagerFactory for persistence unit \'default\'', cls: '' },
        { text: '2026-03-27 10:42:12.562  INFO --- [main] c.c.storage.ChatMessageStorageService    : Loading message history from database...', cls: '' },
        { text: '2026-03-27 10:42:12.593  INFO --- [main] c.c.storage.ChatMessageStorageService    : Loaded 0 messages into memory cache', cls: '' },
        { text: '2026-03-27 10:42:12.631  INFO --- [main] com.chat.config.WebSocketConfig          : WebSocket handler registered to /ws path', cls: 'terminal-info' },
        { text: '2026-03-27 10:42:12.795  INFO --- [main] o.s.b.a.w.s.WelcomePageHandlerMapping    : Adding welcome page: class path resource [static/index.html]', cls: '' },
        { text: '2026-03-27 10:42:12.927  INFO --- [main] o.s.b.w.embedded.tomcat.TomcatWebServer  : Tomcat started on port(s): 8080 (http) with context path \'\'', cls: 'terminal-success' },
        { text: '' },
        { text: '✓ Started ChatApplication in 2.67 seconds (JVM running for 2.944)', cls: 'terminal-success' },
        { text: '✓ WebSocket server started successfully, listening on port: 8888', cls: 'terminal-success' },
        { text: '' },
        { text: '  ┌──────────────────────────────────────────────────┐', cls: '' },
        { text: '  │                                                  │', cls: '' },
        { text: '  │   App running at:                                │', cls: '' },
        { text: '  │   - Local:   http://localhost:8080               │', cls: 'terminal-success' },
        { text: '  │   - WS:      ws://localhost:8888/ws              │', cls: 'terminal-success' },
        { text: '  │   - H2:      http://localhost:8080/h2-console    │', cls: 'terminal-info' },
        { text: '  │                                                  │', cls: '' },
        { text: '  │   API endpoints:                                 │', cls: '' },
        { text: '  │   - POST /api/chat/login                        │', cls: '' },
        { text: '  │   - POST /api/chat/register                     │', cls: '' },
        { text: '  │   - GET  /api/chat/users/online                 │', cls: '' },
        { text: '  │   - GET  /api/chat/messages/history             │', cls: '' },
        { text: '  │   - GET  /api/chat/status                       │', cls: '' },
        { text: '  │                                                  │', cls: '' },
        { text: '  └──────────────────────────────────────────────────┘', cls: '' },
        { text: '' },
        // run tests
        { text: 'user@dev:~/my-project$ ', cls: 'terminal-prompt', then: 'curl -s http://localhost:8080/api/chat/status | python3 -m json.tool', typingSpeed: 30 },
        { text: '', delay: 400 },
        { text: '{', cls: '' },
        { text: '    "onlineUsers": 0,', cls: '' },
        { text: '    "status": "running",', cls: 'terminal-success' },
        { text: '    "timestamp": 1711507332847', cls: '' },
        { text: '}', cls: '' },
        { text: '' },
        // git log
        { text: 'user@dev:~/my-project$ ', cls: 'terminal-prompt', then: 'git log --oneline -8', typingSpeed: 45 },
        { text: '', delay: 300 },
        { text: 'c7b9a4f (HEAD -> main) feat: add user registration and login', cls: 'terminal-success' },
        { text: 'a3f2e1d fix: chat panel close on single click', cls: '' },
        { text: '8e2c4b7 feat: syntax highlighting in chat code blocks', cls: '' },
        { text: '5d1f3a9 refactor: copilot-style docked chat panel', cls: '' },
        { text: '2c8b6e3 feat: duplicate login detection and kick', cls: '' },
        { text: 'f4a7d12 feat: activity bar tab switching + mock files', cls: '' },
        { text: 'b9e1c45 fix: spring-boot-maven-plugin repackage goal', cls: '' },
        { text: '71d0a8f init: project scaffold with Spring Boot + Netty', cls: '' },
        { text: '' },
        // neofetch style system info
        { text: 'user@dev:~/my-project$ ', cls: 'terminal-prompt', then: 'echo "System ready."', typingSpeed: 40 },
        { text: '', delay: 200 },
        { text: 'System ready.', cls: 'terminal-success' },
        { text: '' },
        { text: 'user@dev:~/my-project$ ', cls: 'terminal-prompt', cursor: true },
    ];

    let lineIndex = 0;
    terminal.innerHTML = '';

    function renderNextLine() {
        if (lineIndex >= lines.length) return;
        const lineData = lines[lineIndex];
        lineIndex++;

        const div = document.createElement('div');
        div.className = 'terminal-line';

        if (lineData.then) {
            // Prompt + typing effect
            const prompt = document.createElement('span');
            prompt.className = lineData.cls || '';
            prompt.textContent = lineData.text;
            div.appendChild(prompt);
            terminal.appendChild(div);
            terminal.scrollTop = terminal.scrollHeight;

            let charIdx = 0;
            const typed = document.createElement('span');
            div.appendChild(typed);
            const typeInterval = setInterval(() => {
                typed.textContent += lineData.then[charIdx];
                charIdx++;
                terminal.scrollTop = terminal.scrollHeight;
                if (charIdx >= lineData.then.length) {
                    clearInterval(typeInterval);
                    setTimeout(renderNextLine, 300);
                }
            }, lineData.typingSpeed || 50);
        } else if (lineData.cursor) {
            const prompt = document.createElement('span');
            prompt.className = lineData.cls || '';
            prompt.textContent = lineData.text;
            div.appendChild(prompt);
            const cursor = document.createElement('span');
            cursor.className = 'cursor';
            cursor.textContent = '|';
            div.appendChild(cursor);
            terminal.appendChild(div);
            terminal.scrollTop = terminal.scrollHeight;
        } else {
            if (lineData.cls) {
                const span = document.createElement('span');
                span.className = lineData.cls;
                span.textContent = lineData.text;
                div.appendChild(span);
            } else {
                div.textContent = lineData.text || '\u00A0';
            }
            terminal.appendChild(div);
            terminal.scrollTop = terminal.scrollHeight;
            setTimeout(renderNextLine, lineData.delay || 120);
        }
    }

    renderNextLine();
}

// ===== Mock 搜索 =====

function doMockSearch(query) {
    const results = document.getElementById('searchResults');
    if (!query || query.length < 2) {
        results.innerHTML = '<div class="search-hint">Type to search across all project files</div>';
        return;
    }

    const q = query.toLowerCase();
    let html = '';
    let totalMatches = 0;

    for (const [filename, file] of Object.entries(mockFiles)) {
        const lines = file.content.split('\n');
        const matches = [];
        lines.forEach((line, i) => {
            if (line.toLowerCase().includes(q)) {
                matches.push({ num: i + 1, text: line.trim() });
            }
        });
        if (matches.length > 0) {
            totalMatches += matches.length;
            html += `<div class="search-file-group">`;
            html += `<div class="search-file-name" onclick="openMockFile('${filename}')"><i class="codicon codicon-file"></i> ${filename} <span class="search-match-count">${matches.length}</span></div>`;
            matches.slice(0, 3).forEach(m => {
                const highlighted = m.text.replace(new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '<span class="search-highlight">$&</span>');
                html += `<div class="search-match-line" onclick="openMockFile('${filename}')"><span class="search-line-num">${m.num}</span>${highlighted}</div>`;
            });
            if (matches.length > 3) {
                html += `<div class="search-more">${matches.length - 3} more matches</div>`;
            }
            html += `</div>`;
        }
    }

    if (totalMatches === 0) {
        results.innerHTML = '<div class="search-hint">No results found</div>';
    } else {
        results.innerHTML = `<div class="search-summary">${totalMatches} results in ${html.split('search-file-group').length - 1} files</div>` + html;
    }
}

// ===== Mock Debug =====

function startMockDebug() {
    const vars = document.getElementById('debugVars');
    if (!vars) return;

    const btn = document.querySelector('.debug-start-btn');
    if (btn) {
        btn.innerHTML = '<i class="codicon codicon-debug-stop" style="color:#f14c4c"></i>';
        btn.onclick = stopMockDebug;
    }

    let tick = 0;
    window._debugInterval = setInterval(() => {
        tick++;
        vars.innerHTML = `
            <div class="debug-var"><span class="debug-var-name">port</span> <span class="debug-var-value">8888</span></div>
            <div class="debug-var"><span class="debug-var-name">host</span> <span class="debug-var-value">"0.0.0.0"</span></div>
            <div class="debug-var"><span class="debug-var-name">onlineUsers</span> <span class="debug-var-value">${Math.floor(Math.random() * 5) + 1}</span></div>
            <div class="debug-var"><span class="debug-var-name">isRunning</span> <span class="debug-var-value" style="color:#4ec9b0">true</span></div>
            <div class="debug-var"><span class="debug-var-name">uptime</span> <span class="debug-var-value">${tick}s</span></div>
            <div class="debug-var"><span class="debug-var-name">messagesProcessed</span> <span class="debug-var-value">${tick * 3 + Math.floor(Math.random() * 5)}</span></div>
        `;
    }, 1000);
}

function stopMockDebug() {
    if (window._debugInterval) {
        clearInterval(window._debugInterval);
        window._debugInterval = null;
    }
    const btn = document.querySelector('.debug-start-btn');
    if (btn) {
        btn.innerHTML = '<i class="codicon codicon-debug-start"></i>';
        btn.onclick = startMockDebug;
    }
    const vars = document.getElementById('debugVars');
    if (vars) {
        vars.innerHTML = `
            <div class="debug-var"><span class="debug-var-name">port</span> <span class="debug-var-value">8888</span></div>
            <div class="debug-var"><span class="debug-var-name">host</span> <span class="debug-var-value">"0.0.0.0"</span></div>
            <div class="debug-var"><span class="debug-var-name">onlineUsers</span> <span class="debug-var-value">0</span></div>
            <div class="debug-var"><span class="debug-var-name">isRunning</span> <span class="debug-var-value">false</span></div>
        `;
    }
}
