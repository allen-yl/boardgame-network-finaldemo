// =====================================================================
//  net.js — 網頁 Client 與 Server 的 WebSocket 連線層
//  * 連到 ws://<網頁所在主機>:8765 (網頁從哪台電腦下載，就連哪台的 Server)
//  * request(action, data) 送出 JSON 請求，回傳 Promise，等 Server 回應
//  * Server 主動推播 (event) 交給 on(event, fn) 註冊的函式處理
//  * 心跳：每 4 秒 ping 一次，3 秒沒回應就判定斷線 (拔網路時不會收到 FIN，只能靠逾時發現)
//  * 自動重連、連線狀態燈號 (含來回延遲 RTT)、封包紀錄面板 (Demo 用)
// =====================================================================

const Net = (() => {
    const WS_PORT = 8765;
    const TIMEOUT_MS = 5000;
    const HEARTBEAT_MS = 4000;
    const HEARTBEAT_TIMEOUT_MS = 3000;
    const host = location.hostname || '127.0.0.1';
    const url = `ws://${host}:${WS_PORT}`;

    let ws = null;
    let reqId = 0;
    let retry = 0;
    let everConnected = false;
    let reconnectTimer = null;
    let heartbeatTimer = null;
    let rtt = null;
    let useUI = true;
    const pending = new Map();
    const listeners = {};
    const logLines = [];

    function on(event, fn) { (listeners[event] = listeners[event] || []).push(fn); }
    function emit(event, data) { (listeners[event] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); }

    function connect(opts) {
        if (opts && opts.ui === false) useUI = false;
        clearTimeout(reconnectTimer); reconnectTimer = null;
        setStatus('connecting');
        addLog('sys', `嘗試連線 ${url} ...`);
        let sock;
        try { sock = new WebSocket(url); } catch (e) { scheduleReconnect(); return; }
        ws = sock;

        sock.onopen = () => {
            if (ws !== sock) return;
            const reconnected = everConnected;
            retry = 0; everConnected = true;
            setStatus('online');
            addLog('sys', `WebSocket 連線成功 (${url})`);
            startHeartbeat();
            emit('open', { reconnected });
        };
        sock.onmessage = (ev) => {
            if (ws !== sock) return;
            let msg;
            try { msg = JSON.parse(ev.data); } catch { return; }
            const p = msg.type === 'response' ? pending.get(msg.id) : null;
            if (!(p && p.silent)) {
                addLog('in', msg.type === 'event' ? `event:${msg.event}` : `${msg.ok ? 'OK' : 'FAIL ' + msg.code} ${msg.action || ''}`, msg);
            }
            if (p) {
                clearTimeout(p.timer); pending.delete(msg.id);
                p.resolve(msg);
            } else if (msg.type === 'event') {
                emit(msg.event, msg.data);
            }
        };
        sock.onclose = () => { if (ws === sock) drop('連線中斷 (Server 關閉連線)'); };
        sock.onerror = () => { /* onclose 會接著觸發 */ };
    }

    // 斷線處理：Server 正常關閉 (onclose)，或心跳逾時 (網路被拔掉，什麼都收不到) 都走這裡
    function drop(reason) {
        const old = ws;
        ws = null;
        stopHeartbeat();
        if (old) {
            old.onopen = old.onmessage = old.onclose = old.onerror = null;
            try { old.close(); } catch (e) { /* ignore */ }
        }
        addLog('sys', reason);
        for (const [, p] of pending) { clearTimeout(p.timer); p.resolve({ ok: false, code: 'DISCONNECTED', error: '與伺服器的連線中斷' }); }
        pending.clear();
        rtt = null;
        emit('close', { reason });
        scheduleReconnect();
    }

    function scheduleReconnect() {
        retry++;
        const wait = Math.min(1000 * 2 ** (retry - 1), 5000);   // 1s, 2s, 4s, 5s, 5s...
        setStatus('offline', retry, wait);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connect, wait);
    }

    function startHeartbeat() { stopHeartbeat(); heartbeatTimer = setInterval(beat, HEARTBEAT_MS); }
    function stopHeartbeat() { clearInterval(heartbeatTimer); heartbeatTimer = null; }

    async function beat() {
        if (!isOnline()) return;
        const t0 = performance.now();
        const r = await request('ping', {}, { timeout: HEARTBEAT_TIMEOUT_MS, silent: true });
        if (r.ok) {
            rtt = Math.round(performance.now() - t0);
            setStatus('online');
        } else if (r.code === 'TIMEOUT') {
            drop(`心跳逾時：${HEARTBEAT_TIMEOUT_MS / 1000} 秒沒收到 Server 回應，判定斷線`);
        }
    }

    // 手機從背景切回來：馬上檢查連線，不必等下一次重連計時
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) return;
        if (isOnline()) beat();
        else if (reconnectTimer) { retry = 0; connect(); }
    });

    function isOnline() { return ws && ws.readyState === WebSocket.OPEN; }

    function request(action, data = {}, opts = {}) {
        return new Promise(resolve => {
            if (!isOnline()) {
                resolve({ ok: false, code: 'DISCONNECTED', error: '目前無法連線到伺服器，請稍後再試' });
                return;
            }
            const id = ++reqId;
            const msg = { id, action, data };
            const timeout = opts.timeout || TIMEOUT_MS;
            const timer = setTimeout(() => {
                pending.delete(id);
                resolve({ ok: false, code: 'TIMEOUT', error: `伺服器沒有回應 (逾時 ${timeout / 1000} 秒)` });
            }, timeout);
            pending.set(id, { resolve, timer, silent: !!opts.silent });
            ws.send(JSON.stringify(msg));
            if (!opts.silent) {
                const shown = JSON.parse(JSON.stringify(msg));
                if (shown.data) { if (shown.data.password) shown.data.password = '***'; if (shown.data.token) shown.data.token = '***'; }
                addLog('out', action, shown);
            }
        });
    }

    // ---------------- UI：連線燈號 + 封包紀錄 ----------------
    function ensureUI() {
        if (!useUI || document.getElementById('netBadge')) return;
        const badge = document.createElement('div');
        badge.id = 'netBadge';
        badge.className = 'net-badge';
        badge.title = '點擊開啟封包紀錄';
        badge.onclick = () => document.getElementById('netLog').classList.toggle('open');
        document.body.appendChild(badge);

        const panel = document.createElement('div');
        panel.id = 'netLog';
        panel.className = 'net-log';
        panel.innerHTML = `<div class="net-log-head"><span>📡 封包紀錄 (Client ⇄ Server)</span>
            <span><button onclick="Net.clearLog()">清除</button><button onclick="document.getElementById('netLog').classList.remove('open')">✕</button></span></div>
            <div id="netLogBody" class="net-log-body"></div>`;
        document.body.appendChild(panel);
    }

    function setStatus(state, n, wait) {
        if (useUI) {
            ensureUI();
            const b = document.getElementById('netBadge');
            b.dataset.state = state;
            if (state === 'online') b.textContent = `● 已連線 ${host}:${WS_PORT}${rtt != null ? ` · ${rtt} ms` : ''}`;
            else if (state === 'connecting') b.textContent = `◌ 連線中 ${host}:${WS_PORT}...`;
            else b.textContent = `✕ ${everConnected ? '連線中斷' : '無法連線'}，${Math.round(wait / 1000)} 秒後重試 (第 ${n} 次)`;
        }
        emit('status', { state, retry: n, wait, rtt });
    }

    function time() { const d = new Date(); return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0'); }

    function addLog(dir, title, obj) {
        const arrow = dir === 'out' ? '→ 送出' : dir === 'in' ? '← 收到' : '•';
        const body = obj ? JSON.stringify(obj) : '';
        logLines.push({ dir, text: `[${time()}] ${arrow} ${title}`, body: body.length > 300 ? body.slice(0, 300) + '…' : body });
        if (logLines.length > 200) logLines.shift();
        if (!useUI) return;
        ensureUI();
        const el = document.getElementById('netLogBody');
        if (!el || !document.getElementById('netLog').classList.contains('open')) return;
        renderLog();
    }
    function renderLog() {
        const el = document.getElementById('netLogBody');
        if (!el) return;
        el.innerHTML = logLines.map(l => `<div class="net-line ${l.dir}"><div>${escapeHtml(l.text)}</div>${l.body ? `<code>${escapeHtml(l.body)}</code>` : ''}</div>`).join('');
        el.scrollTop = el.scrollHeight;
    }
    function escapeHtml(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
    function clearLog() { logLines.length = 0; addLog('sys', '紀錄已清除'); renderLog(); }

    // 封包紀錄面板關著時不重畫，點開燈號時再一次畫出來
    document.addEventListener('click', (e) => {
        if (e.target && e.target.id === 'netBadge') setTimeout(renderLog, 0);
    });

    return { connect, request, on, isOnline, clearLog, url, host, port: WS_PORT, rtt: () => rtt };
})();
