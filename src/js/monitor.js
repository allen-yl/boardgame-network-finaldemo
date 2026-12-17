// =====================================================================
//  monitor.js — 投影用 Server 監控台 (管理員)
//  * 顯示 Server IP 與 QR Code：台下 / 組員手機掃描就能連進網頁
//  * Server 每一行日誌即時推過來 (Server 端 LogHub → event:log)
//  * 線上 Client 清單：IP:Port、WS / TCP、登入的會員
//  * 今日桌況與桌遊借用：誰訂了哪張桌、哪盒桌遊借給誰、誰在排隊，跟著推播即時更新
//  連線、心跳、重連沿用 net.js (不顯示網頁版的燈號)
// =====================================================================

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

let token = localStorage.getItem('monitorToken');
let info = null, state = null;

// ---------------- 連線 ----------------
Net.on('status', s => {
    const c = $('conn');
    c.dataset.state = s.state;
    c.textContent = s.state === 'online' ? `● 已連線${s.rtt != null ? ` · ${s.rtt} ms` : ''}`
        : s.state === 'connecting' ? '◌ 連線中…' : `✕ 斷線，${Math.round(s.wait / 1000)} 秒後重試`;
});
Net.on('open', async () => {
    if (token) {
        const r = await Net.request('resume', { token });
        if (r.ok && r.data.user.role === 'admin') return subscribe();
        token = null;
        localStorage.removeItem('monitorToken');
    }
    showLogin();
});
Net.on('log', d => appendLog(d.line));
Net.on('clients', d => renderClients(d));
Net.on('state', d => { state = d; renderBoard(); });
Net.connect({ ui: false });

async function subscribe() {
    const r = await Net.request('monitor_subscribe');
    if (!r.ok) { showLogin(r.error); return; }
    hideLogin();
    info = r.data.info;
    state = r.data.state;
    $('logBox').innerHTML = '';
    r.data.logs.forEach(appendLog);
    renderClients(r.data);
    setupJoin();
    lastCells = lastLoans = null;      // 重新訂閱 (例如 Server 重開) 時不要整片閃
    renderBoard();
}

function showLogin(err) { $('loginMask').classList.remove('hidden'); $('loginErr').textContent = err || ''; }
function hideLogin() { $('loginMask').classList.add('hidden'); }

$('loginForm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const r = await Net.request('login', { username: f.username.value.trim(), password: f.password.value });
    if (!r.ok) { $('loginErr').textContent = r.error; return; }
    if (r.data.user.role !== 'admin') {
        $('loginErr').textContent = '需要管理員帳號 (admin)';
        Net.request('logout', { token: r.data.token });
        return;
    }
    token = r.data.token;
    localStorage.setItem('monitorToken', token);
    subscribe();
};

// ---------------- ① QR Code 加入 ----------------
function setupJoin() {
    const sel = $('ipSelect');
    const saved = localStorage.getItem('monitorIp');
    sel.innerHTML = info.ips.map(ip => `<option ${ip === saved ? 'selected' : ''}>${esc(ip)}</option>`).join('');
    sel.onchange = () => { localStorage.setItem('monitorIp', sel.value); renderQr(); };
    $('pHttp').textContent = info.httpPort;
    $('pWs').textContent = info.wsPort;
    $('pTcp').textContent = info.tcpPort;
    renderQr();
}

function renderQr() {
    const ip = $('ipSelect').value || location.hostname;
    const url = `http://${ip}:${info.httpPort}/`;
    $('joinUrl').textContent = url;
    const warn = ip.startsWith('127.') ? '<div class="warn">沒有偵測到區域網路 IP，手機會連不到：請先連上 Wi-Fi / 熱點再重開 Server</div>' : '';
    $('qrBox').innerHTML = info.qr
        ? `<img src="/qr.svg?u=${encodeURIComponent(url)}" alt="QR Code">${warn}`
        : `<div class="noqr">未安裝 qrcode 套件<br><code>pip install qrcode</code><br>請直接輸入下方網址</div>${warn}`;
}

