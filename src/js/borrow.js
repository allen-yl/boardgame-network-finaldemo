// =====================================================================
//  borrow.js — 桌遊借用 (期末新增)
//  * 桌遊清單、每一盒的狀態、排隊名單都來自 Server 推播 (state.games / boxes / queues)
//  * 借用、排隊、歸還都交給 Server 判斷：別人一借走，所有人的畫面同一秒變成「使用中」
//  * 歸還時 Server 自動借給排隊的下一位，並推播「輪到你了」通知
//  * 後台：店員修改盒子狀態 (缺件、損耗)、收回、新增 / 下架桌遊
//  (用到 script.js 的全域變數：games、currentUser、currentPage、serverState、tr、showError…)
// =====================================================================

let boxes = [];               // 每一盒桌遊
let queues = {};              // 桌遊 id -> 排隊名單
let openGameId = null;        // 目前打開的桌遊詳情視窗
const LENDABLE = ['良好', '輕微磨損'];   // 缺件警告、嚴重損耗的盒子暫停借出
const LOAN_LIMIT = 2;

function gameName(gid) {
    const g = games.find(x => x.id === gid);
    return g ? g.name : `#${gid}`;
}

function gameAvail(gid) {
    const all = boxes.filter(b => b.gameId === gid);
    const lendable = all.filter(b => LENDABLE.includes(b.status));
    const free = lendable.filter(b => !b.loan);
    const me = currentUser ? currentUser.id : null;
    const mine = all.find(b => b.loan && b.loan.userId === me) || null;
    const queue = queues[String(gid)] || [];
    const myPos = me ? queue.findIndex(e => e.userId === me) + 1 : 0;
    return { all, lendable, free, mine, queue, myPos };
}

// 卡片底部：借用狀態 + 按鈕 (按鈕不能觸發卡片的「打開詳情」)
function borrowWidget(game) {
    if (!serverState || !game) return '';
    const a = gameAvail(game.id);
    const btn = (label, fn, color) =>
        `<button onclick="event.stopPropagation(); ${fn}" class="${color} text-white text-sm font-bold px-3 py-1.5 rounded-lg shadow hover:opacity-90 transition whitespace-nowrap">${label}</button>`;
    const pill = (text, cls) => `<span class="text-xs font-bold px-2 py-1 rounded ${cls}">${text}</span>`;
    let badge, action = '';
    if (a.mine) {
        badge = pill(`✅ ${tr('你借了', 'Yours')} #${a.mine.boxNo}`, 'text-indigo-700 bg-indigo-50');
        action = btn(tr('歸還', 'Return'), `returnBox('${a.mine.id}')`, 'bg-indigo-600');
    } else if (!a.lendable.length) {
        badge = pill(`🛠 ${tr('整理中，暫停借用', 'Under repair')}`, 'text-gray-600 bg-gray-100');
    } else if (a.free.length && !a.queue.length) {
        badge = pill(`● ${tr(`可借 ${a.free.length} 盒`, `${a.free.length} available`)}`, 'text-green-700 bg-green-50');
        action = btn(tr('借用', 'Borrow'), `borrowGame(${game.id})`, 'bg-green-600');
    } else {
        const waiting = a.queue.length ? tr(` · 排隊 ${a.queue.length} 人`, ` · ${a.queue.length} waiting`) : '';
        badge = pill(`● ${tr('使用中', 'In use')}${waiting}`, 'text-red-700 bg-red-50');
        action = a.myPos
            ? btn(tr(`排第 ${a.myPos} 位 · 取消`, `#${a.myPos} · Leave`), `unqueueGame(${game.id})`, 'bg-gray-500')
            : btn(tr('排隊', 'Join queue'), `queueGame(${game.id})`, 'bg-orange-500');
    }
    return `<div class="flex justify-between items-center gap-2 mt-4 pt-3 border-t">${badge}${action}</div>`;
}

