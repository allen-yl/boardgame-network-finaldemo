// =====================================================================
//  live.js — 期末新增的即時互動功能
//  * toast 通知：Server 推播的 notify (滿團、揪團解散…)
//  * 聊天室：小圈客服機器人 + 每個已加入揪團的「揪團聊天室」(訊息只送給同團成員)
//  * 發起揪團視窗
//  (用到 script.js 的全域變數：currentUser、serverState、games、tr、showError…)
// =====================================================================

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function byId(id) { return document.getElementById(id); }
function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------------- toast 通知 ----------------
function toast(text, level = 'info', ms = 4000) {
    let box = byId('toastBox');
    if (!box) {
        box = document.createElement('div');
        box.id = 'toastBox';
        box.className = 'toast-box';
        document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `toast toast-${level}`;
    el.textContent = text;
    el.onclick = () => el.remove();
    box.appendChild(el);
    setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 400); }, ms);
}

Net.on('notify', d => {
    toast(d.text, d.level || 'info', 7000);
    if (navigator.vibrate) navigator.vibrate(d.level === 'success' ? [120, 60, 120] : 150);
});
Net.on('kicked', d => {
    alert(d.text);
    if (typeof forceLocalLogout === 'function') forceLocalLogout();
});

// ---------------- 共用彈出視窗 ----------------
function openModal(html) {
    byId('modalRoot').innerHTML =
        `<div class="modal-overlay open" onclick="if (event.target === this) closeModal()"><div class="modal-content p-6">${html}</div></div>`;
    if (window.lucide) lucide.createIcons();
}
function closeModal() { const r = byId('modalRoot'); if (r) r.innerHTML = ''; }

// =====================================================================
//  聊天室：客服機器人 + 揪團聊天室
// =====================================================================
const Chat = { room: 'bot', rooms: {}, bot: [] };

function myGroups() {
    if (!currentUser || !serverState) return [];
    return serverState.lfg.filter(p => (p.memberIds || []).includes(currentUser.id));
}
function chatIsOpen() { const p = byId('chatbotPanel'); return p && p.classList.contains('open'); }
function chatRoom(id) { return Chat.rooms[id] || (Chat.rooms[id] = { messages: [], loaded: false, unread: 0 }); }
function shortName(n) { return String(n).replace(/\s*\(.*\)\s*$/, ''); }

function addMessage(from, text) {
    Chat.bot.push({ from, text });
    if (Chat.room === 'bot') renderChatBody();
}
function resetBotChat() {
    Chat.bot = [];
    addMessage('bot', tr('哈囉！我是小圈機器人，歡迎來到圈圈桌遊店。', 'Hello! I am Circle Bot, welcome to Circle Board Games.'));
    addMessage('bot', tr('提示：可以輸入「營業時間」、「價格」、「預約」、「桌遊」。加入揪團後，上方會多出該團的聊天室分頁。',
                         'Hint: try "hours", "price", "booking", "games". After joining a group, its chat tab appears above.'));
}

// 收到新的 state：只保留「我還在團裡」的聊天室
function syncChatRooms() {
    const ids = new Set(myGroups().map(p => p.id));
    for (const id of Object.keys(Chat.rooms)) if (!ids.has(Number(id))) delete Chat.rooms[id];
    if (Chat.room !== 'bot' && !ids.has(Chat.room)) Chat.room = 'bot';
    renderChat();
}
function resetChatRooms() { Chat.rooms = {}; Chat.room = 'bot'; renderChat(); }
// 斷線重連後：中間可能漏收訊息，重新跟 Server 要歷史紀錄
function reloadChatRooms() {
    for (const k in Chat.rooms) Chat.rooms[k].loaded = false;
    if (Chat.room !== 'bot' && chatIsOpen()) loadChatRoom(Chat.room);
}

async function loadChatRoom(id) {
    const r = await Net.request('chat_history', { lfgId: id });
    if (!r.ok) { if (r.code !== 'DISCONNECTED') showError(r); return; }
    const rm = chatRoom(id);
    rm.messages = r.data.messages;
    rm.loaded = true;
    if (Chat.room === id) renderChatBody();
}