// ---------------- 線上 Client ----------------
function renderClients(d) {
    const list = d.clients || [];
    $('clientCount').textContent = list.length;
    $('statOnline').textContent = list.length;
    $('clientList').innerHTML = list.map(c => `
        <li><span class="kind ${c.kind.toLowerCase()}">${c.kind}</span>
            <span class="mono">${esc(c.peer)}</span>
            <span class="who">${c.monitor ? '📡 監控台' : c.user ? esc(c.user) : '<i>訪客</i>'}</span></li>`).join('');
    const s = d.stats;
    if (s) $('stats').innerHTML = `已處理 <b>${s.requests}</b> 個請求 (失敗 <b>${s.fails}</b>) · Server 平均處理 <b>${s.avgMs}</b> ms · 最長 <b>${s.maxMs}</b> ms <span class="muted">(不含登入的密碼雜湊)</span>`;
}

// ---------------- 即時日誌 ----------------
function classify(l) {
    if (l.includes('[CHAT]')) return 'chat';
    if (l.includes('[LFG]')) return 'lfg';
    if (l.includes('[GAME]')) return 'game';
    if (l.includes('[ALL]')) return 'all';
    if (l.includes(' <- FAIL')) return 'fail';
    if (l.includes(' <- OK')) return 'ok';
    if (l.includes(' -> ')) return 'req';
    if (l.includes(' ++ ')) return 'conn';
    if (l.includes(' -- ')) return 'disc';
    return '';
}
function appendLog(line) {
    const box = $('logBox');
    const div = document.createElement('div');
    div.className = 'l ' + classify(line);
    div.textContent = line.replace(/ {2,}/g, ' ');   // 終端機對齊用的空白在投影上會造成換行
    box.appendChild(div);
    while (box.childElementCount > 400) box.firstChild.remove();
    if ($('autoScroll').checked) box.scrollTop = box.scrollHeight;
}

// ---------------- ② 今日桌況與桌遊借用 ----------------
// 跟著 Server 的 state 推播即時更新：有人訂位、開團、借走或歸還桌遊，投影上同一秒就看得到
let lastCells = null, lastLoans = null;
const shortName = n => String(n).replace(/\s*\(.*\)\s*$/, '');

function renderBoard() {
    if (!state || !state.tables) return;
    const d = todayStr();
    $('boardDate').textContent = d;
    const cells = {};
    const head = `<tr><th></th>${state.slots.map(s => `<th>${s}</th>`).join('')}</tr>`;
    const rows = state.tables.map(tb => `<tr><th>${esc(tb.id)} 桌<span class="cap">${tb.capacity} 人</span></th>${state.slots.map(s => {
        const key = `${tb.id} ${s}`;
        const b = state.bookings.find(x => x.date === d && x.table === tb.id && x.time === s);
        const p = !b && state.lfg.find(x => x.date === d && x.table === tb.id && x.time === s);
        const text = b ? esc(b.userName) : p ? '揪團' : '空';   // 橘色＝揪團中的桌
        cells[key] = text;
        const fresh = lastCells && lastCells[key] !== text ? ' flash' : '';   // 剛變動的格子閃一下
        return `<td class="${b || p ? 'busy' : 'free'}${(b && b.lfgId) || p ? ' lfg' : ''}${fresh}">${text}</td>`;
    }).join('')}</tr>`).join('');
    $('boardTable').innerHTML = head + rows;
    lastCells = cells;

    const boxes = state.boxes || [], queues = state.queues || {};
    const name = gid => shortName((state.games.find(g => g.id === gid) || {}).name || `#${gid}`);
    const loaned = boxes.filter(b => b.loan);
    const lendable = boxes.filter(b => ['良好', '輕微磨損'].includes(b.status));
    $('loanSum').textContent = `借出 ${loaned.length} 盒 · 可借 ${lendable.length - loaned.length} 盒 · 整理中 ${boxes.length - lendable.length} 盒`;
    const loans = {};
    const items = loaned.map(b => {
        const key = b.id;
        loans[key] = b.loan.userName;
        const fresh = lastLoans && lastLoans[key] !== b.loan.userName ? ' flash' : '';
        const q = (queues[String(b.gameId)] || []).map(e => esc(e.userName));
        return `<li class="${fresh}"><span class="g">《${esc(name(b.gameId))}》#${b.boxNo}</span>
            <span>→ <b>${esc(b.loan.userName)}</b> <span class="muted">${esc(b.loan.since)}</span></span>
            ${q.length ? `<span class="q">⏳ 排隊：${q.join('、')}</span>` : ''}</li>`;
    });
    $('loanList').innerHTML = items.join('') || '<li class="muted">目前沒有借出的桌遊</li>';
    lastLoans = loans;
}

function tick() { $('clock').textContent = new Date().toTimeString().slice(0, 8); }
setInterval(tick, 500);
tick();
