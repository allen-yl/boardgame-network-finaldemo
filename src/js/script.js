// --- 1. 模擬資料庫 (Mock Data) & 全域變數 ---

const defaultGames = [
    { id: 1, name: "卡坦島 (Catan)", category: "策略", players: "3-4人", image: "images/catan.jpg", description: "玩家扮演拓荒者，在卡坦島上建立聚落、城鎮與道路。透過擲骰與交易資源來發展，爭取成為島上最強大的勢力。這是一款經典的德式桌遊，強調交易與談判技巧。" },
    { id: 2, name: "璀璨寶石 (Splendor)", category: "輕策略", players: "2-4人", image: "images/splendor.jpg", description: "玩家扮演文藝復興時期的富商，透過收集寶石換取發展卡，吸引貴族來訪，獲得聲望，成為最受矚目的珠寶商。規則簡單好上手，但充滿策略深度。" },
    { id: 3, name: "阿瓦隆 (Avalon)", category: "陣營", players: "5-10人", image: "images/avalon.jpg", description: "亞瑟王的忠臣與莫德雷德的爪牙之間的陣營對決。玩家需隱藏身分，透過邏輯推理與話術來完成任務或破壞行動。這是派對與聯誼必備的經典遊戲。" },
    { id: 4, name: "機密代號 (Codenames)", category: "派對", players: "4-8人", image: "images/codenames.jpg", description: "兩隊間諜首領給出單字提示，隊員需猜出己方代號，同時避免猜到敵方代號或觸碰致命的殺手。考驗團隊默契與聯想力的文字遊戲。" },
    { id: 5, name: "龍焰魔法鎮 (Flamecraft)", category: "策略", players: "1-5人", image: "images/flamecraft.jpg", description: "玩家扮演火焰龍守護者，在魔法鎮中協助工匠，收集資源與施展魔法，與可愛的龍寶寶們一起建設城鎮。美術風格極度可愛，療癒系策略遊戲。" },
    { id: 6, name: "碰! (Bang!)", category: "陣營", players: "4-7人", image: "images/bang.jpg", description: "西部牛仔主題的陣營遊戲，警長、歹徒與叛徒之間的槍戰對決。利用手牌進行攻擊與防禦，判斷誰是敵是友，只有最後存活的人才能獲勝。" },
    { id: 7, name: "妙語說書人 (Dixit)", category: "派對", players: "3-6人", image: "images/dixit.jpg", description: "用圖片說故事，考驗默契與想像力。敘述者需給出既不能太直白也不能太隱晦的提示，讓其他玩家猜測哪張是你的牌。卡牌畫風唯美，充滿藝術感。" },
    { id: 8, name: "瘋狂實驗室 (Dr. Eureka)", category: "輕策略", players: "2-4人", image: "images/dr_eureka.jpg", description: "玩家扮演瘋狂科學家，透過移動試管中的彩色球體來完成實驗任務。這是一款考驗手眼協調與快速反應的遊戲，適合全家大小一起玩。" },
    { id: 9, name: "文明繪卷 (Tapestry)", category: "策略", players: "1-5人", image: "images/tapestry.jpg", description: "文明發展主題的策略遊戲，玩家從史前時代一路發展到未來科技。透過探索、科技、文化與軍事等多種路徑來建立獨特的文明，爭取最高分數。" },
    { id: 10, name: "狼人殺 (Werewolf)", category: "陣營", players: "7-6~18人 + 1名主持者", image: "images/werewolf.jpg", description: "經典的社交推理遊戲，村民與狼人之間的心理戰。玩家需透過討論與投票找出潛伏的狼人，同時狼人則試圖混淆視聽，消滅村民。適合大型聚會與派對。" },
    { id: 11, name: "骷髏與玫瑰(Skull & Roses)", category: "派對", players: "3-6人", image: "images/skull_roses.jpg", description: "一款心理戰與猜測的派對遊戲，玩家輪流放置骷髏或玫瑰卡片，並嘗試猜測對手的卡片組合。適合喜歡刺激與策略的玩家。" },
    { id: 12, name: "馬尼拉(Manila)", category: "輕策略", players: "3-5人", image: "images/manila.jpg", description: "一款以18世紀菲律賓為背景的交易與冒險遊戲，玩家扮演商人，透過競標、航行與交易來賺取財富。規則簡單但充滿策略性，適合家庭與朋友聚會。" }
];

// 會員帳密已移到 Server (server/server.py)，前端不再存放任何密碼

// 每一盒桌遊的庫存 (健康值、缺件、借給誰) 改由 Server 管理，見 borrow.js

// 揪團資料改由 Server 管理 (連線後由 state 推播填入)
let lfgPosts = [];
let serverState = null;   // Server 推播的桌況/揪團
let resDate = null;       // 預約頁目前查看的日期
let authToken = localStorage.getItem('authToken') || null;

// 🌟 全域翻譯字典：讓系統知道資料庫的中文字對應什麼英文
const i18n = {
    '策略': 'Strategy',
    '輕策略': 'Light Strategy',
    '陣營': 'Faction',
    '派對': 'Party',
    '全部': 'All',
    '良好': 'Good',
    '輕微磨損': 'Slight Wear',
    '缺件警告': 'Missing Parts',
    '嚴重損耗': 'Severe Damage',
    '桌遊新手': 'Board Game Rookie',
    '白銀策略家': 'Silver Strategist',
    '桌遊之神': 'God of Board Games'
};

let games = [];
let users = [];
let reservations = [];

let activeTab = 'tables'; 
let currentUser = null; 
let currentPage = 'home';
let categoryFilter = '全部';
let currentCaptcha = ''; 
let searchQuery = ''; 
let currentLang = 'zh'; 

function loadAllData() {
    // 桌遊清單與每一盒的庫存改由 Server 管理 (state.games / state.boxes)；
    // 連上 Server 之前先用內建清單顯示首頁輪播
    games = [...defaultGames];

    // 會員、預約、揪團改由 Server 統一管理 (見 server/server.py)，這裡不再讀 localStorage

    
    // 先用快取顯示登入者，連上 Server 後會用 token 向 Server 驗證 (resume)
    const storedCurr = localStorage.getItem('currentUser');
    currentUser = (storedCurr && authToken) ? JSON.parse(storedCurr) : null;
}

function saveCurrentUser() { 
    if(currentUser) localStorage.setItem('currentUser', JSON.stringify(currentUser)); 
    else localStorage.removeItem('currentUser');
    if(authToken) localStorage.setItem('authToken', authToken);
    else localStorage.removeItem('authToken');
}

// --- 核心功能函數 ---

function init() {
    // 🌟 加入「資料版本控制」：
    // 只要這裡的版號跟隊友電腦裡的不一樣，系統就會強制洗掉他們舊的錯誤資料，改用 Server 推播的資料！
    const APP_VERSION = "4.0";
    if (localStorage.getItem('appVersion') !== APP_VERSION) {
        // 只清本網站自己的舊資料；不要 clear() 全部，否則會把監控台 (同網域) 的登入也清掉
        ['games', 'inventory', 'users', 'reservations', 'lfgPosts', 'chatMessages', 'currentUser', 'authToken']
            .forEach(k => localStorage.removeItem(k));
        localStorage.setItem('appVersion', APP_VERSION);
    }

    loadAllData(); // 讀取資料
    resetBotChat(); // 聊天室 (live.js)：先放客服機器人的歡迎訊息

    renderNavbar();
    renderPage('home');
    lucide.createIcons();
    setTimeout(() => { try { initCarousel(); } catch(e) { console.error(e); } }, 100);
    setupNetwork();
}

// --- 網路連線：與 Server 同步 ---
function setupNetwork() {
    Net.on('open', async (info) => {
        if (authToken) {   // 先恢復登入，再拿狀態，畫面才知道「我」是誰
            const r = await Net.request('resume', { token: authToken });
            if (r.ok) { currentUser = r.data.user; saveCurrentUser(); renderNavbar(); }
            else {
                currentUser = null; authToken = null; saveCurrentUser(); renderNavbar(); resetChatRooms();
                if (['reservation', 'profile'].includes(currentPage) || currentPage.startsWith('admin')) {
                    alert(tr('登入已過期 (Server 可能重新啟動過)，請重新登入', 'Session expired, please login again'));
                    renderPage('login');
                }
            }
        }
        const st = await Net.request('get_state');
        if (st.ok) applyServerState(st.data);
        if (info && info.reconnected) {
            toast(tr('🔌 已重新連上 Server，資料已同步', '🔌 Reconnected, data synced'), 'success');
            reloadChatRooms();
        }
        if (currentPage.startsWith('admin-')) renderPage(currentPage);
    });
    Net.on('state', data => applyServerState(data));   // 別的 Client 改了資料，Server 主動推播
    let lastNetState = null;
    Net.on('status', s => {                             // 連線狀態改變 (不是每次心跳) 才重畫桌況
        if (s.state === lastNetState) return;
        lastNetState = s.state;
        if (currentPage === 'reservation') refreshReservationView();
    });
    Net.connect();
}

function applyServerState(data) {
    serverState = data;
    lfgPosts = data.lfg || [];
    if (currentPage === 'reservation') refreshReservationView();
    if (currentPage === 'admin-reservations') fetchAdminData('admin-reservations');
    syncChatRooms();
    if (data.games) {                 // 桌遊清單與借用狀態 (borrow.js)
        const changed = data.games.map(g => g.id).join() !== games.map(g => g.id).join();
        games = data.games;
        boxes = data.boxes || [];
        queues = data.queues || {};
        if (changed && currentPage === 'home') initCarousel();
        refreshGamesView();
    }
}

function tr(zh, en) { return currentLang === 'zh' ? zh : en; }