function openChatRoom(id) {
    Chat.room = id;
    if (id !== 'bot') {
        const rm = chatRoom(id);
        rm.unread = 0;
        if (!rm.loaded) loadChatRoom(id);
    }
    if (!chatIsOpen()) toggleChat(); else renderChat();
}

Net.on('chat', m => {
    const rm = chatRoom(m.lfgId);
    if (rm.loaded && !rm.messages.some(x => x.id === m.id)) rm.messages.push(m);
    if (Chat.room === m.lfgId && chatIsOpen()) {
        if (!rm.loaded) loadChatRoom(m.lfgId);
        renderChatBody();
    } else {
        rm.unread++;
        if (!m.system && !(currentUser && m.userId === currentUser.id)) toast(`💬 ${m.name}：${m.text}`, 'chat', 3500);
        renderChatTabs();
    }
});
Net.on('chat_closed', d => {
    delete Chat.rooms[d.lfgId];
    if (Chat.room === d.lfgId) Chat.room = 'bot';
    renderChat();
});

function renderChat() { renderChatHeader(); renderChatTabs(); renderChatBody(); }

function renderChatHeader() {
    const title = byId('chatTitle'), sub = byId('chatSubtitle'), input = byId('chatInput');
    if (!title) return;
    if (Chat.room === 'bot') {
        title.textContent = tr('小圈機器人', 'Circle Bot');
        sub.textContent = tr('客服助理 • 可詢問營業時間與預約', 'Assistant • Ask about hours & booking');
        input.placeholder = tr('輸入訊息並按 Enter 或按送出', 'Type a message and press Enter...');
    } else {
        const p = serverState && serverState.lfg.find(x => x.id === Chat.room);
        title.textContent = p ? `👥 ${p.game}` : tr('揪團聊天室', 'Group chat');
        sub.textContent = p ? `${p.date.slice(5)} ${p.time} · ${p.table} ${tr('桌', '')} · ${p.currentPlayers.length}/${p.maxPlayers} ${tr('人', '')} · ${tr('只有同團成員收得到', 'members only')}` : '';
        input.placeholder = tr('傳訊息給同團成員…', 'Message your group...');
    }
    byId('chatSendBtn').textContent = tr('送出', 'Send');
}

function renderChatTabs() {
    const box = byId('chatTabs');
    if (!box) return;
    const groups = myGroups();
    let total = 0;
    const tabs = [`<button class="chat-tab ${Chat.room === 'bot' ? 'active' : ''}" onclick="openChatRoom('bot')">🤖 ${tr('客服', 'Bot')}</button>`];
    groups.forEach(p => {
        const u = (Chat.rooms[p.id] && Chat.rooms[p.id].unread) || 0;
        total += u;
        tabs.push(`<button class="chat-tab ${Chat.room === p.id ? 'active' : ''}" onclick="openChatRoom(${p.id})">👥 ${esc(shortName(p.game))}${u ? `<span class="chat-unread">${u}</span>` : ''}</button>`);
    });
    box.innerHTML = tabs.join('');
    box.style.display = groups.length ? 'flex' : 'none';
    const badge = byId('chatBadge');
    if (badge) { badge.textContent = total; badge.style.display = total ? 'flex' : 'none'; }
}

function renderChatBody() {
    const body = byId('chatBody');
    if (!body) return;
    body.innerHTML = '';
    const isBot = Chat.room === 'bot';
    const list = isBot ? Chat.bot : ((Chat.rooms[Chat.room] && Chat.rooms[Chat.room].messages) || []);
    list.forEach(m => {
        const el = document.createElement('div');
        if (m.system) {
            el.className = 'chat-msg system';
            el.textContent = m.text;
        } else if (isBot) {
            el.className = 'chat-msg ' + (m.from === 'user' ? 'user' : 'bot');
            el.textContent = m.text;
        } else {
            const mine = currentUser && m.userId === currentUser.id;
            el.className = 'chat-msg ' + (mine ? 'user' : 'bot');
            const name = document.createElement('div');
            name.className = 'chat-name';
            name.textContent = mine ? m.ts : `${m.name} · ${m.ts}`;
            const text = document.createElement('div');
            text.textContent = m.text;               // 用 textContent，不會被插入 HTML/JS
            el.append(name, text);
        }
        body.appendChild(el);
    });
    if (!isBot && !list.length) body.innerHTML = `<div class="chat-msg system">${tr('載入中…', 'Loading…')}</div>`;
    body.scrollTop = body.scrollHeight;
}