// 桌遊清單頁上方：我借了哪些、排在第幾位
function myLoansHtml() {
    if (!currentUser) {
        return `<p class="text-sm text-gray-600">🔒 ${tr('登入後就能借桌遊；被借走的可以排隊，歸還時自動輪到你。', 'Login to borrow games or join a queue.')}</p>`;
    }
    const mine = boxes.filter(b => b.loan && b.loan.userId === currentUser.id);
    const waiting = Object.entries(queues)
        .map(([gid, q]) => [Number(gid), q.findIndex(e => e.userId === currentUser.id) + 1])
        .filter(([, pos]) => pos > 0);
    if (!mine.length && !waiting.length) {
        return `<p class="text-sm text-gray-600">🎲 ${tr(`每一盒桌遊同時只借給一個人，每人最多 ${LOAN_LIMIT} 盒；被借走的可以排隊，歸還時 Server 自動借給下一位。`,
            `Each box goes to one person at a time (max ${LOAN_LIMIT}). Join the queue if it is in use.`)}</p>`;
    }
    return `<div class="flex flex-wrap items-center gap-2"><span class="text-sm font-bold text-gray-700">${tr('我的借用：', 'My games:')}</span>`
        + mine.map(b => `<span class="inline-flex items-center gap-2 bg-indigo-50 text-indigo-800 text-sm font-bold pl-3 pr-1 py-1 rounded-full">🎲 ${esc(gameName(b.gameId))} #${b.boxNo}
            <button onclick="returnBox('${b.id}')" class="bg-indigo-600 text-white text-xs px-2 py-0.5 rounded-full">${tr('歸還', 'Return')}</button></span>`).join('')
        + waiting.map(([gid, pos]) => `<span class="inline-flex items-center gap-2 bg-orange-50 text-orange-800 text-sm font-bold pl-3 pr-1 py-1 rounded-full">⏳ ${esc(gameName(gid))} ${tr(`排第 ${pos} 位`, `#${pos} in line`)}
            <button onclick="unqueueGame(${gid})" class="bg-gray-500 text-white text-xs px-2 py-0.5 rounded-full">${tr('取消', 'Leave')}</button></span>`).join('')
        + `</div>`;
}

// 桌遊詳情視窗：每一盒的狀態、缺件紀錄、借給誰、排隊名單
function gameModalBorrowHtml(gid) {
    if (!serverState) return '';
    const a = gameAvail(gid);
    const rows = a.all.map(b => {
        const missing = b.missingParts && b.missingParts !== '無'
            ? ` · <span class="text-red-600">${tr('缺件', 'Missing')}：${esc(b.missingParts)}</span>` : '';
        const where = b.loan
            ? `<span class="text-red-600 font-bold">${tr('借出中', 'On loan')} · ${esc(b.loan.userName)}</span>`
            : LENDABLE.includes(b.status)
                ? `<span class="text-green-600 font-bold">${tr('在店內', 'In store')}</span>`
                : `<span class="text-gray-500 font-bold">${tr('暫停借出', 'Not lendable')}</span>`;
        return `<li class="flex justify-between gap-3 text-sm py-1.5 border-b last:border-0">
            <span><b>#${b.boxNo}</b> <span class="text-gray-400 font-mono">${b.id}</span> · ${esc(b.status)}${missing}</span>${where}</li>`;
    }).join('');
    const q = a.queue.length
        ? `<p class="text-sm text-gray-600 mt-2">⏳ ${tr('排隊', 'Queue')}：${a.queue.map((e, i) => `${i + 1}. ${esc(e.userName)}`).join('、')}</p>` : '';
    return `<h4 class="font-bold text-lg mt-6 mb-2 text-indigo-900">${tr('借用狀態', 'Availability')}</h4>
        <ul class="bg-gray-50 rounded-lg px-4 py-1">${rows || `<li class="text-sm text-gray-400 py-2">${tr('店裡沒有這款', 'No boxes')}</li>`}</ul>
        ${q}${borrowWidget(games.find(g => g.id === gid))}`;
}

// 收到 Server 推播後，只更新會變的區塊 (不整頁重畫，搜尋框、彈出視窗都不會被洗掉)
function refreshGamesView() {
    if (currentPage === 'games') {
        const grid = byId('gamesGrid');
        if (grid) grid.innerHTML = gamesCardsHtml();
        const ml = byId('myLoans');
        if (ml) ml.innerHTML = myLoansHtml();
    }
    if (currentPage === 'admin-inventory') {
        const tb = byId('invBody');
        if (tb) tb.innerHTML = inventoryRowsHtml();
    }
    if (currentPage === 'admin-games') {
        const tb = byId('adminGamesBody');
        if (tb) tb.innerHTML = adminGamesRowsHtml();
    }
    const modal = byId('gameModalOverlay');
    if (openGameId != null && modal && modal.classList.contains('open')) {
        const el = byId('gameModalBorrow');
        if (el) el.innerHTML = gameModalBorrowHtml(openGameId);
    }
    if (window.lucide) lucide.createIcons();
}

// ---------------- 會員：借用 / 排隊 / 歸還 ----------------
function needLogin() {
    if (currentUser) return false;
    alert(tr('請先登入！', 'Please login first!'));
    closeGameModal();
    renderPage('login');
    return true;
}

async function borrowGame(gid) {
    if (needLogin()) return;
    const r = await Net.request('game_borrow', { gameId: gid });
    if (!r.ok) {
        // 畫面上還顯示可借，但別人剛好先借走了 → 直接問要不要排隊
        if (r.code === 'GAME_IN_USE' && confirm(tr(`${r.error}\n要排隊嗎？`, 'All boxes are on loan. Join the queue?'))) return queueGame(gid);
        return showError(r);
    }
    toast(tr(`✅ 已借出《${gameName(gid)}》#${r.data.box.boxNo}，玩完記得按「歸還」`, `✅ Borrowed #${r.data.box.boxNo}`), 'success');
}

async function queueGame(gid) {
    if (needLogin()) return;
    const r = await Net.request('game_queue', { gameId: gid });
    if (!r.ok) {
        if (r.code === 'INVALID_INPUT' && r.error.includes('直接借')) return borrowGame(gid);
        return showError(r);
    }
    toast(tr(`⏳ 已排隊《${gameName(gid)}》，你是第 ${r.data.position} 位，輪到你時會通知你`, `⏳ You are #${r.data.position} in line`), 'info', 6000);
}