const errEn = {
    AUTH_FAILED: 'Invalid username or password', USER_EXISTS: 'Username already taken', NOT_LOGGED_IN: 'Please login first',
    SLOT_TAKEN: 'This table is already booked at that time', DUPLICATE: 'You already have a booking at this time',
    OVER_CAPACITY: 'Party size exceeds table capacity', INVALID_INPUT: 'Invalid input', LFG_FULL: 'This group is full',
    LFG_JOINED: 'You already joined this group', FORBIDDEN: 'Permission denied', NOT_FOUND: 'Not found',
    DISCONNECTED: 'Cannot reach the server', TIMEOUT: 'Server did not respond (timeout)',
    NOT_MEMBER: 'You are not a member of this group', TOO_FAST: 'You are sending too fast',
    GAME_IN_USE: 'All boxes are on loan, you can join the queue', GAME_UNAVAILABLE: 'Under repair (missing parts or damaged)',
    ALREADY_BORROWED: 'You already borrowed this game', ALREADY_QUEUED: 'You are already in the queue', LOAN_LIMIT: 'You can borrow at most 2 boxes'
};
// 錯誤改用 toast 顯示 (不會像 alert 一樣卡住畫面)，並附上 Server 回的錯誤代碼
function showError(r) {
    toast((currentLang === 'zh' ? '❌ ' + r.error : '❌ ' + (errEn[r.code] || r.error)) + `  (${r.code})`, 'error', 5000);
}

// 被管理員踢除，或 token 失效：清掉本機的登入狀態
function forceLocalLogout() {
    currentUser = null; authToken = null; saveCurrentUser(); resetChatRooms(); renderNavbar(); renderPage('home');
}

function afterLogin(msg) {
    saveCurrentUser();
    toast(msg, 'success');
    renderNavbar(); renderPage('home'); syncChatRooms();
}

async function login(event) {
    event.preventDefault();
    const form = event.target;
    const r = await Net.request('login', { username: form.username.value.trim(), password: form.password.value });
    if (!r.ok) { showError(r); return; }
    currentUser = r.data.user; authToken = r.data.token;
    const roleName = currentUser.role === 'admin' ? tr('管理員', 'Admin') : tr('會員', 'Member');
    afterLogin(tr(`歡迎回來，${currentUser.name}！身分：${roleName}`, `Welcome back, ${currentUser.name}! Role: ${roleName}`));
}

async function register(event) {
    event.preventDefault();
    const form = event.target;
    if (form.captcha.value !== currentCaptcha) {
        alert(tr("驗證碼錯誤，請重新輸入！", "Incorrect captcha, please try again!"));
        form.captcha.value = ''; refreshCaptcha(); form.captcha.focus(); return;
    }
    if (form.password.value !== form.confirmPassword.value) {
        alert(tr("密碼和確認密碼不一致", "Passwords do not match")); return;
    }
    // 帳號是否重複改由 Server 判斷 (所有 Client 共用同一份會員資料)
    const r = await Net.request('register', { username: form.username.value.trim(), name: form.name.value.trim(), password: form.password.value });
    if (!r.ok) { showError(r); return; }
    currentUser = r.data.user; authToken = r.data.token;
    afterLogin(tr(`註冊成功！歡迎 ${currentUser.name}！`, `Registration successful! Welcome ${currentUser.name}!`));
}

function refreshCaptcha() {
    currentCaptcha = Math.floor(1000 + Math.random() * 9000).toString();
    const display = document.getElementById('captchaDisplay');
    if (display) { display.textContent = currentCaptcha; display.classList.add('bg-gray-300'); setTimeout(() => display.classList.remove('bg-gray-300'), 200); }
}

function logout() {
    if (authToken) Net.request('logout', { token: authToken });
    forceLocalLogout();
}

function navigateTo(page) {
    if (!currentUser && (page === 'reservation' || page === 'profile')) {
        alert(currentLang === 'zh' ? "請先登入會員才能使用此功能！" : "Please login to access this feature!");
        renderPage('login'); return;
    }
    renderPage(page);
    const mobileMenu = document.getElementById('mobile-menu');
    if(mobileMenu) mobileMenu.classList.add('hidden');
}

function toggleMobileMenu() { document.getElementById('mobile-menu').classList.toggle('hidden'); }

function renderNavbar() {
    const desktopMenu = document.getElementById('desktop-menu');
    const mobileMenu = document.getElementById('mobile-menu');
    const role = currentUser?.role || 'guest';
    
    const txtHome = currentLang === 'zh' ? '首頁' : 'Home';
    let menuItems = `<button onclick="navigateTo('home')" class="px-3 py-2 rounded-md text-sm font-medium text-white hover:bg-indigo-100 hover:text-indigo-700 transition">${txtHome}</button>`;

    if (role === 'admin') {
        menuItems += `
            <button onclick="navigateTo('admin-games')" class="px-3 py-2 rounded-md text-sm font-medium text-white hover:bg-indigo-100 hover:text-indigo-700 transition">${currentLang === 'zh' ? '桌遊管理' : 'Manage Games'}</button>
            <button onclick="navigateTo('admin-users')" class="px-3 py-2 rounded-md text-sm font-medium text-white hover:bg-indigo-100 hover:text-indigo-700 transition">${currentLang === 'zh' ? '會員管理' : 'Manage Users'}</button>
            <button onclick="navigateTo('admin-reservations')" class="px-3 py-2 rounded-md text-sm font-medium text-white hover:bg-indigo-100 hover:text-indigo-700 transition">${currentLang === 'zh' ? '預約管理' : 'Reservations'}</button>
            <button onclick="navigateTo('admin-inventory')" class="px-3 py-2 rounded-md text-sm font-medium text-yellow-300 hover:bg-indigo-100 hover:text-indigo-700 transition">
                <i data-lucide="scan-line" class="w-4 h-4 inline mr-1"></i>${currentLang === 'zh' ? '庫存與維護' : 'Inventory'}
            </button>
            <a href="monitor.html" target="_blank" class="px-3 py-2 rounded-md text-sm font-medium text-cyan-300 hover:bg-indigo-100 hover:text-indigo-700 transition">
                📡 ${tr('監控台', 'Monitor')}
            </a>
        `;
    } else {
        menuItems += `
            <button onclick="navigateTo('games')" class="px-3 py-2 rounded-md text-sm font-medium text-white hover:bg-indigo-100 hover:text-indigo-700 transition">${currentLang === 'zh' ? '桌遊清單' : 'Games'} 🎲</button>
            <button onclick="navigateTo('reservation')" class="px-3 py-2 rounded-md text-sm font-medium text-white hover:bg-indigo-100 hover:text-indigo-700 transition">${currentLang === 'zh' ? '智慧預約' : 'Booking'} 📆</button>
        `;
    }

    let rightSide = '';
    if (currentUser) {
        // 🌟 這裡會自動從字典抓稱號翻譯！
        let displayTitle = currentUser.title || '';
        displayTitle = currentLang === 'zh' ? displayTitle : (i18n[displayTitle] || displayTitle);
        const roleLabel = role === 'admin' ? (currentLang === 'zh' ? '管理員' : 'Admin') : 'LV.' + (currentUser.level || 1) + ' ' + (displayTitle || (currentLang === 'zh' ? '會員' : 'Member'));
        
        rightSide = `
            <div class="border-l pl-4 ml-4 flex items-center space-x-3">
                <div class="flex flex-col items-end cursor-pointer hover:opacity-80 transition" onclick="navigateTo('profile')" title="進入會員中心">
                    <span class="text-sm font-bold text-yellow-300 border-b border-transparent hover:border-yellow-300">${esc(currentUser.name)}</span>
                    <span class="text-xs text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">${roleLabel}</span>
                </div>
                <button onclick="logout()" class="text-gray-300 hover:text-red-400 p-2" title="登出">
                    <i data-lucide="log-out" class="w-5 h-5"></i>
                </button>
            </div>
        `;
    } else {
        rightSide = `
            <div class="border-l pl-4 ml-4 flex items-center space-x-3">
                <span class="text-sm text-gray-300">${currentLang === 'zh' ? '訪客' : 'Guest'}</span>
                <button onclick="navigateTo('login')" class="flex items-center bg-indigo-600 text-white px-4 py-2 rounded-full hover:bg-indigo-700 transition text-sm">
                    <i data-lucide="log-in" class="w-4 h-4 mr-1"></i> ${currentLang === 'zh' ? '登入' : 'Login'}
                </button>
            </div>
        `;
    }

    if (desktopMenu) desktopMenu.innerHTML = menuItems + rightSide;
    if (mobileMenu) {
        mobileMenu.innerHTML = menuItems + (currentUser ? 
            `<div class="border-t pt-2 mt-2">
                <button onclick="navigateTo('profile')" class="w-full text-left px-3 py-2 text-yellow-500 font-bold">${currentLang === 'zh' ? '會員中心' : 'Profile'}</button>
                <button onclick="logout()" class="w-full text-left px-3 py-2 text-red-600">${currentLang === 'zh' ? '登出' : 'Logout'} (${esc(currentUser.name)})</button>
            </div>` : 
            `<div class="border-t pt-2 mt-2">
                <button onclick="navigateTo('login')" class="w-full text-left px-3 py-2 text-indigo-600">${currentLang === 'zh' ? '登入' : 'Login'}</button>
            </div>`
        );
    }
    lucide.createIcons();
}

// --- 2. 畫面渲染核心 (前台頁面) ---