function toggleChat() {
    const panel = byId('chatbotPanel');
    if (!panel) return;
    panel.classList.toggle('open');
    const opened = panel.classList.contains('open');
    panel.setAttribute('aria-hidden', String(!opened));
    if (opened) {
        if (Chat.room !== 'bot') {
            const rm = chatRoom(Chat.room);
            rm.unread = 0;
            if (!rm.loaded) loadChatRoom(Chat.room);
        }
        renderChat();
        if (!('ontouchstart' in window)) byId('chatInput').focus();   // 手機不自動跳出鍵盤
    }
}

async function sendChatFromInput() {
    const input = byId('chatInput');
    const text = input.value.trim();
    if (!text) return;
    if (Chat.room === 'bot') {
        input.value = '';
        addMessage('user', text);
        setTimeout(() => botRespond(text), 600);
        return;
    }
    const btn = byId('chatSendBtn');
    btn.disabled = true;
    const r = await Net.request('chat_send', { lfgId: Chat.room, text });   // Server 轉送給同團成員 (含自己)
    btn.disabled = false;
    if (!r.ok) { showError(r); return; }
    input.value = '';
}

byId('chatInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendChatFromInput(); }   // 中文輸入法選字時不送出
});

function botRespond(userText) {
    const t = String(userText).toLowerCase();
    let reply = '';
    if (currentLang === 'zh') {
        if (/你好|hi|哈囉|嗨/.test(t)) reply = '哈囉！我是小圈機器人，有什麼我可以幫忙的嗎？';
        else if (/營業|時間/.test(t)) reply = '營業時間：12:00 - 22:00，歡迎線上預約。';
        else if (/價格|費用|多少/.test(t)) reply = '費用：每小時 $70。';
        else if (/揪團|聊天/.test(t)) reply = '到「智慧預約 → 線上揪團大廳」加入或發起揪團，加入後這裡就會出現該團的聊天室。';
        else if (/預約|預定/.test(t)) reply = '你可以點選「智慧預約」頁面，選擇日期、桌號與時段完成預約。';
        else if (/遊戲|桌遊/.test(t)) reply = '我們提供策略、派對、陣營等不同類型桌遊，可至「桌遊清單」查看。';
        else reply = '抱歉，我還在學習中。若需要真人客服請使用聯絡方式。';
    } else {
        if (/hello|hi|hey/.test(t)) reply = 'Hello! I am Circle Bot, how can I help you?';
        else if (/hours|time|open/.test(t)) reply = 'Opening hours: 12:00 - 22:00. Feel free to book online.';
        else if (/price|cost|how much/.test(t)) reply = 'Price: $70 per hour.';
        else if (/group|chat|lfg/.test(t)) reply = 'Join or start a group in Booking → LFG Lobby; its chat room will appear here.';
        else if (/book|reservation|reserve/.test(t)) reply = 'You can click on the "Booking" page to reserve a table.';
        else if (/game|board game/.test(t)) reply = 'We offer strategy, party, and social deduction games. Check the "Games" list!';
        else reply = 'Sorry, I am still learning. Please use our contact form for human support.';
    }
    addMessage('bot', reply);
}

