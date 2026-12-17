# 圈圈桌遊店 — 訂位與揪團系統 (Client–Server 版)

資訊網路 第一次作業 ＋ Final Project：以 Socket 通訊為核心的 Client–Server 程式。
作業一繳交時的版本是 git tag `a1-submitted`；期末新增的部分見下方「期末新增」。
原本只有前端的圈圈桌遊店網站，改由 **Python Server** 統一管理會員、桌位預約與揪團名額，
多個 Client 同時操作時由 Server 判斷衝突，並即時推播最新桌況給所有連線中的 Client。

## 架構

```
          ┌───────────────────────── Server 主機 ─────────────────────────┐
          │  server/server.py  (Python 3 + asyncio)                        │
 瀏覽器 ──┼─ HTTP 8000      → 下載網頁 (src/)                              │
 (網頁)  ─┼─ WebSocket 8765 → JSON 訊息：登入/預約/揪團…，並接收推播        │
 CLI   ───┼─ TCP 9000       → 一行一個 JSON (socket 模組)                  │
          │        ↓ 同一套指令處理 + asyncio.Lock                         │
          │  server/data.json  (會員、預約、揪團、桌遊庫存、登入 token)    │
          └────────────────────────────────────────────────────────────────┘
```

| 元件 | 檔案 | 說明 |
|---|---|---|
| Server | `server/server.py` | HTTP + WebSocket + TCP 三個 Port，驗證、衝突檢查、推播、日誌 |
| 網頁 Client | `src/index.html`、`src/js/net.js`、`src/js/live.js`、`src/js/borrow.js`、`src/js/script.js` | 原網站介面，資料改向 Server 存取；左下角有連線燈號與封包紀錄；`live.js` 負責發起揪團、揪團聊天室、通知；`borrow.js` 負責桌遊借用、排隊與後台庫存 |
| 投影監控台 | `src/monitor.html`、`src/js/monitor.js` | 管理員專用：QR Code、線上 Client、即時日誌、今日桌況與桌遊借用 |
| CLI Client | `server/cli_client.py` | Python `socket` 模組寫的命令列 Client |

## 執行環境

- Python 3.10 以上 (Windows / macOS / Linux 皆可)
- 套件：`websockets`、`qrcode` (`pip install -r server/requirements.txt`)
- 瀏覽器：Chrome / Edge / 手機瀏覽器。網頁的 Tailwind 與 Lucide 預設從 CDN 載入（**需要能上網**）；
  若把檔案放在 `src/vendor/tailwind.js`、`src/vendor/lucide.js`，Server 會改用本機檔案，可離線 Demo

## 啟動

### Server (A 電腦)

```bash
cd server
pip install -r requirements.txt
python server.py            # 監聽 0.0.0.0，其他電腦可連
python server.py --reset    # 清除 data.json，回到預設資料：桌遊全部歸位 (錄影前建議執行)
```

Windows 也可以直接雙擊 `server/start_server.bat`。
啟動後畫面會列出本機 IP，例如 `http://192.168.43.10:8000`。

> 第一次執行時 Windows 會跳出防火牆詢問，請勾選「私人網路」並允許。

### 網頁 Client (B 電腦)

瀏覽器打開 `http://<A 電腦的 IP>:8000`。左下角燈號變綠色「● 已連線」即成功，點燈號可展開封包紀錄。

### CLI Client (B 電腦或任一台)

```bash
python cli_client.py --host <A 電腦的 IP>
```

### 投影監控台 (Server 電腦)

瀏覽器打開 `http://127.0.0.1:8000/monitor.html`，用 `admin` 登入。畫面有 QR Code（手機掃描即可連入）、
線上 Client 清單、Server 即時日誌，以及「今日桌況」（A/B/C 桌各時段誰訂了）和借出中的桌遊、排隊名單，
有人訂位或借還桌遊時會同一秒更新並閃一下。

現場 Demo 的完整流程、事前準備與備案見 [docs/demo-guide.html](docs/demo-guide.html)（用瀏覽器打開；可列印版 [docs/demo-guide.pdf](docs/demo-guide.pdf)）。

## 測試帳號

| 帳號 | 密碼 | 身分 |
|---|---|---|
| user | user | 會員 王小明 |
| user2 | user2 | 會員 陳小美 |
| user3 | user3 | 會員 林大華 |
| user4 | user4 | 會員 張小芳 |
| admin | admin | 管理員 店長大大 |

## 功能 (作業一)