function renderPage(page, fromServer = false) {
    currentPage = page;
    // 後台頁面：先向 Server 要最新資料，拿到後再畫一次
    if (!fromServer && (page === 'admin-users' || page === 'admin-reservations')) fetchAdminData(page);
    const root = document.getElementById('app-root');
    root.innerHTML = ''; 

    switch(page) {
        case 'home':
            root.innerHTML = `
                <div class="space-y-12 pb-12">
                    <div class="relative bg-transparent text-white py-20 px-4 overflow-hidden">
                        <div class="absolute inset-0 opacity-20">
                            <div class="absolute top-0 left-0 w-32 h-32 bg-yellow-400 rounded-full filter blur-xl opacity-70"></div>
                            <div class="absolute top-0 right-0 w-32 h-32 bg-purple-400 rounded-full filter blur-xl opacity-70"></div>
                        </div>
                        <div class="max-w-7xl mx-auto flex flex-col md:flex-row items-center md:items-stretch gap-8">
                            <div class="w-full md:w-1/2 z-10 flex flex-col justify-center items-center text-center px-4 md:px-0">
                                <h1 class="text-5xl md:text-7xl font-bold mb-6 tracking-tight">${currentLang === 'zh' ? '圈圈桌遊店' : 'Circle Board Games'}</h1>
                                <p class="text-2xl md:text-3xl text-gray-200 mb-8 leading-relaxed">${currentLang === 'zh' ? '相聚，<br class="md:hidden">從一場好遊戲開始。' : 'Gather around,<br class="md:hidden">start with a good game.'}</p>
                                <button onclick="navigateTo('games')" class="bg-yellow-400 text-gray-900 px-10 py-4 rounded-full font-bold text-xl hover:bg-yellow-300 transition shadow-lg transform hover:scale-105 duration-200">
                                    ${currentLang === 'zh' ? '查看桌遊目錄' : 'View Game Catalog'}
                                </button>
                            </div>
                            <div class="w-full md:w-1/2 z-0 px-4 md:px-0 mt-8 md:mt-0">
                                <div class="carousel-wrap" style="height:360px; border-radius:12px;">
                                    <div class="carousel-stage"></div>
                                    <div class="carousel-controls">
                                        <button class="prev" onclick="carouselPrev()"><i data-lucide="chevron-left" class="w-6 h-6"></i></button>
                                        <button class="next" onclick="carouselNext()"><i data-lucide="chevron-right" class="w-6 h-6"></i></button>
                                        <div class="carousel-dots" id="carouselDots"></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="max-w-7xl mx-auto px-4 grid md:grid-cols-3 gap-8">
                        <div class="group bg-white p-8 rounded-xl shadow-lg transition-all duration-300 hover:-translate-y-3 hover:shadow-2xl hover:shadow-indigo-500/40 border-b-0 hover:border-b-4 border-indigo-500 relative overflow-hidden flex flex-col items-center text-center">
                            <div class="absolute top-0 right-0 w-24 h-24 bg-indigo-100 rounded-bl-full -mr-4 -mt-4 opacity-50 transition-transform group-hover:scale-150 duration-500"></div>
                            <div class="relative inline-block p-4 bg-indigo-100 text-indigo-600 rounded-full mb-4 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white">
                                <i data-lucide="gamepad-2" class="w-10 h-10"></i>
                            </div>
                            <h3 class="text-2xl font-bold mb-2 group-hover:text-indigo-600 transition-colors">${currentLang === 'zh' ? '海量桌遊' : 'Massive Library'}</h3>
                            <p class="text-lg text-gray-600">${currentLang === 'zh' ? '超過 500 款桌遊任你挑選。' : 'Over 500 board games to choose from.'}</p>
                        </div>
                        <div class="group bg-white p-8 rounded-xl shadow-lg transition-all duration-300 hover:-translate-y-3 hover:shadow-2xl hover:shadow-green-500/40 border-b-0 hover:border-b-4 border-green-500 relative overflow-hidden flex flex-col items-center text-center">
                            <div class="absolute top-0 right-0 w-24 h-24 bg-green-100 rounded-bl-full -mr-4 -mt-4 opacity-50 transition-transform group-hover:scale-150 duration-500"></div>
                            <div class="relative inline-block p-4 bg-green-100 text-green-600 rounded-full mb-4 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110 group-hover:bg-green-600 group-hover:text-white">
                                <i data-lucide="users" class="w-10 h-10"></i>
                            </div>
                            <h3 class="text-2xl font-bold mb-2 group-hover:text-green-600 transition-colors">${currentLang === 'zh' ? '智慧揪團' : 'Smart LFG'}</h3>
                            <p class="text-lg text-gray-600">${currentLang === 'zh' ? '不怕缺咖，線上大廳直接+1。' : 'Never lack players, join the online lobby.'}</p>
                        </div>
                        <div class="group bg-white p-8 rounded-xl shadow-lg transition-all duration-300 hover:-translate-y-3 hover:shadow-2xl hover:shadow-orange-500/40 border-b-0 hover:border-b-4 border-orange-500 relative overflow-hidden flex flex-col items-center text-center">
                            <div class="absolute top-0 right-0 w-24 h-24 bg-orange-100 rounded-bl-full -mr-4 -mt-4 opacity-50 transition-transform group-hover:scale-150 duration-500"></div>
                            <div class="relative inline-block p-4 bg-orange-100 text-orange-600 rounded-full mb-4 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110 group-hover:bg-orange-600 group-hover:text-white">
                                <i data-lucide="trophy" class="w-10 h-10"></i>
                            </div>
                            <h3 class="text-2xl font-bold mb-2 group-hover:text-orange-600 transition-colors">${currentLang === 'zh' ? '戰績系統' : 'Ranking System'}</h3>
                            <p class="text-lg text-gray-600">${currentLang === 'zh' ? '累積經驗值，解鎖大師稱號。' : 'Earn XP and unlock master titles.'}</p>
                        </div>
                    </div>
                </div>
            `;
            break;

        case 'games':
            const categories = getCategories();
            const catNav = `
                <div class="flex flex-wrap gap-2 items-center">
                    <span class="mr-2 text-gray-600 font-bold text-sm">${currentLang === 'zh' ? '分類：' : 'Category: '}</span>
                    ${categories.map(c => `
                        <button onclick="setCategoryFilter('${c}')"
                            class="px-3 py-1 rounded-full text-sm transition ${categoryFilter === c ? 'bg-indigo-600 text-white shadow-md' : 'bg-gray-200 hover:bg-gray-300 text-gray-700'}">
                            ${currentLang === 'zh' ? c : (i18n[c] || c)}
                        </button>
                    `).join('')}
                </div>
            `;
            
            
            root.innerHTML = `
                <div class="max-w-7xl mx-auto px-4 py-8">
                    <h2 class="text-3xl font-bold mb-6 text-white-800 border-l-8 border-indigo-600 pl-4">${currentLang === 'zh' ? '桌遊清單' : 'Board Game List'}</h2>
                    
                    <div class="bg-white p-6 rounded-xl shadow-md mb-8">
                        <div class="mb-6">
                            <label class="block text-gray-700 text-sm font-bold mb-2">${currentLang === 'zh' ? '搜尋桌遊' : 'Search Games'}</label>
                            <div class="flex gap-2">
                                <input 
                                    type="text" 
                                    id="searchInput"
                                    value="${searchQuery}" 
                                    onkeydown="if(event.key === 'Enter') performSearch()"
                                    placeholder="${currentLang === 'zh' ? '輸入名稱後按 Enter 或點擊搜尋...' : 'Enter name and click search...'}" 
                                    class="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                                >
                                <button onclick="performSearch()" class="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 transition flex items-center">
                                    <i data-lucide="search" class="w-5 h-5 mr-1"></i> ${currentLang === 'zh' ? '搜尋' : 'Search'}
                                </button>
                            </div>
                        </div>
                        <div class="border-t border-gray-200 my-4"></div>
                        <div>${catNav}</div>
                    </div>

                    <div id="myLoans" class="bg-white/95 px-5 py-3 rounded-xl shadow mb-6">${myLoansHtml()}</div>
                    <div id="gamesGrid" class="animate-fade-in">${gamesCardsHtml()}</div>
                </div>
            `;
            break;

        case 'reservation':
            if (!currentUser) return;
            const today = new Date();
            const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
            
            const tabUI = `
                <div class="flex justify-center mb-6 border-b border-gray-600">
                    <button onclick="switchResTab('tables')" class="px-6 py-3 font-bold text-lg transition-colors ${activeTab === 'tables' ? 'text-indigo-400 border-b-4 border-indigo-400' : 'text-gray-400 hover:text-indigo-300'}">${currentLang === 'zh' ? '實時桌況預約' : 'Live Table Booking'}</button>
                    <button onclick="switchResTab('lfg')" class="px-6 py-3 font-bold text-lg transition-colors ${activeTab === 'lfg' ? 'text-green-400 border-b-4 border-green-400' : 'text-gray-400 hover:text-green-300'}">${currentLang === 'zh' ? '線上揪團大廳' : 'Online LFG Lobby'}</button>
                </div>
            `;

            if (activeTab === 'tables') {
                if (!resDate || resDate < minDate) resDate = minDate;
                const tableOpts = (serverState?.tables || [{id:'A',name:'A 桌 (大桌)',capacity:8},{id:'B',name:'B 桌 (小桌)',capacity:4},{id:'C',name:'C 桌 (中桌)',capacity:6}])
                    .map(t => `<option value="${t.id}">${t.name} - ${tr('最多', 'max')} ${t.capacity} ${tr('人', '')}</option>`).join('');
                const slotOpts = (serverState?.slots || ['14:00','15:00','16:00','17:00','18:00','19:00','20:00'])
                    .map(s => `<option value="${s}">${s}</option>`).join('');
                root.innerHTML = `
                    <div class="max-w-6xl mx-auto px-4 py-8 animate-fade-in">
                        <h2 class="text-3xl font-bold mb-2 text-white"><i data-lucide="layout-dashboard" class="w-8 h-8 inline mr-2 text-indigo-400"></i>${tr('智慧預約面板', 'Smart Reservation Panel')}</h2>
                        <p class="text-gray-300 mb-6">${tr('桌況由 Server 即時同步，其他人一訂位你的畫面就會跟著更新。', 'Table status is synced live from the server.')}</p>
                        ${tabUI}
                        
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <div class="md:col-span-2 space-y-6">
                                <div class="bg-white p-6 rounded-xl shadow-md border-t-4 border-indigo-500">
                                    <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
                                        <h3 class="font-bold text-lg text-gray-700">${tr('實時桌位狀態', 'Live Table Status')}</h3>
                                        <input type="date" id="gridDate" value="${resDate}" min="${minDate}" onchange="changeResDate(this.value)" class="px-3 py-1 border rounded-lg text-sm">
                                    </div>
                                    <div id="tableGrid" class="overflow-x-auto"></div>
                                    <p class="text-xs text-gray-400 mt-4">* ${tr('點擊「空桌」可快速帶入右側預約表單。', 'Click "Empty" to autofill the reservation form.')}</p>
                                </div>
                                <div class="bg-white p-6 rounded-xl shadow-md border-t-4 border-green-500">
                                    <h3 class="font-bold text-lg mb-3 text-gray-700">${tr('我的預約', 'My Reservations')}</h3>
                                    <div id="myResList" class="space-y-2"></div>
                                </div>
                            </div>

                            <div class="bg-gray-50 p-6 rounded-xl shadow-inner border border-gray-200 h-fit">
                                <h3 class="font-bold text-lg mb-4 text-indigo-900">${tr('鎖定座位', 'Secure a Seat')}</h3>
                                <form id="resForm" onsubmit="submitReservation(event)" class="space-y-4">
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">${tr('日期', 'Date')}</label>
                                        <input type="date" id="resDateInput" name="date" required class="w-full px-3 py-2 border rounded-lg" min="${minDate}" value="${resDate}">
                                    </div>
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">${tr('桌號', 'Table')}</label>
                                        <select id="resTable" name="table" class="w-full px-3 py-2 border rounded-lg">${tableOpts}</select>
                                    </div>
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">${tr('時段', 'Time')}</label>
                                        <select id="resTime" name="time" class="w-full px-3 py-2 border rounded-lg">${slotOpts}</select>
                                    </div>
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">${tr('預計人數', 'Party Size')}</label>
                                        <input type="number" name="party_size" class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500" value="4" required>
                                    </div>
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">${tr('備註', 'Note')}</label>
                                        <input type="text" id="resNote" name="game" placeholder="${tr('例：想玩阿瓦隆', 'e.g., want to play Avalon')}" class="w-full px-3 py-2 border rounded-lg">
                                    </div>
                                    <button type="submit" class="w-full bg-indigo-600 text-white py-3 rounded-lg font-bold hover:bg-indigo-700 shadow-lg transition">${tr('確認鎖定座位', 'Confirm Booking')}</button>
                                </form>
                            </div>
                        </div>
                    </div>
                `;
                setTimeout(refreshReservationView, 0);
            } else {
                // 自己開的團、自己加入的團排前面
                const mineFirst = p => (p.memberIds || []).includes(currentUser.id) ? 0 : 1;
                const lfgCards = lfgPosts.slice().sort((a, b) => mineFirst(a) - mineFirst(b) || (a.date + a.time).localeCompare(b.date + b.time)).map(post => {
                    const isFull = post.currentPlayers.length >= post.maxPlayers;
                    const isHost = post.hostId === currentUser.id;
                    const isJoined = (post.memberIds || []).includes(currentUser.id) || post.currentPlayers.includes(currentUser.name);
                    const chatBtn = (post.memberIds || []).includes(currentUser.id)
                        ? `<button onclick="openChatRoom(${post.id})" class="w-full bg-indigo-600 text-white py-2 rounded-lg font-bold hover:bg-indigo-700 mb-2">💬 ${tr('揪團聊天室', 'Group chat')}</button>` : '';

                    let btnHTML = '';
                    if (isHost) {
                        btnHTML = `<button onclick="disbandLFG(${post.id})" class="w-full bg-gray-200 text-gray-700 py-2 rounded-lg font-bold hover:bg-red-100 hover:text-red-700">${tr('我是主揪 (解散)', 'Host (disband)')}</button>`;
                    } else if (isJoined) {
                        btnHTML = `<button onclick="leaveLFG(${post.id})" class="w-full bg-gray-300 text-gray-700 py-2 rounded-lg font-bold hover:bg-gray-400">${tr('已加入 (點此退出)', 'Joined (click to leave)')}</button>`;
                    } else if (isFull) {
                        btnHTML = `<button disabled class="w-full bg-red-100 text-red-600 py-2 rounded-lg font-bold cursor-not-allowed">${currentLang === 'zh' ? '已滿團' : 'Full'}</button>`;
                    } else {
                        btnHTML = `<button onclick="joinLFG(${post.id})" class="w-full bg-green-500 text-white py-2 rounded-lg font-bold hover:bg-green-600 shadow transition transform hover:-translate-y-1">${currentLang === 'zh' ? '立即加入 (+1)' : 'Join (+1)'}</button>`;
                    }
                    const need = post.maxPlayers - post.currentPlayers.length;

                    return `
                        <div class="bg-white rounded-xl shadow-md border ${isJoined ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-gray-100'} p-5 flex flex-col justify-between hover:shadow-lg transition">
                            <div>
                                <div class="flex justify-between items-start mb-3">
                                    <span class="${need > 0 ? 'bg-green-100 text-green-800 border-green-200' : 'bg-red-100 text-red-700 border-red-200'} text-xs font-bold px-2 py-1 rounded-full border">${need > 0 ? `${tr('缺', 'Need')} ${need} ${tr('人', '')}` : tr('滿團', 'Full')}</span>
                                    <span class="text-sm text-gray-500 font-mono bg-gray-100 px-2 rounded">${post.date === todayStr() ? '' : post.date.slice(5) + ' '}${post.time} · ${post.table}${tr('桌', '')}</span>
                                </div>
                                <h3 class="font-bold text-xl text-gray-800 mb-1">${esc(post.game)}</h3>
                                <p class="text-sm text-gray-600 mb-1 flex items-center"><i data-lucide="user" class="w-4 h-4 mr-1"></i> ${currentLang === 'zh' ? '主揪：' : 'Host: '}${esc(post.host)}</p>
                                ${post.note ? `<p class="text-xs text-gray-400 mb-3">${esc(post.note)}</p>` : '<div class="mb-3"></div>'}

                                <div class="mb-4">
                                    <div class="flex justify-between text-xs text-gray-500 mb-1">
                                        <span>${currentLang === 'zh' ? '目前人數：' : 'Players: '}${post.currentPlayers.length} / ${post.maxPlayers}</span>
                                    </div>
                                    <div class="w-full bg-gray-200 rounded-full h-2">
                                        <div class="${need > 0 ? 'bg-green-500' : 'bg-red-400'} h-2 rounded-full transition-all duration-500" style="width: ${(post.currentPlayers.length / post.maxPlayers) * 100}%"></div>
                                    </div>
                                </div>

                                <div class="flex flex-wrap gap-1 mb-6">
                                    ${post.currentPlayers.map(p => `<span class="bg-gray-100 text-gray-600 text-xs px-2 py-1 rounded border">${esc(p)}</span>`).join('')}
                                </div>
                            </div>
                            <div>${chatBtn}${btnHTML}</div>
                        </div>
                    `;
                }).join('');

                root.innerHTML = `
                    <div class="max-w-6xl mx-auto px-4 py-8 animate-fade-in">
                        <div class="flex justify-between items-center mb-2 gap-2">
                            <h2 class="text-3xl font-bold text-white"><i data-lucide="users-2" class="w-8 h-8 inline mr-2 text-green-400"></i>${currentLang === 'zh' ? '線上揪團大廳 (LFG)' : 'Online LFG Lobby'}</h2>
                            <button onclick="openCreateLFG()" class="bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-indigo-500 transition flex items-center shrink-0">
                                <i data-lucide="plus" class="w-5 h-5 mr-1"></i> ${currentLang === 'zh' ? '發起揪團' : 'Start LFG'}
                            </button>
                        </div>
                        <p class="text-gray-300 mb-6">${tr('找不到咖？自己開團或加入別人的局；加入後就能在「揪團聊天室」跟同團成員即時對話，滿團時 Server 會通知所有成員。', 'Start or join a group; members get a private chat room and a notification when the group is full.')}</p>
                        ${tabUI}
                        
                        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                            ${lfgCards || `<p class="text-gray-300">${tr('尚未連上 Server，無法取得揪團資料', 'Not connected to server')}</p>`}
                        </div>
                    </div>
                `;
            }
            break;

// --- 3. 畫面渲染核心 (後台與會員頁面) ---
        case 'profile':
            if (!currentUser) return;
            const xpPercentage = ((currentUser.xp || 0) % 1000) / 1000 * 100;
            const userPrefs = currentUser.preferences || [];
            const recommendedGames = games.filter(g => userPrefs.includes(g.category)).slice(0, 3);
            
            const recHtml = recommendedGames.map(g => {
                const displayCat = currentLang === 'zh' ? g.category : (i18n[g.category] || g.category);
                return `
                <div onclick="openGameModal(${g.id})" class="flex items-center gap-4 p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-indigo-50 border border-transparent hover:border-indigo-200 transition">
                    <img src="${g.image}" class="w-16 h-16 rounded object-cover">
                    <div>
                        <h4 class="font-bold text-gray-800">${g.name}</h4>
                        <span class="text-xs text-indigo-600 bg-indigo-100 px-2 py-1 rounded">${displayCat}</span>
                    </div>
                </div>
            `}).join('');

            const translatedPrefs = userPrefs.map(p => currentLang === 'zh' ? p : (i18n[p] || p));
            let displayTitle = currentUser.title || '';
            displayTitle = currentLang === 'zh' ? displayTitle : (i18n[displayTitle] || displayTitle);

            root.innerHTML = `
                <div class="max-w-4xl mx-auto px-4 py-8 animate-fade-in">
                    <div class="bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
                        <div class="bg-gradient-to-r from-indigo-600 to-purple-600 p-8 text-white flex items-center gap-6">
                            <div class="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center text-4xl font-bold border-4 border-white shadow-lg backdrop-blur-sm">
                                ${esc(currentUser.name[0])}
                            </div>
                            <div class="flex-1">
                                <h2 class="text-3xl font-bold mb-1">${esc(currentUser.name)} <span class="text-lg font-normal text-indigo-200 bg-black/20 px-3 py-1 rounded-full ml-2">${displayTitle || (currentLang === 'zh' ? '會員' : 'Member')}</span></h2>
                                <p class="text-indigo-100 mb-4">@${currentUser.username} • ${currentLang === 'zh' ? '擅長：' : 'Prefers: '}${translatedPrefs.join(', ') || (currentLang === 'zh' ? '無' : 'None')}</p>
                                
                                <div class="flex items-center gap-3">
                                    <span class="font-bold font-mono text-xl">LV.${currentUser.level || 1}</span>
                                    <div class="flex-1 bg-black/30 h-3 rounded-full overflow-hidden border border-white/20">
                                        <div class="bg-yellow-400 h-full relative" style="width: ${xpPercentage}%">
                                            <div class="absolute inset-0 bg-white/30 w-full h-full animate-pulse"></div>
                                        </div>
                                    </div>
                                    <span class="text-xs font-mono">${currentUser.xp || 0} XP</span>
                                </div>
                            </div>
                        </div>
                        
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-8 p-8">
                            <div>
                                <h3 class="text-xl font-bold text-gray-800 mb-4 border-b pb-2 flex items-center"><i data-lucide="sparkles" class="w-5 h-5 mr-2 text-yellow-500"></i>${currentLang === 'zh' ? '智慧推薦 (基於您的喜好)' : 'Smart Recommendations'}</h3>
                                <div class="space-y-3">
                                    ${recHtml || `<p class="text-gray-500">${currentLang === 'zh' ? '多玩幾款遊戲，系統就會給您專屬推薦喔！' : 'Play more games to get personalized recommendations!'}</p>`}
                                </div>
                            </div>
                            <div>
                                <h3 class="text-xl font-bold text-gray-800 mb-4 border-b pb-2 flex items-center"><i data-lucide="history" class="w-5 h-5 mr-2 text-indigo-500"></i>${currentLang === 'zh' ? '近期戰績與成就' : 'Recent Matches & Achievements'}</h3>
                                <ul class="space-y-4">
                                    <li class="flex justify-between items-center bg-gray-50 p-3 rounded-lg border-l-4 border-green-500">
                                        <div><div class="font-bold text-gray-800">${currentLang === 'zh' ? '阿瓦隆 - 勝利' : 'Avalon - Victory'}</div><div class="text-xs text-gray-500">${currentLang === 'zh' ? '昨天 16:00' : 'Yesterday 16:00'}</div></div>
                                        <span class="text-green-600 font-bold">+150 XP</span>
                                    </li>
                                    <li class="flex justify-between items-center bg-gray-50 p-3 rounded-lg border-l-4 border-gray-400">
                                        <div><div class="font-bold text-gray-800">${currentLang === 'zh' ? '卡坦島 - 亞軍' : 'Catan - 2nd Place'}</div><div class="text-xs text-gray-500">${currentLang === 'zh' ? '上週六 14:00' : 'Last Saturday 14:00'}</div></div>
                                        <span class="text-gray-600 font-bold">+50 XP</span>
                                    </li>
                                    <li class="flex justify-between items-center bg-gray-50 p-3 rounded-lg border-l-4 border-yellow-500">
                                        <div><div class="font-bold text-gray-800">${currentLang === 'zh' ? '解鎖成就：【交際花】' : 'Achievement: [Social Butterfly]'}</div><div class="text-xs text-gray-500">${currentLang === 'zh' ? '累積參與 5 次派對遊戲' : 'Played 5 party games'}</div></div>
                                        <i data-lucide="award" class="w-6 h-6 text-yellow-500"></i>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            break;

        case 'admin-inventory':
            
            root.innerHTML = `
                <div class="max-w-6xl mx-auto px-4 py-8 animate-fade-in">
                    <div class="flex justify-between items-end mb-6">
                        <div>
                            <h2 class="text-2xl font-bold text-white flex items-center"><i data-lucide="package-search" class="w-6 h-6 mr-2"></i>${currentLang === 'zh' ? '後台：智慧庫存維護' : 'Admin: Inventory Maintenance'}</h2>
                            <p class="text-gray-300 text-sm mt-1">${currentLang === 'zh' ? '每一盒的狀態存在 Server：標成缺件或嚴重損耗就暫停借出，所有人立即看到。' : 'Stored on the server: boxes with missing parts or damage stop being lent, everyone sees it at once.'}</p>
                        </div>
                        <button onclick="simulateScanQR()" class="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold shadow-lg hover:bg-blue-700 transition flex items-center transform hover:scale-105">
                            <i data-lucide="qr-code" class="w-5 h-5 mr-2"></i> ${currentLang === 'zh' ? '模擬掃描 QR 歸還' : 'Simulate QR Scan Return'}
                        </button>
                    </div>
                    
                    <div class="bg-white shadow overflow-hidden rounded-lg border border-gray-200">
                        <table class="min-w-full divide-y divide-gray-200">
                            <thead class="bg-gray-100">
                                <tr>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '資產編號' : 'Asset ID'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '遊戲名稱' : 'Game Name'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '健康值' : 'Health Status'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '狀態' : 'Condition'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '備註 / 缺件紀錄' : 'Notes / Missing Parts'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '借用' : 'Loan'}</th>
                                    <th class="px-6 py-3 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '操作' : 'Action'}</th>
                                </tr>
                            </thead>
                            <tbody id="invBody" class="bg-white divide-y divide-gray-200">
                                ${inventoryRowsHtml()}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div id="invModalOverlay" class="fixed inset-0 bg-black/60 z-50 hidden flex items-center justify-center backdrop-blur-sm">
                    <div class="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 m-4 animate-fade-in">
                        <div class="flex justify-between items-center mb-4 border-b pb-2">
                            <h3 class="text-xl font-bold text-gray-800" id="invModalTitle">${currentLang === 'zh' ? '編輯庫存狀態' : 'Edit Inventory'}</h3>
                            <button onclick="closeEditInventory()" class="text-gray-400 hover:text-gray-600"><i data-lucide="x" class="w-6 h-6"></i></button>
                        </div>
                        <form id="invEditForm" onsubmit="saveInventoryEdit(event)" class="space-y-4">
                            <input type="hidden" id="editInvId">
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '健康值 (0-100%)' : 'Health (0-100%)'}</label>
                                <input type="number" id="editInvHealth" class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500" min="0" max="100" required>
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '狀態評估' : 'Condition Assessment'}</label>
                                <select id="editInvStatus" class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500" required>
                                    <option value="良好">${currentLang === 'zh' ? '良好 (80%以上)' : 'Good (>80%)'}</option>
                                    <option value="輕微磨損">${currentLang === 'zh' ? '輕微磨損 (50%-80%)' : 'Slight Wear (50-80%)'}</option>
                                    <option value="缺件警告">${currentLang === 'zh' ? '缺件警告 (需留意)' : 'Missing Parts (Warning)'}</option>
                                    <option value="嚴重損耗">${currentLang === 'zh' ? '嚴重損耗 (50%以下)' : 'Severe Damage (<50%)'}</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '備註 / 缺件紀錄' : 'Notes / Missing Parts'}</label>
                                <input type="text" id="editInvMissing" class="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500" placeholder="${currentLang === 'zh' ? '例如：少一個紅色木頭村莊' : 'e.g., Missing 1 red wooden village'}">
                            </div>
                            <div class="flex justify-end gap-3 mt-6 pt-4 border-t">
                                <button type="button" onclick="closeEditInventory()" class="px-4 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg font-bold">${currentLang === 'zh' ? '取消' : 'Cancel'}</button>
                                <button type="submit" class="px-4 py-2 bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg font-bold shadow-md">${currentLang === 'zh' ? '儲存變更' : 'Save Changes'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            `;
            break;

        case 'login':
            root.innerHTML = `
                <div class="min-h-[80vh] flex items-center justify-center px-4">
                    <div class="bg-white p-8 rounded-xl shadow-xl w-full max-w-md">
                        <h2 class="text-2xl font-bold text-center text-gray-800 mb-2">${currentLang === 'zh' ? '會員登入' : 'Member Login'}</h2>
                        <p class="text-center text-gray-500 text-sm mb-6">${currentLang === 'zh' ? '歡迎回到圈圈桌遊店' : 'Welcome back to Circle Board Games'}</p>
                        <form onsubmit="login(event)" class="space-y-6">
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '帳號' : 'Username'}</label>
                                <input type="text" name="username" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" required>
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '密碼' : 'Password'}</label>
                                <input type="password" name="password" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" required>
                            </div>
                            <button type="submit" class="w-full bg-indigo-600 text-white py-3 rounded-lg font-bold hover:bg-indigo-700 transition">${currentLang === 'zh' ? '登入' : 'Login'}</button>
                        </form>
                        <div class="mt-6 text-center border-t pt-6">
                            <p class="text-gray-600 text-sm mb-3">${currentLang === 'zh' ? '還沒有帳號？' : 'No account yet?'}</p>
                            <button onclick="navigateTo('register')" class="w-full bg-green-600 text-white py-2 rounded-lg font-bold hover:bg-green-700 transition">${currentLang === 'zh' ? '註冊會員' : 'Register'}</button>
                        </div>
                    </div>
                </div>
            `;
            break;

        case 'register':
            currentCaptcha = Math.floor(1000 + Math.random() * 9000).toString();
            root.innerHTML = `
                <div class="min-h-[80vh] flex items-center justify-center px-4">
                    <div class="bg-white p-8 rounded-xl shadow-xl w-full max-w-md">
                        <h2 class="text-2xl font-bold text-center text-gray-800 mb-2">${currentLang === 'zh' ? '會員註冊' : 'Member Registration'}</h2>
                        <p class="text-center text-gray-500 text-sm mb-6">${currentLang === 'zh' ? '加入圈圈桌遊店會員' : 'Join Circle Board Games'}</p>
                        <form onsubmit="register(event)" class="space-y-4">
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '真名' : 'Full Name'}</label>
                                <input type="text" name="name" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none" required>
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '帳號' : 'Username'}</label>
                                <input type="text" name="username" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none" placeholder="${currentLang === 'zh' ? '至少 3 個字符' : 'At least 3 chars'}" required minlength="3">
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '密碼' : 'Password'}</label>
                                <input type="password" name="password" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none" placeholder="${currentLang === 'zh' ? '至少 3 個字符' : 'At least 3 chars'}" required minlength="3">
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '確認密碼' : 'Confirm Password'}</label>
                                <input type="password" name="confirmPassword" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none" required>
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">${currentLang === 'zh' ? '驗證碼' : 'Captcha'}</label>
                                <div class="flex gap-2 items-stretch h-11">
                                    <input type="text" name="captcha" class="flex-1 min-w-0 px-4 border rounded-lg focus:ring-2 focus:ring-green-500 outline-none" placeholder="${currentLang === 'zh' ? '輸入數字' : 'Enter digits'}" required maxlength="4">
                                    <div id="captchaDisplay" class="w-20 bg-gray-200 text-gray-700 rounded-lg font-mono text-xl font-bold tracking-widest flex items-center justify-center select-none border border-gray-300 transition-colors duration-200">
                                        ${currentCaptcha}
                                    </div>
                                    <button type="button" onclick="refreshCaptcha()" class="px-3 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 hover:text-indigo-600 transition border border-gray-300" title="更換驗證碼">
                                        <i data-lucide="refresh-cw" class="w-5 h-5"></i>
                                    </button>
                                </div>
                            </div>
                            <button type="submit" class="w-full bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 transition mt-6">${currentLang === 'zh' ? '完成註冊' : 'Complete Registration'}</button>
                        </form>
                        <div class="mt-6 text-center border-t pt-6">
                            <p class="text-gray-600 text-sm">${currentLang === 'zh' ? '已有帳號？' : 'Already have an account?'}</p>
                            <button onclick="navigateTo('login')" class="text-indigo-600 hover:text-indigo-700 font-bold mt-2">${currentLang === 'zh' ? '返回登入' : 'Back to Login'}</button>
                        </div>
                    </div>
                </div>
            `;
            break;

        case 'admin-games':
            
            const allCategories = ['全部', ...new Set(games.map(g => g.category))];
            const categoryOptions = allCategories.filter(c => c !== '全部').map(cat => `<option value="${cat}">${currentLang === 'zh' ? cat : (i18n[cat] || cat)}</option>`).join('');
            
            root.innerHTML = `
                <div class="max-w-6xl mx-auto px-4 py-8">
                    <h2 class="text-2xl font-bold text-white mb-6">${currentLang === 'zh' ? '後台：桌遊管理' : 'Admin: Manage Games'}</h2>
                    <div class="bg-gray-100 p-6 rounded-lg mb-8 border space-y-4">
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div><label class="text-xs text-gray-500">${currentLang === 'zh' ? '名稱' : 'Name'}</label><input id="newGameName" class="p-2 border rounded w-full focus:ring-2 focus:ring-indigo-500 outline-none"></div>
                            <div><label class="text-xs text-gray-500">${currentLang === 'zh' ? '類別' : 'Category'}</label><select id="newGameCat" class="p-2 border rounded w-full focus:ring-2 focus:ring-indigo-500 outline-none" required><option value="">${currentLang === 'zh' ? '請選擇' : 'Select'}</option>${categoryOptions}</select></div>
                            <div class="md:col-span-2"><label class="text-xs text-gray-500">${currentLang === 'zh' ? '遊戲介紹' : 'Description'}</label><textarea id="newGameDesc" class="p-2 border rounded w-full h-20 focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="${currentLang === 'zh' ? '請輸入簡單的遊戲介紹...' : 'Enter game description...'}"></textarea></div>
                            <div><label class="text-xs text-gray-500">${currentLang === 'zh' ? '建議人數' : 'Players'}</label><input id="newGamePlayers" class="p-2 border rounded w-full focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="2-4人"></div>
                            <div><label class="text-xs text-gray-500">${currentLang === 'zh' ? '盒數' : 'Boxes'}</label><input id="newGameCopies" type="number" min="1" max="5" value="1" class="p-2 border rounded w-full focus:ring-2 focus:ring-indigo-500 outline-none"></div>
                            <div><label class="text-xs text-gray-500">${currentLang === 'zh' ? '遊戲圖片 * (600 KB 以內)' : 'Game Image * (max 600 KB)'}</label><input id="newGameImage" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="p-2 border rounded w-full" required></div>
                        </div>
                        <div id="imagePreview" class="w-32 h-40 bg-gray-200 rounded border-2 border-dashed flex items-center justify-center text-gray-400 text-sm">
                            ${currentLang === 'zh' ? '預覽區域' : 'Preview Area'}
                        </div>
                        <button onclick="addGame()" class="bg-green-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-green-700 shadow-md">${currentLang === 'zh' ? '新增桌遊' : 'Add Game'}</button>
                    </div>
                    <div class="bg-white shadow overflow-hidden rounded-lg">
                        <table class="min-w-full divide-y divide-gray-200">
                            <thead class="bg-gray-50">
                                <tr>
                                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500">${currentLang === 'zh' ? '名稱' : 'Name'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500">${currentLang === 'zh' ? '類別' : 'Category'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500">${currentLang === 'zh' ? '庫存' : 'Stock'}</th>
                                    <th class="px-6 py-3 text-right">${currentLang === 'zh' ? '操作' : 'Action'}</th>
                                </tr>
                            </thead>
                            <tbody id="adminGamesBody" class="bg-white divide-y divide-gray-200">
                                ${adminGamesRowsHtml()}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            
            setTimeout(() => {
                const imageInput = document.getElementById('newGameImage');
                if(imageInput) {
                    imageInput.addEventListener('change', function(e) {
                        const preview = document.getElementById('imagePreview');
                        if(e.target.files && e.target.files[0]) {
                            const reader = new FileReader();
                            reader.onload = function(event) {
                                preview.innerHTML = `<img src="${event.target.result}" class="w-full h-full object-cover rounded">`;
                            };
                            reader.readAsDataURL(e.target.files[0]);
                        }
                    });
                }
            }, 100);
            break;

        case 'admin-users':
            const userList = users.map(u => `
                <div class="bg-white p-4 rounded-lg shadow mb-3 flex justify-between items-center hover:shadow-md transition">
                    <div class="flex items-center">
                        <div class="h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 mr-4 font-bold">${esc(u.name[0])}</div>
                        <div>
                            <div class="font-bold text-gray-800">${esc(u.name)}</div>
                            <div class="text-sm text-gray-500">@${esc(u.username)}</div>
                        </div>
                    </div>
                    <div class="flex items-center gap-3">
                        <span class="px-3 py-1 rounded-full text-xs font-bold ${u.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-800'}">
                            ${u.role === 'admin' ? (currentLang === 'zh' ? '管理員' : 'Admin') : (currentLang === 'zh' ? '會員' : 'Member')}
                        </span>
                        ${u.role !== 'admin' ? `<button onclick="kickMember(${u.id})" class="text-red-600 hover:text-red-800 font-bold text-sm px-3 py-1 rounded hover:bg-red-50 transition">${currentLang === 'zh' ? '踢除' : 'Kick'}</button>` : ''}
                    </div>
                </div>
            `).join('');
            
            root.innerHTML = `
                <div class="max-w-4xl mx-auto px-4 py-8 animate-fade-in">
                    <h2 class="text-2xl font-bold mb-6 text-white flex items-center">
                        <i data-lucide="users" class="w-6 h-6 mr-2"></i>${currentLang === 'zh' ? '會員名單' : 'User List'}
                    </h2>
                    <div class="grid gap-2">
                        ${userList}
                    </div>
                </div>
            `;
            break;

        case 'admin-reservations':
            const resList = reservations.map(r => `
                <tr class="hover:bg-gray-50 transition">
                    <td class="px-6 py-4 whitespace-nowrap font-bold text-gray-800">${esc(r.userName)}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-gray-600">${r.date} ${r.time} · <b>${r.table}</b>${tr('桌', '')}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-indigo-600 font-bold">${r.party_size} ${currentLang === 'zh' ? '人' : ''}</td>
                    <td class="px-6 py-4 text-gray-500">${esc(r.note) || (currentLang === 'zh' ? '無備註' : 'No Note')}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-right">
                        <button onclick="deleteReservation(${r.id})" class="text-red-600 hover:text-red-900 font-bold bg-red-50 px-3 py-1 rounded transition">${currentLang === 'zh' ? '取消預約' : 'Cancel'}</button>
                    </td>
                </tr>
            `).join('');
            
            root.innerHTML = `
                <div class="max-w-6xl mx-auto px-4 py-8 animate-fade-in">
                    <h2 class="text-2xl font-bold mb-6 text-white flex items-center">
                        <i data-lucide="calendar-check" class="w-6 h-6 mr-2"></i> ${currentLang === 'zh' ? '後台：預約管理' : 'Admin: Reservations'}
                    </h2>
                    <div class="bg-white shadow-lg overflow-hidden rounded-xl border border-gray-200">
                        <table class="min-w-full divide-y divide-gray-200">
                            <thead class="bg-gray-100">
                                <tr>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '預約會員' : 'User'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '預約時間' : 'Time'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '預計人數' : 'Party Size'}</th>
                                    <th class="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '備註 (桌號/遊戲)' : 'Note'}</th>
                                    <th class="px-6 py-3 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">${currentLang === 'zh' ? '操作' : 'Action'}</th>
                                </tr>
                            </thead>
                            <tbody class="bg-white divide-y divide-gray-200">
                                ${reservations.length ? resList : `<tr><td colspan="5" class="px-6 py-8 text-center text-gray-500 font-bold">${currentLang === 'zh' ? '目前尚無任何預約' : 'No reservations yet'}</td></tr>`}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            break;
    }
    lucide.createIcons();
    if (page === 'home') {
        setTimeout(() => {
            try { initCarousel(); } catch(e) { console.error('Carousel reinit error:', e); }
        }, 100);
    }
}

// --- 4. 資料操作、輔助邏輯與特效 ---

function performSearch() {
    const input = document.getElementById('searchInput');
    if(input) {
        searchQuery = input.value.trim();
        renderPage('games');
    }
}

async function submitReservation(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
        date: fd.get('date'), table: fd.get('table'), time: fd.get('time'),
        party_size: fd.get('party_size'), note: fd.get('game') || ''
    };
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    const r = await Net.request('reserve', payload);   // 交給 Server 檢查衝突並寫入
    btn.disabled = false;
    if (!r.ok) { showError(r); return; }
    const x = r.data.reservation;
    toast(tr(`✅ 預約成功！${x.date} ${x.time} ${x.table} 桌 ${x.party_size} 人 (#${x.id})`,
             `✅ Booked! ${x.date} ${x.time} Table ${x.table}, ${x.party_size} ppl (#${x.id})`), 'success');
}