// =====================================================================
//  發起揪團
// =====================================================================
function openCreateLFG(resId) {
    if (!currentUser) { navigateTo('login'); return; }
    if (!serverState) { toast(tr('尚未連上 Server', 'Not connected to server'), 'error'); return; }
    const st = serverState, today = todayStr();
    const mine = st.bookings
        .filter(b => b.userId === currentUser.id && !b.lfgId && b.date >= today)
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const hasRes = mine.length > 0;
    const resOpts = mine.map(b => `<option value="${b.id}" ${b.id === resId ? 'selected' : ''}>${b.date} ${b.time} · ${b.table} ${tr('桌', '')} (#${b.id})</option>`).join('');
    const gameOpts = (games || []).map(g => `<option value="${esc(g.name)}">`).join('');
    const tableOpts = st.tables.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
    const slotOpts = st.slots.map(s => `<option>${s}</option>`).join('');

    openModal(`
        <h3 class="text-xl font-bold text-gray-800 mb-4">👥 ${tr('發起揪團', 'Start a group')}</h3>
        <form onsubmit="submitCreateLFG(event)" class="space-y-4 text-gray-700">
            <div>
                <label class="block text-sm font-medium mb-1">${tr('要玩的桌遊', 'Game')}</label>
                <input name="game" list="lfgGames" required maxlength="40" class="w-full px-3 py-2 border rounded-lg" placeholder="${tr('例：阿瓦隆 (Avalon)', 'e.g., Avalon')}">
                <datalist id="lfgGames">${gameOpts}</datalist>
            </div>
            <div class="space-y-2">
                <label class="block text-sm font-medium">${tr('綁定桌位', 'Table')}</label>
                <label class="flex items-center gap-2 ${hasRes ? '' : 'opacity-50'}"><input type="radio" name="mode" value="res" ${hasRes ? 'checked' : 'disabled'} onchange="lfgModeChanged(this.form)"> ${tr('用我的預約', 'Use my reservation')}</label>
                <select name="reservationId" data-has="${hasRes ? 1 : 0}" class="w-full px-3 py-2 border rounded-lg">${resOpts || `<option>${tr('目前沒有可用的預約', 'No reservations')}</option>`}</select>
                <label class="flex items-center gap-2"><input type="radio" name="mode" value="new" ${hasRes ? '' : 'checked'} onchange="lfgModeChanged(this.form)"> ${tr('挑一張新的空桌', 'Pick an empty table')}</label>
                <div class="grid grid-cols-3 gap-2" id="lfgNewSlot">
                    <input type="date" name="date" value="${today}" min="${today}" class="px-2 py-2 border rounded-lg">
                    <select name="table" class="px-2 py-2 border rounded-lg">${tableOpts}</select>
                    <select name="time" class="px-2 py-2 border rounded-lg">${slotOpts}</select>
                </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <div><label class="block text-sm font-medium mb-1">${tr('人數上限 (含自己)', 'Max players')}</label>
                    <input type="number" name="maxPlayers" min="2" max="8" value="3" required class="w-full px-3 py-2 border rounded-lg"></div>
                <div><label class="block text-sm font-medium mb-1">${tr('備註', 'Note')}</label>
                    <input name="note" maxlength="60" class="w-full px-3 py-2 border rounded-lg" placeholder="${tr('例：新手友善', 'e.g., beginners welcome')}"></div>
            </div>
            <div class="flex justify-end gap-3 pt-3 border-t">
                <button type="button" onclick="closeModal()" class="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg font-bold">${tr('取消', 'Cancel')}</button>
                <button type="submit" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold">${tr('發起揪團', 'Create')}</button>
            </div>
        </form>`);
    lfgModeChanged(document.querySelector('#modalRoot form'));
}

function lfgModeChanged(f) {
    const isNew = f.mode.value === 'new';
    f.querySelectorAll('#lfgNewSlot input, #lfgNewSlot select').forEach(el => { el.disabled = !isNew; });
    f.reservationId.disabled = isNew || f.reservationId.dataset.has !== '1';
}

async function submitCreateLFG(e) {
    e.preventDefault();
    const f = e.target;
    const payload = { game: f.game.value.trim(), maxPlayers: Number(f.maxPlayers.value), note: f.note.value.trim() };
    if (f.mode.value === 'res') payload.reservationId = Number(f.reservationId.value);
    else Object.assign(payload, { date: f.date.value, table: f.table.value, time: f.time.value });
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true;
    const r = await Net.request('lfg_create', payload);
    btn.disabled = false;
    if (!r.ok) { showError(r); return; }
    closeModal();
    toast(tr(`✅ 已發起揪團《${r.data.post.game}》，等大家 +1！`, `✅ Group "${r.data.post.game}" created!`), 'success');
    activeTab = 'lfg';
    renderPage('reservation');
    openChatRoom(r.data.post.id);
}

async function disbandLFG(id) {
    const p = serverState && serverState.lfg.find(x => x.id === id);
    if (!p || !confirm(tr(`確定解散《${p.game}》？成員會收到通知，桌位預約會保留給你。`, `Disband "${p.game}"?`))) return;
    const r = await Net.request('lfg_disband', { id });
    if (!r.ok) showError(r);
    else toast(tr('已解散揪團', 'Group disbanded'), 'info');
}