1. 註冊 / 登入 / 登出 (Server 驗證，密碼以 PBKDF2 雜湊儲存，前端不再放任何密碼)
2. 查詢桌況 (A/B/C 三桌 × 14:00–20:00)
3. 預約桌位、取消自己的預約
4. 線上揪團：加入、退出 (名額由 Server 控管)
5. 即時推播：任一 Client 改動資料，所有 Client 畫面自動更新
6. 後台 (admin)：查看全部預約、取消預約、踢除會員
7. 異常處理：

| 情況 | 處理 |
|---|---|
| 帳密錯誤 | `AUTH_FAILED` |
| 未登入就預約 | `NOT_LOGGED_IN` |
| 同桌同時段已被訂走 | `SLOT_TAKEN` |
| 同一人同時段重複預約 | `DUPLICATE` |
| 人數超過桌子容量 | `OVER_CAPACITY` |
| 揪團已滿 / 已在團內 | `LFG_FULL` / `LFG_JOINED` |
| 開團人數超過桌子容量 | `OVER_CAPACITY` |
| 非團員傳訊息 / 讀聊天紀錄 | `NOT_MEMBER` |
| 聊天洗版 (5 秒超過 5 則) | `TOO_FAST` |
| 借桌遊：全部借出 / 缺件或損耗暫停借出 / 同款已借 / 已在排隊 / 超過 2 盒 | `GAME_IN_USE` / `GAME_UNAVAILABLE` / `ALREADY_BORROWED` / `ALREADY_QUEUED` / `LOAN_LIMIT` |
| 一般會員呼叫後台功能 | `FORBIDDEN` |
| 非 JSON 訊息 | `BAD_JSON` |
| Server 關閉 / 網路中斷 | 每 4 秒心跳，3 秒沒回應即判定斷線；燈號變紅、以有上限的指數退避自動重連（1→2→4 秒加倍，上限 5 秒）；重連後用 token 恢復登入並同步聊天紀錄 |
| Server 沒開 / IP 打錯 | CLI 顯示「連線被拒絕」或「連線逾時」 |
| 5 秒內沒回應 | `TIMEOUT` |

## 期末新增 (Final Project)

1. **發起揪團**：會員用自己的預約（或新時段）開團，人數上限不能超過桌子容量；主揪可解散
2. **滿團通知**：最後一人加入時，Server 推播通知給全團
3. **揪團聊天室**：只有同團成員收得到訊息；有長度與洗版限制、文字跳脫防 XSS
4. **投影監控台**：QR Code、線上 Client、每秒請求統計、Server 即時日誌、今日桌況與桌遊借用
5. **更快的斷線偵測**：Client 心跳 + Server WebSocket ping；手機切回前景時立即重連
6. **桌遊借用與排隊**：每一盒桌遊同時只借給一個人，借走後所有人立即看到「使用中」，可以排隊；
   歸還時 Server 自動借給排隊的下一位並推播「輪到你了」。每人最多 2 盒，有人排隊時不能插隊
7. **桌遊清單與庫存改由 Server 管理**：店員在後台新增桌遊（圖片上傳到 `src/images/uploads/`）、下架、
   修改每一盒的健康值與缺件紀錄、收回借出的盒子；標成「缺件警告／嚴重損耗」的盒子暫停借出，所有人立即看到

## 尚未完成

- HTTPS / WSS 加密連線
- 登入失敗次數限制

## 通訊協定

Client → Server

```json
{"id": 7, "action": "reserve", "data": {"date": "2026-11-20", "table": "A", "time": "18:00", "party_size": 4, "note": ""}}
```

Server → Client (回應)

```json
{"id": 7, "type": "response", "action": "reserve", "ok": false, "code": "SLOT_TAKEN", "error": "此桌位在該時段已被預約：2026-11-20 18:00 A 桌"}
```

Server → 所有 Client (推播)

```json
{"type": "event", "event": "state", "data": {"tables": [...], "slots": [...], "bookings": [...], "lfg": [...]}}
```

支援的 action：`ping`、`get_state`、`login`、`register`、`resume`、`logout`、`reserve`、`cancel_reservation`、
`my_reservations`、`lfg_create`、`lfg_join`、`lfg_leave`、`lfg_disband`、`chat_send`、`chat_history`、
`game_borrow`、`game_queue`、`game_unqueue`、`game_return`、`monitor_subscribe`、
`admin_list_reservations`、`admin_list_users`、`admin_kick_user`、`admin_box_update`、`admin_box_return`、`admin_game_add`、`admin_game_delete`

Server 主動推播的 event：`state` (桌況、桌遊清單、每一盒的借用狀態、排隊名單)、`notify` (滿團、輪到你借桌遊等通知)、`chat`、`chat_closed`、`kicked`；
監控台另外收 `log` 與 `clients`。