function changeResDate(d) { resDate = d; const f = document.getElementById('resDateInput'); if (f) f.value = d; refreshReservationView(); }

// 只更新桌況表與我的預約 (不重畫表單，避免使用者正在輸入的內容被洗掉)
function refreshReservationView() {
    if (currentPage !== 'reservation') return;
    if (activeTab !== 'tables') { renderPage('reservation'); return; }
    const grid = document.getElementById('tableGrid');
    const mine = document.getElementById('myResList');
    if (!grid) return;
    if (!serverState) {
        grid.innerHTML = `<div class="p-6 text-center text-red-500 font-bold">${tr('尚未連上 Server，無法取得桌況', 'Not connected to server')}</div>`;
        if (mine) mine.innerHTML = '';
        return;
    }
    const d = resDate;
    const st = serverState;
    const head = st.slots.map(s => `<th class="p-2 border">${s}</th>`).join('');
    const rows = st.tables.map(t => {
        const cells = st.slots.map(s => {
            const b = st.bookings.find(x => x.date === d && x.table === t.id && x.time === s);
            const l = st.lfg.find(x => x.date === d && x.table === t.id && x.time === s);
            if (l) return `<td class="p-2 border bg-yellow-100 text-yellow-700 text-xs font-bold cursor-pointer" onclick="switchResTab('lfg')">${tr('揪團中', 'LFG')}</td>`;
            if (b) {
                const me = currentUser && b.userId === currentUser.id;
                return `<td class="p-2 border ${me ? 'bg-indigo-100 text-indigo-700' : 'bg-red-100 text-red-600'} text-xs font-bold">${me ? tr('我的預約', 'Mine') : tr('已預約', 'Booked')}</td>`;
            }
            return `<td class="p-2 border bg-green-50 text-green-600 text-xs cursor-pointer hover:bg-green-100" onclick="autoFillRes('${t.id}', '${s}')">${tr('空桌', 'Empty')}</td>`;
        }).join('');
        return `<tr><td class="p-2 border font-bold bg-gray-50 text-sm whitespace-nowrap">${t.name}</td>${cells}</tr>`;
    }).join('');
    grid.innerHTML = `<table class="w-full text-center border-collapse"><thead><tr class="bg-gray-50 text-gray-500 text-xs"><th class="p-2 border">${tr('桌號 \\ 時間', 'Table \\ Time')}</th>${head}</tr></thead><tbody>${rows}</tbody></table>
        <p class="text-xs text-gray-400 mt-2">${tr('Server 時間', 'Server time')}：${st.serverTime}</p>`;

    if (mine && currentUser) {
        const list = st.bookings.filter(b => b.userId === currentUser.id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
        mine.innerHTML = list.length ? list.map(b => `
            <div class="flex flex-wrap justify-between items-center gap-2 bg-gray-50 border rounded-lg px-4 py-2">
                <div class="text-sm"><span class="font-mono text-gray-400">#${b.id}</span> <b>${b.date} ${b.time}</b> · ${b.table} ${tr('桌', '')} · ${b.party_size} ${tr('人', 'ppl')} <span class="text-gray-400">${esc(b.note)}</span></div>
                <div class="flex gap-1">
                    ${b.lfgId
                        ? `<button onclick="switchResTab('lfg')" class="text-yellow-700 bg-yellow-50 hover:bg-yellow-100 text-sm font-bold px-3 py-1 rounded">${tr('揪團中', 'LFG')}</button>`
                        : `<button onclick="openCreateLFG(${b.id})" class="text-green-700 hover:bg-green-50 text-sm font-bold px-3 py-1 rounded">👥 ${tr('開團', 'Start group')}</button>`}
                    <button onclick="cancelMyReservation(${b.id})" class="text-red-600 hover:bg-red-50 text-sm font-bold px-3 py-1 rounded">${tr('取消', 'Cancel')}</button>
                </div>
            </div>`).join('') : `<p class="text-sm text-gray-400">${tr('目前沒有預約', 'No reservations')}</p>`;
    }
}

async function cancelMyReservation(id) {
    if (!confirm(tr(`確定取消預約 #${id}？`, `Cancel reservation #${id}?`))) return;
    const r = await Net.request('cancel_reservation', { id });
    if (!r.ok) showError(r);
}

// 店員新增桌遊：圖片轉成 base64 送給 Server，Server 存檔後推播給所有 Client
function addGame() {
    const name = document.getElementById('newGameName').value.trim();
    const category = document.getElementById('newGameCat').value;
    const description = document.getElementById('newGameDesc').value.trim();
    const players = document.getElementById('newGamePlayers').value.trim();
    const copies = Number(document.getElementById('newGameCopies').value || 1);
    const imageInput = document.getElementById('newGameImage');

    if (!name) return alert(tr("請輸入名稱", "Please enter a name"));
    if (!category) return alert(tr("請選擇類別", "Please choose a category"));
    if (!imageInput.files || !imageInput.files[0]) return alert(tr("請上傳遊戲圖片", "Please upload a game image"));
    const file = imageInput.files[0];
    if (file.size > 600 * 1024) return alert(tr("圖片請在 600 KB 以內", "Image must be under 600 KB"));

    const reader = new FileReader();
    reader.onload = async e => {
        const r = await Net.request('admin_game_add', { name, category, description, players, copies, imageData: e.target.result });
        if (!r.ok) return showError(r);
        toast(tr(`✅ 已新增《${name}》，所有人的桌遊清單都更新了`, `✅ Added ${name}`), 'success');
        ['newGameName', 'newGameCat', 'newGameDesc', 'newGamePlayers', 'newGameImage'].forEach(id => { document.getElementById(id).value = ''; });
        document.getElementById('newGameCopies').value = 1;
        document.getElementById('imagePreview').innerHTML = tr('預覽區域', 'Preview Area');
    };
    reader.onerror = () => alert(tr("讀取圖片失敗，請重試", "Failed to read image, please try again"));
    reader.readAsDataURL(file);
}

async function deleteGame(id) {
    if (!confirm(tr(`確定下架《${gameName(id)}》？`, "Remove this game?"))) return;
    const r = await Net.request('admin_game_delete', { gameId: id });
    if (!r.ok) showError(r);   // 成功後 Server 推播，清單自動更新
}

// 後台資料：只有管理員能向 Server 取得 (Server 會檢查身分)
async function fetchAdminData(page) {
    const action = page === 'admin-users' ? 'admin_list_users' : 'admin_list_reservations';
    const r = await Net.request(action);
    if (currentPage !== page) return;
    if (!r.ok) { if (r.code !== 'DISCONNECTED') showError(r); return; }
    if (page === 'admin-users') users = r.data.users;
    else reservations = r.data.reservations.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    renderPage(page, true);
}

async function deleteReservation(id) {
    if (!confirm(tr("確定取消？", "Are you sure you want to cancel?"))) return;
    const r = await Net.request('cancel_reservation', { id });
    if (!r.ok) showError(r);   // 成功後 Server 會推播，畫面自動更新
}

async function kickMember(id) {
    const member = users.find(u => u.id === id);
    if (!member) return;
    if (!confirm(tr(`確定要踢除會員 ${member.name} 嗎？`, `Are you sure you want to kick member ${member.name}?`))) return;
    const r = await Net.request('admin_kick_user', { id });
    if (!r.ok) { showError(r); return; }
    fetchAdminData('admin-users');
}

function getCategories() { return ['全部', ...new Set(games.map(g => g.category))]; }

// 桌遊卡片：底部是借用狀態與按鈕 (borrow.js)，Server 推播時只重畫這一塊
function gamesCardsHtml() {
    const filteredGames = games.filter(g => {
        const matchCat = categoryFilter === '全部' || g.category === categoryFilter;
        const matchSearch = g.name.toLowerCase().includes(searchQuery.toLowerCase());
        return matchCat && matchSearch;
    });
    if (!filteredGames.length) {
        return `<div class="text-center text-gray-500 py-20 bg-white rounded-xl shadow-inner">
                    <i data-lucide="ghost" class="w-12 h-12 mx-auto mb-2 opacity-50"></i>
                    <p>${currentLang === 'zh' ? '找不到符合條件的桌遊' : 'No matching games found'}</p>
                </div>`;
    }
    const cards = filteredGames.map(game => {
        const displayCat = currentLang === 'zh' ? game.category : (i18n[game.category] || game.category);
        const displayPlayers = currentLang === 'zh' ? game.players : game.players.replace('人', ' Players');
        return `
            <div onclick="openGameModal(${game.id})" class="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition flex flex-col cursor-pointer transform hover:-translate-y-1">
                <div class="h-48 bg-gray-200 relative">
                    <img src="${game.image}" alt="${esc(game.name)}" class="w-full h-full object-cover" onerror="this.src='https://via.placeholder.com/400x300?text=Game'">
                    <span class="absolute top-2 right-2 bg-black/70 text-white text-xs px-2 py-1 rounded">${esc(displayCat)}</span>
                </div>
                <div class="p-4 flex-1 flex flex-col justify-between">
                    <div>
                        <h3 class="font-bold text-lg mb-1">${esc(game.name)}</h3>
                        <p class="text-gray-500 text-sm mb-2 flex items-center"><i data-lucide="users" class="w-3 h-3 mr-1"></i> ${esc(displayPlayers)}</p>
                    </div>
                    ${borrowWidget(game) || `<div class="flex justify-end items-center mt-4 pt-4 border-t"><span class="text-xs text-gray-400">${currentLang === 'zh' ? '點擊查看詳情' : 'Click for details'}</span></div>`}
                </div>
            </div>`;
    }).join('');
    return `<div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">${cards}</div>`;
}
function setCategoryFilter(cat) { categoryFilter = cat; renderPage('games'); }

// 庫存編輯邏輯
function openEditInventory(id) {
    const item = boxes.find(i => i.id === id);
    if (!item) return;
    
    document.getElementById('editInvId').value = item.id;
    document.getElementById('editInvHealth').value = item.health;
    
    const statusSelect = document.getElementById('editInvStatus');
    Array.from(statusSelect.options).forEach(opt => {
        if (opt.value === item.status || opt.value.includes(item.status)) opt.selected = true;
    });
    
    document.getElementById('editInvMissing').value = item.missingParts === '無' ? '' : item.missingParts;
    document.getElementById('invModalTitle').innerText = tr(`更新 ${gameName(item.gameId)} (#${item.boxNo})`, `Update ${gameName(item.gameId)} (#${item.boxNo})`);
    
    document.getElementById('invModalOverlay').classList.remove('hidden');
    lucide.createIcons();
}

function closeEditInventory() {
    document.getElementById('invModalOverlay').classList.add('hidden');
}

async function saveInventoryEdit(e) {
    e.preventDefault();
    const boxId = document.getElementById('editInvId').value;
    const health = parseInt(document.getElementById('editInvHealth').value, 10);
    const status = document.getElementById('editInvStatus').value;
    const missingParts = document.getElementById('editInvMissing').value.trim();
    const r = await Net.request('admin_box_update', { boxId, health, status, missingParts });
    if (!r.ok) return showError(r);
    toast(tr('📦 已更新，所有人的借用狀態同步改變', '📦 Updated for everyone'), 'success');
    closeEditInventory();
}

function switchResTab(tabName) {
    activeTab = tabName;
    renderPage('reservation');
}

function autoFillRes(table, time) {
    const t = document.getElementById('resTable');
    const tm = document.getElementById('resTime');
    const d = document.getElementById('resDateInput');
    if (d) d.value = resDate;
    if (t) t.value = table;
    if (tm) tm.value = time;
    [t, tm].forEach(el => { if (!el) return; el.classList.add('ring-2', 'ring-green-400', 'bg-green-50'); setTimeout(() => el.classList.remove('ring-2', 'ring-green-400', 'bg-green-50'), 600); });
}

async function joinLFG(postId) {
    if (!currentUser) return alert(tr("請先登入！", "Please login first!"));
    const post = lfgPosts.find(p => p.id === postId);
    if (!post) return;
    if (!confirm(tr(`確定要加入【${post.host}】開的《${post.game}》嗎？`, `Join ${post.host}'s game of ${post.game}?`))) return;
    // 名額由 Server 判斷：就算畫面上還有空位，別人可能剛搶走最後一個
    const r = await Net.request('lfg_join', { id: postId });
    if (!r.ok) { showError(r); return; }
    toast(tr("✅ 加入成功！已幫你打開揪團聊天室", "✅ Joined! Group chat opened"), 'success');
    openChatRoom(postId);
}

async function leaveLFG(postId) {
    const r = await Net.request('lfg_leave', { id: postId });
    if (!r.ok) showError(r);
}

function simulateScanQR() {
    const check = confirm(currentLang === 'zh' ? "📷 已開啟相機。請對準桌遊盒上的 QR Code..." : "📷 Camera opened. Please point at the QR Code on the box...");
    if (check) {
        setTimeout(() => {
            alert(currentLang === 'zh' ? "掃描成功！\n資產編號：INV-004\n系統偵測：重量異常減輕，請清點「璀璨寶石」盲籌數量。" : "Scan successful!\nAsset ID: INV-004\nWarning: Abnormal weight reduction detected. Please check the chips.");
        }, 800);
    }
}

// ------------------ 3D 輪播 (聊天室已移到 live.js) ------------------
let carouselIndex = 0;
let carouselTimer = null;
let carouselItemsData = []; 

function initCarousel() {
    const stage = document.querySelector('.carousel-stage');
    if (!stage) return;
    carouselItemsData = [...games].reverse(); 
    if (carouselItemsData.length === 0) { stage.innerHTML = '<div style="color:#fff;">暫無圖片</div>'; return; }

    stage.innerHTML = carouselItemsData.map((g, i) => `
        <div class="carousel-item" onclick="clickSlide(${i})" style="background-image: url('${g.image.replace(/'/g, "\\'")}')">
            <div class="carousel-neon">${g.name}</div>
        </div>
    `).join('');

    carouselIndex = Math.floor(carouselItemsData.length / 2); 
    update3DCarousel();
    startCarousel();
    
    const wrap = document.querySelector('.carousel-wrap');
    wrap.addEventListener('mouseenter', stopCarousel);
    wrap.addEventListener('mouseleave', startCarousel);
}

function update3DCarousel() {
    const items = document.querySelectorAll('.carousel-item');
    const total = carouselItemsData.length || document.querySelectorAll('.carousel-item').length;
    const halfTotal = Math.floor(total / 2);

    items.forEach((item, i) => {
        let diff = i - carouselIndex;
        while (diff > halfTotal) diff -= total;
        while (diff < -halfTotal) diff += total;
        
        const offset = diff;

        if (offset === 0) {
            item.style.transform = `translateX(0) scale(1) translateZ(200px) rotateY(0deg)`;
            item.style.zIndex = 100;
            item.style.opacity = 1;
            item.style.filter = 'brightness(1.2)';
            item.classList.add('active');
        } else {
            const limitOffset = Math.abs(offset); 
            const direction = offset > 0 ? 1 : -1;
            const isFar = limitOffset > 3; 
            const tx = offset * 55; 
            const tz = limitOffset * -100; 
            const ry = direction * -25; 

            item.style.transform = `translateX(${tx}%) translateZ(${tz}px) rotateY(${ry}deg) scale(${1 - limitOffset * 0.15})`;
            item.style.zIndex = 100 - limitOffset; 
            item.style.opacity = isFar ? 0 : (0.6 - limitOffset * 0.1); 
            item.style.filter = 'brightness(0.5)';
            item.classList.remove('active');
        }
    });
    
    const dots = document.querySelectorAll('.carousel-dots button');
    if(dots.length) {
        dots.forEach(d => d.classList.remove('active'));
        if(dots[carouselIndex]) dots[carouselIndex].classList.add('active');
    }
}

function clickSlide(index) { if (index !== carouselIndex) { stopCarousel(); carouselIndex = index; update3DCarousel(); } }
function nextSlide() { carouselIndex = (carouselIndex + 1) % carouselItemsData.length; update3DCarousel(); }
function prevSlide() { carouselIndex = (carouselIndex - 1 + carouselItemsData.length) % carouselItemsData.length; update3DCarousel(); }
function carouselNext() { stopCarousel(); nextSlide(); }
function carouselPrev() { stopCarousel(); prevSlide(); }
function startCarousel() { stopCarousel(); carouselTimer = setInterval(nextSlide, 3000); }
function stopCarousel() { if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; } }