async function unqueueGame(gid) {
    const r = await Net.request('game_unqueue', { gameId: gid });
    if (!r.ok) showError(r);
}

async function returnBox(boxId) {
    const box = boxes.find(b => b.id === boxId);
    const r = await Net.request('game_return', { boxId });
    if (!r.ok) return showError(r);
    const name = box ? `《${gameName(box.gameId)}》` : '';
    toast(r.data.nextBorrower
        ? tr(`↩️ 已歸還${name}，Server 自動借給排隊的 ${r.data.nextBorrower}`, `↩️ Returned, now lent to ${r.data.nextBorrower}`)
        : tr(`↩️ 已歸還${name}`, '↩️ Returned'), 'success');
}

// ---------------- 後台：庫存 (每一盒) ----------------
function inventoryRowsHtml() {
    return boxes.map(item => {
        const healthColor = item.health > 80 ? 'bg-green-500' : (item.health > 50 ? 'bg-yellow-500' : 'bg-red-500');
        const statusColor = LENDABLE.includes(item.status)
            ? (item.health > 80 ? 'text-green-600 bg-green-50' : 'text-yellow-600 bg-yellow-50') : 'text-red-600 bg-red-50';
        const displayStatus = currentLang === 'zh' ? item.status : (i18n[item.status] || item.status);
        const loan = item.loan
            ? `<span class="text-red-600 font-bold">${tr('借出', 'Loaned')}：${esc(item.loan.userName)}</span> <span class="text-xs text-gray-400">${item.loan.since}</span>`
            : LENDABLE.includes(item.status) ? `<span class="text-green-600">${tr('在店內', 'In store')}</span>` : `<span class="text-gray-400">${tr('暫停借出', 'Not lendable')}</span>`;
        return `
        <tr class="hover:bg-gray-50 transition">
            <td class="px-4 py-3 font-mono text-sm text-gray-500">${item.id}</td>
            <td class="px-4 py-3 font-bold text-gray-800">${esc(gameName(item.gameId))} <span class="text-xs font-normal text-gray-400 ml-1">#${item.boxNo}</span></td>
            <td class="px-4 py-3">
                <div class="flex items-center gap-2">
                    <div class="w-20 bg-gray-200 rounded-full h-2"><div class="${healthColor} h-2 rounded-full" style="width: ${item.health}%"></div></div>
                    <span class="text-xs text-gray-500 w-8">${item.health}%</span>
                </div>
            </td>
            <td class="px-4 py-3"><span class="px-2 py-1 rounded text-xs font-bold whitespace-nowrap ${statusColor}">${esc(displayStatus)}</span></td>
            <td class="px-4 py-3 text-sm text-gray-500">${esc(item.missingParts)}</td>
            <td class="px-4 py-3 text-sm">${loan}</td>
            <td class="px-4 py-3 text-right whitespace-nowrap">
                ${item.loan ? `<button onclick="adminReclaimBox('${item.id}')" class="text-orange-700 hover:text-orange-900 text-sm font-bold bg-orange-50 px-3 py-1 rounded mr-1">${tr('收回', 'Reclaim')}</button>` : ''}
                <button onclick="openEditInventory('${item.id}')" class="text-indigo-600 hover:text-indigo-900 text-sm font-bold bg-indigo-50 px-3 py-1 rounded">${tr('編輯狀態', 'Edit')}</button>
            </td>
        </tr>`;
    }).join('');
}

async function adminReclaimBox(boxId) {
    const box = boxes.find(b => b.id === boxId);
    if (!box || !box.loan) return;
    if (!confirm(tr(`確定收回 ${box.loan.userName} 借的《${gameName(box.gameId)}》#${box.boxNo}？`, 'Reclaim this box?'))) return;
    const r = await Net.request('admin_box_return', { boxId });
    if (!r.ok) return showError(r);
    toast(r.data.nextBorrower ? tr(`已收回，自動借給排隊的 ${r.data.nextBorrower}`, `Reclaimed, lent to ${r.data.nextBorrower}`) : tr('已收回', 'Reclaimed'), 'success');
}

// ---------------- 後台：桌遊清單 ----------------
function adminGamesRowsHtml() {
    return games.map(game => {
        const a = gameAvail(game.id);
        return `
        <tr class="hover:bg-gray-50 transition">
            <td class="px-6 py-4 font-medium">${esc(game.name)}</td>
            <td class="px-6 py-4 text-gray-500">${currentLang === 'zh' ? esc(game.category) : (i18n[game.category] || esc(game.category))}</td>
            <td class="px-6 py-4 text-gray-500 text-sm">${tr(`${a.all.length} 盒（可借 ${a.free.length}）`, `${a.all.length} boxes (${a.free.length} free)`)}</td>
            <td class="px-6 py-4 text-right">
                <button onclick="deleteGame(${game.id})" class="text-red-600 hover:text-red-900 font-bold bg-red-50 px-3 py-1 rounded">${tr('下架', 'Remove')}</button>
            </td>
        </tr>`;
    }).join('');
}