function openGameModal(id) {
    const game = games.find(g => g.id === id);
    if(!game) return;
    
    const modal = document.getElementById('gameModalOverlay');
    const body = document.getElementById('gameModalBody');
    
    // 🌟 彈出視窗也套用分類與人數翻譯
    const displayCat = currentLang === 'zh' ? game.category : (i18n[game.category] || game.category);
    const displayPlayers = currentLang === 'zh' ? game.players : game.players.replace('人', ' Players');
    
    body.innerHTML = `
        <div class="relative">
            <img src="${game.image}" class="w-full h-64 object-cover rounded-t-lg" onerror="this.src='https://via.placeholder.com/600x400?text=Game'">
            <div class="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-white">
                <h3 class="text-3xl font-bold">${game.name}</h3>
                <span class="text-sm bg-indigo-600 px-2 py-1 rounded ml-2">${displayCat}</span>
            </div>
        </div>
        <div class="p-6">
            <div class="flex items-center text-gray-500 mb-4">
                <i data-lucide="users" class="w-5 h-5 mr-2"></i>
                <span class="font-medium">${currentLang === 'zh' ? '建議人數：' : 'Players: '}${displayPlayers}</span>
            </div>
            <div class="prose max-w-none text-gray-700 leading-relaxed">
                <h4 class="font-bold text-lg mb-2 text-indigo-900">${currentLang === 'zh' ? '遊戲介紹' : 'Description'}</h4>
                <p>${esc(game.description || (currentLang === 'zh' ? "暫無詳細介紹。" : "No description available."))}</p>
            </div>
            <div id="gameModalBorrow">${gameModalBorrowHtml(id)}</div>
        </div>
    `;
    openGameId = id;
    modal.classList.add('open');
    lucide.createIcons();
}

function closeGameModal(e) {
    if (!e || e.target.id === 'gameModalOverlay' || !e.target) { document.getElementById('gameModalOverlay').classList.remove('open'); openGameId = null; }
}

function toggleLang() {
    currentLang = currentLang === 'zh' ? 'en' : 'zh';
    const btnText = document.getElementById('langBtnText');
    if(btnText) btnText.innerText = currentLang === 'zh' ? 'EN' : '中文';
    
    document.getElementById('siteTitle').innerText = currentLang === 'zh' ? '圈圈桌遊店 - 官方網站' : 'Circle Board Games - Official Site';
    document.getElementById('navLogoText').innerText = currentLang === 'zh' ? '圈圈桌遊店' : 'Circle Board Games';
    
    document.getElementById('footerAbout').innerText = currentLang === 'zh' ? '關於我們' : 'About Us';
    document.getElementById('footerContact').innerText = currentLang === 'zh' ? '聯絡方式' : 'Contact';
    document.getElementById('footerPrivacy').innerText = currentLang === 'zh' ? '隱私權政策' : 'Privacy Policy';

    // 切換語言時，同步重置機器人的歡迎訊息與聊天室標題 (live.js)
    resetBotChat();
    renderChat();

    renderNavbar();
    renderPage(currentPage);
}

init();