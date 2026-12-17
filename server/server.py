# -*- coding: utf-8 -*-
"""
圈圈桌遊店 - 即時營運平台 Server (Final Project)
================================================

由作業一「訂位與揪團系統」延伸。一支程式同時開三個 Port：

  * HTTP      : 8000  -> 提供網頁 (src/)、投影用監控台 /monitor.html、QR Code 圖片 /qr.svg
  * WebSocket : 8765  -> 瀏覽器 (網頁 Client、監控台) 的長連線，傳 JSON 訊息
  * TCP       : 9000  -> 命令列 Client 用的原始 TCP Socket，
                         一行一個 JSON 訊息 (以 '\\n' 分隔)

期末新增 (對應企畫書第七章的現場 Demo 流程)：
  * 監控台：投影 Server IP、QR Code、即時日誌、線上 Client 清單
  * 發起揪團：用自己的預約 (或一張空桌) 開團，滿團時自動通知所有成員
  * 揪團聊天室：訊息只轉送給同團成員的連線 (不是廣播給所有人)
  * 心跳：網頁每 4 秒 ping 一次，拔網路後幾秒內就能發現斷線並自動重連
  * 桌遊借用：每一盒是有限資源，借走顯示「使用中」，可排隊，歸還時自動借給下一位
  * 桌遊清單與庫存改由 Server 管理：店員新增桌遊、標記缺件，所有人立即看到

訊息格式 (Client -> Server)：
    {"id": 1, "action": "reserve", "data": {...}}
回應格式 (Server -> Client)：
    {"id": 1, "type": "response", "ok": true,  "data": {...}}
    {"id": 1, "type": "response", "ok": false, "code": "SLOT_TAKEN", "error": "..."}
主動推播 (Server -> Client)：
    {"type": "event", "event": "state" | "chat" | "notify" | ..., "data": {...}}

執行：
    pip install -r requirements.txt
    python server.py              # 預設 0.0.0.0，所有網卡都接受連線
    python server.py --reset      # 清除 data.json，回到預設資料 (Demo 前建議執行)
"""

import argparse
import base64
import asyncio
import functools
import hashlib
import http.server
import json
import os
import re
import secrets
import socket
import sys
import threading
import time
import traceback
import urllib.parse
from collections import deque
from datetime import datetime, date

import websockets
from websockets.asyncio.server import serve

try:                       # QR Code 是選用套件：沒裝也能跑，監控台會改成只顯示網址
    import qrcode
    import qrcode.image.svg
except ImportError:
    qrcode = None

# ---------------------------------------------------------------------------
# 基本設定
# ---------------------------------------------------------------------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
WEB_ROOT = os.path.normpath(os.path.join(BASE_DIR, "..", "src"))
DATA_FILE = os.path.join(BASE_DIR, "data.json")

HTTP_PORT = 8000
WS_PORT = 8765
TCP_PORT = 9000

TABLES = {            # 桌號: (名稱, 最多人數)
    "A": ("A 桌 (大桌)", 8),
    "B": ("B 桌 (小桌)", 4),
    "C": ("C 桌 (中桌)", 6),
}
TIME_SLOTS = ["14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"]

CHAT_MAX_LEN = 200        # 一則聊天訊息最多幾個字
CHAT_KEEP = 100           # 每個聊天室保留最近幾則
CHAT_BURST = (5, 5.0)     # 5 秒內最多 5 則，太快回 TOO_FAST (防洗版)
QUIET_ACTIONS = {"ping"}  # 心跳每 4 秒一次，不印日誌以免洗版

# 桌遊借用：每一盒桌遊是一個有限資源
BOX_STATUSES = ["良好", "輕微磨損", "缺件警告", "嚴重損耗"]
LENDABLE = {"良好", "輕微磨損"}   # 缺件、嚴重損耗的盒子暫停借出
LOAN_LIMIT = 2                    # 每人最多同時借幾盒
UPLOAD_DIR = os.path.join(WEB_ROOT, "images", "uploads")   # 店員從後台上傳的桌遊圖片
IMAGE_MAX = 600 * 1024
IMAGE_TYPES = {"png": (b"\x89PNG", "png"), "jpeg": (b"\xff\xd8\xff", "jpg"),
               "webp": (b"RIFF", "webp"), "gif": (b"GIF8", "gif")}

# 網頁用到的 CDN 套件：src/vendor/ 有本機檔就用本機檔 (現場沒有對外網路也能跑)，沒有就轉址到 CDN
VENDOR = {
    "/vendor/tailwind.js": "https://cdn.tailwindcss.com",
    "/vendor/lucide.js": "https://unpkg.com/lucide@latest",
}

ERR = {
    "BAD_JSON":         "訊息格式錯誤，無法解析 JSON",
    "UNKNOWN_ACTION":   "不支援的指令",
    "INVALID_INPUT":    "輸入資料不正確",
    "NOT_LOGGED_IN":    "請先登入",
    "AUTH_FAILED":      "帳號或密碼錯誤",
    "USER_EXISTS":      "此帳號已被使用",
    "FORBIDDEN":        "權限不足",
    "SLOT_TAKEN":       "此桌位在該時段已被預約",
    "DUPLICATE":        "你在這個時段已經有預約了，不能重複預約",
    "OVER_CAPACITY":    "人數超過此桌可容納人數",
    "NOT_FOUND":        "找不到這筆資料",
    "LFG_FULL":         "此團已滿",
    "LFG_JOINED":       "你已經在這個團裡了",
    "NOT_MEMBER":       "你不是這個揪團的成員",
    "TOO_FAST":         "訊息傳太快了，請稍等一下",
    "GAME_IN_USE":      "這款桌遊的盒子都借出去了，可以排隊等候",
    "GAME_UNAVAILABLE": "這款桌遊整理中 (缺件或損耗)，暫停借用",
    "ALREADY_BORROWED": "你已經借了這款桌遊",
    "ALREADY_QUEUED":   "你已經在排隊了",
    "LOAN_LIMIT":       f"每人最多同時借 {LOAN_LIMIT} 盒，請先歸還",
    "SERVER_ERROR":     "Server 內部錯誤",
}


def now_str():
    """日誌時間精確到毫秒，方便比對請求的先後順序"""
    return datetime.now().strftime("%H:%M:%S.%f")[:-3]


class LogHub:
    """所有日誌都經過這裡：印在終端機，同時即時轉送給投影用的監控台"""

    def __init__(self):
        self.loop = None
        self.recent = deque(maxlen=300)
        self.listener = None

    def emit(self, line):
        print(line, flush=True)
        if self.loop:
            try:   # HTTP 在另一條執行緒，交回 asyncio 主迴圈處理
                self.loop.call_soon_threadsafe(self._dispatch, line)
            except RuntimeError:
                pass
        else:
            self.recent.append(line)

    def _dispatch(self, line):
        self.recent.append(line)
        if self.listener:
            self.listener(line)


HUB = LogHub()


def log(peer, kind, arrow, text):
    """統一的 Server 日誌格式：[時間] [協定] IP:Port 方向 內容"""
    HUB.emit(f"[{now_str()}] [{kind:<3}] {peer:<21} {arrow} {text}")


def log_sys(tag, text):
    HUB.emit(f"[{now_str()}] [{tag:<3}] {text}")


def hash_password(password, salt=None):
    """密碼不存明碼：用 PBKDF2-SHA256 + 隨機 salt"""
    salt = salt or secrets.token_hex(8)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000).hex()
    return f"{salt}${digest}"


def check_password(password, stored):
    salt, _ = stored.split("$", 1)
    return secrets.compare_digest(hash_password(password, salt), stored)


class ApiError(Exception):
    def __init__(self, code, detail=None):
        self.code = code
        self.message = ERR.get(code, code) + (f"：{detail}" if detail else "")
        super().__init__(self.message)


# ---------------------------------------------------------------------------
# 資料 (Server 是唯一的資料來源)
# ---------------------------------------------------------------------------
def default_users():
    def member(uid, username, name, xp, level, title, prefs):
        return {"id": uid, "username": username, "name": name, "role": "member",
                "password": hash_password(username), "xp": xp, "level": level,
                "title": title, "preferences": prefs}
    return [
        member(1, "user", "王小明", 3450, 8, "白銀策略家", ["策略", "輕策略"]),
        member(2, "user2", "陳小美", 800, 2, "桌遊新手", ["派對"]),
        member(3, "user3", "林大華", 1200, 3, "桌遊新手", ["陣營"]),
        member(4, "user4", "張小芳", 500, 1, "桌遊新手", ["派對"]),
        {"id": 99, "username": "admin", "name": "店長大大", "role": "admin",
         "password": hash_password("admin"), "xp": 99999, "level": 99,
         "title": "桌遊之神", "preferences": []},
    ]


def default_games():
    """桌遊清單 (作業一存在瀏覽器，期末改由 Server 統一管理)"""
    def g(gid, name, cat, players, img, desc):
        return {"id": gid, "name": name, "category": cat, "players": players,
                "image": f"images/{img}", "description": desc}
    return [
        g(1, "卡坦島 (Catan)", "策略", "3-4人", "catan.jpg", "玩家扮演拓荒者，在卡坦島上建立聚落、城鎮與道路。透過擲骰與交易資源來發展，爭取成為島上最強大的勢力。這是一款經典的德式桌遊，強調交易與談判技巧。"),
        g(2, "璀璨寶石 (Splendor)", "輕策略", "2-4人", "splendor.jpg", "玩家扮演文藝復興時期的富商，透過收集寶石換取發展卡，吸引貴族來訪，獲得聲望，成為最受矚目的珠寶商。規則簡單好上手，但充滿策略深度。"),
        g(3, "阿瓦隆 (Avalon)", "陣營", "5-10人", "avalon.jpg", "亞瑟王的忠臣與莫德雷德的爪牙之間的陣營對決。玩家需隱藏身分，透過邏輯推理與話術來完成任務或破壞行動。這是派對與聯誼必備的經典遊戲。"),
        g(4, "機密代號 (Codenames)", "派對", "4-8人", "codenames.jpg", "兩隊間諜首領給出單字提示，隊員需猜出己方代號，同時避免猜到敵方代號或觸碰致命的殺手。考驗團隊默契與聯想力的文字遊戲。"),
        g(5, "龍焰魔法鎮 (Flamecraft)", "策略", "1-5人", "flamecraft.jpg", "玩家扮演火焰龍守護者，在魔法鎮中協助工匠，收集資源與施展魔法，與可愛的龍寶寶們一起建設城鎮。美術風格極度可愛，療癒系策略遊戲。"),
        g(6, "碰! (Bang!)", "陣營", "4-7人", "bang.jpg", "西部牛仔主題的陣營遊戲，警長、歹徒與叛徒之間的槍戰對決。利用手牌進行攻擊與防禦，判斷誰是敵是友，只有最後存活的人才能獲勝。"),
        g(7, "妙語說書人 (Dixit)", "派對", "3-6人", "dixit.jpg", "用圖片說故事，考驗默契與想像力。敘述者需給出既不能太直白也不能太隱晦的提示，讓其他玩家猜測哪張是你的牌。卡牌畫風唯美，充滿藝術感。"),
        g(8, "瘋狂實驗室 (Dr. Eureka)", "輕策略", "2-4人", "dr_eureka.jpg", "玩家扮演瘋狂科學家，透過移動試管中的彩色球體來完成實驗任務。這是一款考驗手眼協調與快速反應的遊戲，適合全家大小一起玩。"),
        g(9, "文明繪卷 (Tapestry)", "策略", "1-5人", "tapestry.jpg", "文明發展主題的策略遊戲，玩家從史前時代一路發展到未來科技。透過探索、科技、文化與軍事等多種路徑來建立獨特的文明，爭取最高分數。"),
        g(10, "狼人殺 (Werewolf)", "陣營", "6-18人 + 1名主持者", "werewolf.jpg", "經典的社交推理遊戲，村民與狼人之間的心理戰。玩家需透過討論與投票找出潛伏的狼人，同時狼人則試圖混淆視聽，消滅村民。適合大型聚會與派對。"),
        g(11, "骷髏與玫瑰 (Skull & Roses)", "派對", "3-6人", "skull_roses.jpg", "一款心理戰與猜測的派對遊戲，玩家輪流放置骷髏或玫瑰卡片，並嘗試猜測對手的卡片組合。適合喜歡刺激與策略的玩家。"),
        g(12, "馬尼拉 (Manila)", "輕策略", "3-5人", "manila.jpg", "一款以18世紀菲律賓為背景的交易與冒險遊戲，玩家扮演商人，透過競標、航行與交易來賺取財富。規則簡單但充滿策略性，適合家庭與朋友聚會。"),
    ]


def default_boxes():
    """每一盒桌遊：健康值、狀態、缺件紀錄、目前借給誰 (loan)"""
    def box(n, gid, no, health=100, status="良好", missing="無"):
        return {"id": f"INV-{n:03d}", "gameId": gid, "boxNo": no, "health": health,
                "status": status, "missingParts": missing, "loan": None}
    boxes = [
        box(1, 1, "01"),
        box(2, 1, "02", 65, "缺件警告", "少一個紅色木頭村莊"),
        box(3, 3, "01", 85, "輕微磨損"),
        box(4, 2, "01", 30, "嚴重損耗", "少一枚綠寶石盲籌，牌面模糊"),
    ]
    n = len(boxes)
    for gid in range(4, 13):
        n += 1
        boxes.append(box(n, gid, "01"))
    return boxes


def default_data():
    today = date.today().isoformat()

    def booking(rid, table, time_, note, size=6):
        return {"id": rid, "userId": 99, "userName": "店長大大", "date": today, "table": table,
                "time": time_, "party_size": size, "note": note, "status": "已確認"}

    return {
        "next_id": 1000,
        "users": default_users(),
        # 今天 20:00 的 A、B 桌已被訂走，只剩 C 桌 → 現場 Demo 的「最後一張桌」
        "reservations": [
            booking(1, "A", "14:00", "店內活動"),
            booking(2, "A", "15:00", "店內活動"),
            booking(3, "A", "20:00", "桌遊教學活動"),
            booking(4, "B", "20:00", "包場 (公司團康)", 4),
        ],
        "lfg": [
            {"id": 101, "host": "彬皓", "hostId": None, "game": "阿瓦隆 (Avalon)", "maxPlayers": 8,
             "currentPlayers": ["彬皓", "皓文", "寶龍"], "memberIds": [],
             "date": today, "time": "17:00", "table": "A"},
            {"id": 102, "host": "店長大大", "hostId": 99, "game": "璀璨寶石 (Splendor)", "maxPlayers": 4,
             "currentPlayers": ["店長大大"], "memberIds": [99],
             "date": today, "time": "16:00", "table": "B"},
            {"id": 103, "host": "王小明", "hostId": 1, "game": "機密代號 (Codenames)", "maxPlayers": 6,
             "currentPlayers": ["王小明", "小美", "阿強", "老李", "大明", "阿花"], "memberIds": [1],
             "date": today, "time": "19:00", "table": "C"},
        ],
        "chats": {},
        "tokens": {},
        "games": default_games(),
        "boxes": default_boxes(),
        "queues": {},             # 桌遊 id -> 排隊名單 (先來先借)
    }


class Store:
    def __init__(self, path):
        self.path = path
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.data = json.load(f)
            self.migrate()
        else:
            self.data = default_data()
            self.save()

    def migrate(self):
        """作業一留下的 data.json 補上期末新增的欄位"""
        d = self.data
        d.setdefault("chats", {})
        d.setdefault("tokens", {})
        if "games" not in d:                         # 桌遊清單、庫存改由 Server 管理
            d["games"], d["boxes"], d["queues"] = default_games(), default_boxes(), {}
            self.save()
        for p in d.get("lfg", []):
            p.setdefault("memberIds", [])
            p.setdefault("hostId", None)
        names = {u["username"] for u in d["users"]}
        if not {"user3", "user4"} <= names:          # 補上 Demo 用的測試帳號
            ids = {u["id"] for u in d["users"]}
            for u in default_users():
                if u["username"] not in names and u["id"] not in ids:
                    d["users"].append(u)
            self.save()

    def save(self):
        """寫到暫存檔再換掉正式檔。專案放在 OneDrive / 有防毒時，檔案可能被短暫鎖住：
        重試幾次；真的寫不進去也不讓請求失敗 (資料還在記憶體，下次存檔會一併寫入)"""
        tmp = self.path + ".tmp"
        try:
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.data, f, ensure_ascii=False, indent=2)
            for _ in range(6):
                try:
                    os.replace(tmp, self.path)
                    return True
                except PermissionError:
                    time.sleep(0.03)
        except OSError:
            pass
        log_sys("SYS", "⚠ data.json 暫時無法寫入 (可能被 OneDrive 同步或防毒鎖住)，資料保留在記憶體，下次再存")
        return False

    def new_id(self):
        self.data["next_id"] += 1
        return self.data["next_id"]

    def user_by_id(self, uid):
        return next((u for u in self.data["users"] if u["id"] == uid), None)

    @staticmethod
    def public_user(u):
        return {k: v for k, v in u.items() if k != "password"}

    def public_state(self):
        """推播給所有人的公開資料：桌況 + 揪團 (不含密碼、聊天內容等私人資料)"""
        return {
            "tables": [{"id": k, "name": v[0], "capacity": v[1]} for k, v in TABLES.items()],
            "slots": TIME_SLOTS,
            "bookings": [
                {"id": r["id"], "date": r["date"], "table": r["table"], "time": r["time"],
                 "userId": r["userId"], "userName": r["userName"],
                 "party_size": r["party_size"], "note": r.get("note", ""), "lfgId": r.get("lfgId")}
                for r in self.data["reservations"]
            ],
            "lfg": self.data["lfg"],
            "games": self.data["games"],
            "boxes": self.data["boxes"],
            "queues": self.data["queues"],
            "serverTime": datetime.now().isoformat(timespec="seconds"),
        }


# ---------------------------------------------------------------------------
# 連線管理
# ---------------------------------------------------------------------------
class Session:
    """每一條連線 (不論 WebSocket 或 TCP) 都有一個 Session"""

    def __init__(self, kind, peer, sender):
        self.kind = kind          # "WS" or "TCP"
        self.peer = peer          # "IP:Port"
        self.sender = sender      # async function(dict) -> 送出訊息
        self.user_id = None
        self.monitor = False      # 是不是投影用的監控台
        self.chat_times = deque(maxlen=CHAT_BURST[0])
        self.since = now_str()[:8]


class Server:
    def __init__(self, store, info):
        self.store = store
        self.info = info
        self.sessions = set()
        # token -> user_id (登入憑證)。存在 data.json，Server 重開後 Client 仍可自動恢復登入
        self.tokens = store.data.setdefault("tokens", {})
        self.lock = asyncio.Lock()
        self.events = []          # handler 產生、要在回覆之後送出的事件
        self.stats = {"requests": 0, "fails": 0, "total_ms": 0.0, "max_ms": 0.0}
        HUB.listener = self.on_log_line

    @property
    def data(self):
        return self.store.data

    # ---------------- 共用：處理一則訊息 ----------------
    async def handle_raw(self, session, raw):
        t0 = time.perf_counter()
        try:
            msg = json.loads(raw)
            if not isinstance(msg, dict):
                raise ValueError
        except (ValueError, TypeError):
            log(session.peer, session.kind, "->", f"(無法解析) {raw[:80]!r}")
            await self.send(session, {"type": "response", "id": None, "ok": False,
                                      "code": "BAD_JSON", "error": ERR["BAD_JSON"]})
            return

        req_id = msg.get("id")
        action = str(msg.get("action", ""))
        data = msg.get("data") if isinstance(msg.get("data"), dict) else {}
        quiet = action in QUIET_ACTIONS
        if not quiet:
            log(session.peer, session.kind, "->", f"{action} {self._brief(data)}")

        changed, events = False, []
        try:
            handler = getattr(self, f"do_{action}", None) if action.isidentifier() else None
            if not handler:
                raise ApiError("UNKNOWN_ACTION", action)
            async with self.lock:          # 同一時間只處理一個請求：先到先贏，不會重複訂到
                self.events = events
                try:
                    result, changed = handler(session, data)
                    if changed:
                        self.store.save()
                finally:
                    self.events = []
            reply = {"type": "response", "id": req_id, "action": action, "ok": True, "data": result}
            if not quiet:
                log(session.peer, session.kind, "<-", f"OK {action}")
        except ApiError as e:
            reply = {"type": "response", "id": req_id, "action": action, "ok": False,
                     "code": e.code, "error": e.message}
            log(session.peer, session.kind, "<-", f"FAIL {action} [{e.code}] {e.message}")
        except Exception:                  # 程式錯誤也不能讓 Server 掛掉
            traceback.print_exc()
            reply = {"type": "response", "id": req_id, "action": action, "ok": False,
                     "code": "SERVER_ERROR", "error": ERR["SERVER_ERROR"]}
            log(session.peer, session.kind, "<-", f"FAIL {action} [SERVER_ERROR]")

        if not quiet and action not in ("login", "register"):   # 密碼雜湊刻意很慢，不算進平均處理時間
            ms = (time.perf_counter() - t0) * 1000
            self.stats["requests"] += 1
            self.stats["fails"] += 0 if reply["ok"] else 1
            self.stats["total_ms"] += ms
            self.stats["max_ms"] = max(self.stats["max_ms"], ms)

        await self.send(session, reply)
        for targets, ev in events:
            await self.dispatch(targets, ev)
        if changed is True:                # "save" 只存檔，不推播整份狀態 (例如聊天訊息)
            await self.broadcast_state()

    @staticmethod
    def _brief(data):
        shown = {k: ("***" if "password" in k.lower() or k == "token"
                     else f"<圖片 {len(str(v)) * 3 // 4 // 1024} KB>" if k == "imageData" else v)
                 for k, v in data.items()}
        text = json.dumps(shown, ensure_ascii=False)
        return text if len(text) < 120 else text[:117] + "..."

    async def send(self, session, obj):
        try:
            await session.sender(obj)
        except Exception:
            pass   # 對方已斷線，交給連線迴圈清理

    def public_state(self):
        return self.store.public_state()

    async def broadcast_state(self):
        msg = {"type": "event", "event": "state", "data": self.public_state()}
        targets = list(self.sessions)
        log_sys("ALL", f"推播最新狀態給 {len(targets)} 個 Client")
        await asyncio.gather(*(self.send(s, msg) for s in targets))

    # ---------------- 事件：handler 內登記，回覆之後才送出 ----------------
    def emit(self, event, data, users=None):
        """users=None 送給所有連線；users=set(會員 id) 只送給這些會員；users=list(Session) 送給指定連線"""
        self.events.append((users, {"type": "event", "event": event, "data": data}))

    def notify(self, uids, text, level="info"):
        self.emit("notify", {"text": text, "level": level}, users=set(uids))

    async def dispatch(self, users, msg):
        if users is None:
            targets = list(self.sessions)
        elif isinstance(users, list):
            targets = users
        else:
            targets = [s for s in self.sessions if s.user_id in users]
        await asyncio.gather(*(self.send(s, msg) for s in targets))

    # ---------------- 監控台 ----------------
    def on_log_line(self, line):
        msg = {"type": "event", "event": "log", "data": {"line": line}}
        for s in list(self.sessions):
            if s.monitor:
                asyncio.ensure_future(self.send(s, msg))

    def client_list(self):
        out = []
        for s in sorted(self.sessions, key=lambda x: x.since):
            u = self.store.user_by_id(s.user_id) if s.user_id else None
            out.append({"peer": s.peer, "kind": s.kind, "since": s.since, "monitor": s.monitor,
                        "user": u["name"] if u else None, "role": u["role"] if u else None})
        return out

    def stats_public(self):
        st = self.stats
        n = st["requests"]
        return {"requests": n, "fails": st["fails"], "online": len(self.sessions),
                "avgMs": round(st["total_ms"] / n, 2) if n else 0, "maxMs": round(st["max_ms"], 2)}

    async def monitor_loop(self):
        """每秒把線上 Client 清單與統計送給監控台"""
        while True:
            await asyncio.sleep(1)
            mons = [s for s in self.sessions if s.monitor]
            if mons:
                msg = {"type": "event", "event": "clients",
                       "data": {"clients": self.client_list(), "stats": self.stats_public()}}
                await asyncio.gather(*(self.send(s, msg) for s in mons))

    # ---------------- 輔助 ----------------
    def require_login(self, session):
        user = self.store.user_by_id(session.user_id) if session.user_id else None
        if not user:
            raise ApiError("NOT_LOGGED_IN")
        return user

    def require_admin(self, session):
        user = self.require_login(session)
        if user["role"] != "admin":
            raise ApiError("FORBIDDEN", "此功能僅限管理員")
        return user

    def login_session(self, session, user):
        session.user_id = user["id"]
        token = secrets.token_hex(16)
        self.tokens[token] = user["id"]
        self.store.save()
        return {"user": self.store.public_user(user), "token": token}

    def _parse_slot(self, data):
        d = str(data.get("date", ""))
        table = str(data.get("table", "")).upper()
        t = str(data.get("time", ""))
        try:
            day = date.fromisoformat(d)
        except ValueError:
            raise ApiError("INVALID_INPUT", "日期格式錯誤")
        if table not in TABLES:
            raise ApiError("INVALID_INPUT", f"沒有 {table} 桌")
        if t not in TIME_SLOTS:
            raise ApiError("INVALID_INPUT", f"時段需為 {TIME_SLOTS[0]}~{TIME_SLOTS[-1]} 整點")
        if day < date.today():
            raise ApiError("INVALID_INPUT", "不能預約過去的日期")
        return d, table, t

    def _slot_busy(self, d, table, t):
        return (any(r["date"] == d and r["table"] == table and r["time"] == t for r in self.data["reservations"])
                or any(p.get("date") == d and p.get("table") == table and p.get("time") == t for p in self.data["lfg"]))

    def _check_slot(self, user, d, table, t):
        if any(r["userId"] == user["id"] and r["date"] == d and r["time"] == t for r in self.data["reservations"]):
            raise ApiError("DUPLICATE")
        if self._slot_busy(d, table, t):
            raise ApiError("SLOT_TAKEN", f"{d} {t} {table} 桌")

    def _add_reservation(self, user, d, table, t, party, note):
        r = {"id": self.store.new_id(), "userId": user["id"], "userName": user["name"],
             "date": d, "table": table, "time": t, "party_size": party,
             "note": note, "status": "已確認"}
        self.data["reservations"].append(r)
        return r

    # ---------------- 指令 (每個回傳 (結果, 資料是否有變更)) ----------------
    def do_ping(self, session, data):
        return {"pong": True, "serverTime": now_str()}, False

    def do_get_state(self, session, data):
        return self.public_state(), False

    def do_login(self, session, data):
        username = str(data.get("username", "")).strip()
        password = str(data.get("password", ""))
        user = next((u for u in self.data["users"] if u["username"] == username), None)
        if not user or not check_password(password, user["password"]):
            raise ApiError("AUTH_FAILED")
        return self.login_session(session, user), False

    def do_resume(self, session, data):
        """網頁重新整理或斷線重連時，用 token 恢復登入狀態"""
        uid = self.tokens.get(str(data.get("token", "")))
        user = self.store.user_by_id(uid) if uid else None
        if not user:
            raise ApiError("NOT_LOGGED_IN", "登入已過期，請重新登入")
        session.user_id = user["id"]
        return {"user": self.store.public_user(user)}, False

    def do_logout(self, session, data):
        token = str(data.get("token", ""))
        self.tokens.pop(token, None)
        session.user_id = None
        self.store.save()
        return {}, False

    def do_register(self, session, data):
        username = str(data.get("username", "")).strip()
        name = str(data.get("name", "")).strip()
        password = str(data.get("password", ""))
        if not re.fullmatch(r"[A-Za-z0-9_.\-]{3,20}", username) or not (1 <= len(name) <= 20) or len(password) < 3:
            raise ApiError("INVALID_INPUT", "帳號 3~20 個英數字、姓名 1~20 字、密碼至少 3 碼")
        if re.search(r"[<>&\"']", name):
            raise ApiError("INVALID_INPUT", "姓名不能包含 < > & \" ' 等符號")
        if any(u["username"] == username for u in self.data["users"]):
            raise ApiError("USER_EXISTS")
        user = {"id": self.store.new_id(), "username": username, "name": name, "role": "member",
                "password": hash_password(password), "xp": 0, "level": 1,
                "title": "桌遊新手", "preferences": ["派對"]}
        self.data["users"].append(user)
        return self.login_session(session, user), True

    def do_reserve(self, session, data):
        user = self.require_login(session)
        d, table, t = self._parse_slot(data)
        try:
            party = int(data.get("party_size", 0))
        except (TypeError, ValueError):
            raise ApiError("INVALID_INPUT", "人數格式錯誤")
        if party < 1:
            raise ApiError("INVALID_INPUT", "人數至少 1 人")
        cap = TABLES[table][1]
        if party > cap:
            raise ApiError("OVER_CAPACITY", f"{TABLES[table][0]} 最多 {cap} 人")
        self._check_slot(user, d, table, t)
        r = self._add_reservation(user, d, table, t, party, str(data.get("note", ""))[:100])
        return {"reservation": r}, True

    def do_cancel_reservation(self, session, data):
        user = self.require_login(session)
        rid = data.get("id")
        res = self.data["reservations"]
        r = next((x for x in res if x["id"] == rid), None)
        if not r:
            raise ApiError("NOT_FOUND")
        if r["userId"] != user["id"] and user["role"] != "admin":
            raise ApiError("FORBIDDEN", "只能取消自己的預約")
        res.remove(r)
        post = self._find_lfg(r.get("lfgId"))
        if post:                            # 揪團綁在這筆預約上 → 一起解散
            self._remove_lfg(post, f"桌位預約已取消，《{post['game']}》揪團解散", exclude=user["id"])
        return {"cancelled": rid}, True

    def do_my_reservations(self, session, data):
        user = self.require_login(session)
        mine = [r for r in self.data["reservations"] if r["userId"] == user["id"]]
        return {"reservations": mine}, False

    # ---------------- 揪團：發起 / 加入 / 退出 / 解散 ----------------
    def _find_lfg(self, pid):
        return next((p for p in self.data["lfg"] if p["id"] == pid), None) if pid else None

    def _get_lfg(self, pid):
        post = self._find_lfg(pid)
        if not post:
            raise ApiError("NOT_FOUND", "揪團不存在 (可能已解散)")
        return post

    def _remove_lfg(self, post, reason, exclude=None):
        self.data["lfg"].remove(post)
        for r in self.data["reservations"]:
            if r.get("lfgId") == post["id"]:
                r.pop("lfgId", None)        # 預約保留給主揪，只是不再是揪團
        self.data["chats"].pop(str(post["id"]), None)
        members = set(post.get("memberIds", []))
        if members - {exclude}:
            self.notify(members - {exclude}, reason, "warn")
        self.emit("chat_closed", {"lfgId": post["id"]}, users=members)
        log_sys("LFG", reason)

    def _chat_push(self, post, msg):
        msgs = self.data["chats"].setdefault(str(post["id"]), [])
        msgs.append(msg)
        del msgs[:-CHAT_KEEP]
        self.emit("chat", msg, users=set(post.get("memberIds", [])))   # 只送給同團成員

    def _chat_system(self, post, text):
        self._chat_push(post, {"id": time.time_ns(), "lfgId": post["id"], "system": True,
                               "ts": datetime.now().strftime("%H:%M:%S"), "text": text})

    def do_lfg_create(self, session, data):
        user = self.require_login(session)
        game = str(data.get("game", "")).strip()[:40]
        if not game:
            raise ApiError("INVALID_INPUT", "請輸入要玩的桌遊")
        try:
            maxp = int(data.get("maxPlayers", 0))
        except (TypeError, ValueError):
            raise ApiError("INVALID_INPUT", "人數上限格式錯誤")
        rid = data.get("reservationId")
        if rid:                              # 用自己的預約開團 (例如剛訂好的那張桌)
            r = next((x for x in self.data["reservations"] if x["id"] == rid), None)
            if not r:
                raise ApiError("NOT_FOUND", "找不到這筆預約")
            if r["userId"] != user["id"]:
                raise ApiError("FORBIDDEN", "只能用自己的預約開團")
            if r.get("lfgId"):
                raise ApiError("INVALID_INPUT", "這筆預約已經開過團了")
            d, table, t = r["date"], r["table"], r["time"]
        else:                                # 直接挑一張空桌開團
            d, table, t = self._parse_slot(data)
            self._check_slot(user, d, table, t)
            r = None
        cap = TABLES[table][1]
        if not 2 <= maxp <= cap:
            raise ApiError("OVER_CAPACITY", f"{TABLES[table][0]} 開團人數需介於 2~{cap} 人")
        if r is None:
            r = self._add_reservation(user, d, table, t, maxp, f"揪團：{game}")
        post = {"id": self.store.new_id(), "host": user["name"], "hostId": user["id"], "game": game,
                "maxPlayers": maxp, "currentPlayers": [user["name"]], "memberIds": [user["id"]],
                "date": d, "time": t, "table": table, "reservationId": r["id"],
                "note": str(data.get("note", "")).strip()[:60]}
        r["lfgId"] = post["id"]
        self.data["lfg"].append(post)
        self._chat_system(post, f"{user['name']} 開了這團《{game}》：{d} {t} {table} 桌，上限 {maxp} 人")
        log_sys("LFG", f"{user['name']} 發起揪團《{game}》{d} {t} {table} 桌 (1/{maxp})")
        return {"post": post}, True

    def do_lfg_join(self, session, data):
        user = self.require_login(session)
        post = self._get_lfg(data.get("id"))
        ids = post.setdefault("memberIds", [])
        if user["id"] in ids or user["name"] in post["currentPlayers"]:
            raise ApiError("LFG_JOINED")
        if len(post["currentPlayers"]) >= post["maxPlayers"]:
            raise ApiError("LFG_FULL")
        post["currentPlayers"].append(user["name"])
        ids.append(user["id"])
        n, m = len(post["currentPlayers"]), post["maxPlayers"]
        self._chat_system(post, f"{user['name']} 加入了 ({n}/{m})")
        if n >= m:                           # 滿團：通知所有成員
            text = f"🎉《{post['game']}》滿團了！{post['date']} {post['time']} 請準時到 {post['table']} 桌"
            self.notify(ids, text, "success")
            self._chat_system(post, text)
            log_sys("LFG", f"《{post['game']}》滿團 {n}/{m}，推送通知給 {len(ids)} 位成員")
        return {"post": post}, True

    def do_lfg_leave(self, session, data):
        user = self.require_login(session)
        post = self._get_lfg(data.get("id"))
        if post.get("hostId") == user["id"]:
            raise ApiError("FORBIDDEN", "主揪不能退出，可以改按「解散」")
        ids = post.setdefault("memberIds", [])
        if user["id"] not in ids and user["name"] not in post["currentPlayers"]:
            raise ApiError("NOT_FOUND", "你不在這個團裡")
        if user["id"] in ids:
            ids.remove(user["id"])
        if user["name"] in post["currentPlayers"]:
            post["currentPlayers"].remove(user["name"])
        self._chat_system(post, f"{user['name']} 退出了 ({len(post['currentPlayers'])}/{post['maxPlayers']})")
        return {"post": post}, True

    def do_lfg_disband(self, session, data):
        user = self.require_login(session)
        post = self._get_lfg(data.get("id"))
        is_host = post.get("hostId") == user["id"]
        if not is_host and user["role"] != "admin":
            raise ApiError("FORBIDDEN", "只有主揪可以解散")
        self._remove_lfg(post, f"《{post['game']}》揪團已被{'主揪' if is_host else '管理員'}解散", exclude=user["id"])
        return {"disbanded": post["id"]}, True

    # ---------------- 揪團聊天室 ----------------
    def do_chat_send(self, session, data):
        user = self.require_login(session)
        post = self._get_lfg(data.get("lfgId"))
        if user["id"] not in post.get("memberIds", []):
            raise ApiError("NOT_MEMBER")
        text = str(data.get("text", "")).strip()
        if not text:
            raise ApiError("INVALID_INPUT", "訊息不能是空白")
        if len(text) > CHAT_MAX_LEN:
            raise ApiError("INVALID_INPUT", f"訊息最多 {CHAT_MAX_LEN} 字")
        now, q = time.monotonic(), session.chat_times
        if len(q) == q.maxlen and now - q[0] < CHAT_BURST[1]:
            raise ApiError("TOO_FAST")
        q.append(now)
        msg = {"id": time.time_ns(), "lfgId": post["id"], "userId": user["id"], "name": user["name"],
               "ts": datetime.now().strftime("%H:%M:%S"), "text": text}
        self._chat_push(post, msg)
        conns = sum(1 for s in self.sessions if s.user_id in post["memberIds"])
        log_sys("CHAT", f"《{post['game']}》只轉送給同團成員 ({len(post['memberIds'])} 人 / {conns} 條連線)")
        return {"message": msg}, "save"

    def do_chat_history(self, session, data):
        user = self.require_login(session)
        post = self._get_lfg(data.get("lfgId"))
        if user["id"] not in post.get("memberIds", []) and user["role"] != "admin":
            raise ApiError("NOT_MEMBER")
        return {"lfgId": post["id"], "messages": self.data["chats"].get(str(post["id"]), [])}, False

    # ---------------- 後台 ----------------
    # ---------------- 桌遊借用 (共享資源：每一盒同時只能借給一個人) ----------------
    def _game(self, gid):
        try:
            gid = int(gid)
        except (TypeError, ValueError):
            raise ApiError("INVALID_INPUT", "gameId 需為數字")
        g = next((g for g in self.data["games"] if g["id"] == gid), None)
        if not g:
            raise ApiError("NOT_FOUND", "沒有這款桌遊")
        return g

    def _box(self, box_id):
        b = next((b for b in self.data["boxes"] if b["id"] == str(box_id)), None)
        if not b:
            raise ApiError("NOT_FOUND", "沒有這盒桌遊")
        return b

    def _boxes_of(self, gid):
        return [b for b in self.data["boxes"] if b["gameId"] == gid]

    def _holding(self, user, gid=None):
        return [b for b in self.data["boxes"] if b.get("loan") and b["loan"]["userId"] == user["id"]
                and (gid is None or b["gameId"] == gid)]

    def _free_box(self, gid):
        return next((b for b in self._boxes_of(gid) if b["status"] in LENDABLE and not b.get("loan")), None)

    def _lend(self, box, user):
        box["loan"] = {"userId": user["id"], "userName": user["name"], "since": now_str()[:5]}

    def _serve_queue(self, game):
        """有盒子空出來，就依排隊順序自動借給下一位，並推播通知他"""
        key = str(game["id"])
        q = self.data["queues"].get(key, [])
        lent = []
        while q:
            box = self._free_box(game["id"])
            if not box:
                break
            entry = q.pop(0)
            user = self.store.user_by_id(entry["userId"])
            if not user:
                continue
            self._lend(box, user)
            lent.append(user["name"])
            self.notify([user["id"]], f"🎲 輪到你了！《{game['name']}》#{box['boxNo']} 已借給你", "success")
            log_sys("GAME", f"自動借給排隊的 {user['name']}：《{game['name']}》#{box['boxNo']} (還有 {len(q)} 人排隊)")
        if not q:
            self.data["queues"].pop(key, None)
        return lent

    def _return_box(self, box, who):
        game = self._game(box["gameId"])
        box["loan"] = None
        log_sys("GAME", f"{who}《{game['name']}》#{box['boxNo']}")
        lent = self._serve_queue(game)
        return {"box": box, "nextBorrower": lent[0] if lent else None}

    def do_game_borrow(self, session, data):
        user = self.require_login(session)
        game = self._game(data.get("gameId"))
        if self._holding(user, game["id"]):
            raise ApiError("ALREADY_BORROWED", f"《{game['name']}》")
        if len(self._holding(user)) >= LOAN_LIMIT:
            raise ApiError("LOAN_LIMIT")
        lendable = [b for b in self._boxes_of(game["id"]) if b["status"] in LENDABLE]
        if not lendable:
            raise ApiError("GAME_UNAVAILABLE", f"《{game['name']}》")
        waiting = len(self.data["queues"].get(str(game["id"]), []))
        box = self._free_box(game["id"])
        if not box or waiting:             # 有人在排隊就不能插隊
            raise ApiError("GAME_IN_USE", f"《{game['name']}》目前 {waiting} 人排隊")
        self._lend(box, user)
        out = sum(1 for b in lendable if b.get("loan"))
        log_sys("GAME", f"{user['name']} 借走《{game['name']}》#{box['boxNo']} (可借 {len(lendable)} 盒，已借出 {out} 盒)")
        return {"box": box}, True

    def do_game_queue(self, session, data):
        user = self.require_login(session)
        game = self._game(data.get("gameId"))
        if self._holding(user, game["id"]):
            raise ApiError("ALREADY_BORROWED", f"《{game['name']}》")
        if not any(b["status"] in LENDABLE for b in self._boxes_of(game["id"])):
            raise ApiError("GAME_UNAVAILABLE", f"《{game['name']}》")
        q = self.data["queues"].get(str(game["id"]), [])
        if any(e["userId"] == user["id"] for e in q):
            raise ApiError("ALREADY_QUEUED")
        if not q and self._free_box(game["id"]):
            raise ApiError("INVALID_INPUT", "現在就有空的盒子，直接借就好")
        q.append({"userId": user["id"], "userName": user["name"], "since": now_str()[:5]})
        self.data["queues"][str(game["id"])] = q
        log_sys("GAME", f"{user['name']} 排隊等《{game['name']}》(第 {len(q)} 位)")
        return {"position": len(q)}, True

    def do_game_unqueue(self, session, data):
        user = self.require_login(session)
        game = self._game(data.get("gameId"))
        q = self.data["queues"].get(str(game["id"]), [])
        if not any(e["userId"] == user["id"] for e in q):
            raise ApiError("NOT_FOUND", "你沒有在排這款桌遊")
        q[:] = [e for e in q if e["userId"] != user["id"]]
        if not q:
            self.data["queues"].pop(str(game["id"]), None)
        log_sys("GAME", f"{user['name']} 取消排隊《{game['name']}》")
        return {}, True

    def do_game_return(self, session, data):
        user = self.require_login(session)
        box = self._box(data.get("boxId"))
        if not box.get("loan"):
            raise ApiError("INVALID_INPUT", "這盒桌遊沒有借出")
        if box["loan"]["userId"] != user["id"]:
            raise ApiError("FORBIDDEN", "只能歸還自己借的桌遊")
        return self._return_box(box, f"{user['name']} 歸還"), True

    # ---------------- 後台：桌遊清單與庫存 (店員改了，所有人立即看到) ----------------
    @staticmethod
    def _clean_text(value, field, max_len, required=False):
        text = str(value or "").strip()
        if required and not text:
            raise ApiError("INVALID_INPUT", f"{field}不能空白")
        if len(text) > max_len:
            raise ApiError("INVALID_INPUT", f"{field}最多 {max_len} 字")
        if re.search(r"[<>]", text):
            raise ApiError("INVALID_INPUT", f"{field}不能包含 < > 符號")
        return text

    def do_admin_box_update(self, session, data):
        self.require_admin(session)
        box = self._box(data.get("boxId"))
        try:
            health = int(data.get("health", box["health"]))
        except (TypeError, ValueError):
            raise ApiError("INVALID_INPUT", "健康值需為數字")
        status = str(data.get("status", box["status"]))
        if not 0 <= health <= 100 or status not in BOX_STATUSES:
            raise ApiError("INVALID_INPUT", f"健康值 0~100，狀態需為 {'、'.join(BOX_STATUSES)}")
        missing = self._clean_text(data.get("missingParts"), "缺件紀錄", 60) or "無"
        box.update(health=health, status=status, missingParts=missing)
        game = self._game(box["gameId"])
        tail = "" if status in LENDABLE else "，暫停借出"
        log_sys("GAME", f"店員更新《{game['name']}》#{box['boxNo']}：{status} {health}%，缺件：{missing}{tail}")
        self._serve_queue(game)            # 修好了就借給排隊的人
        return {"box": box}, True

    def do_admin_box_return(self, session, data):
        self.require_admin(session)
        box = self._box(data.get("boxId"))
        if not box.get("loan"):
            raise ApiError("INVALID_INPUT", "這盒桌遊沒有借出")
        holder = box["loan"]["userId"]
        game = self._game(box["gameId"])
        self.notify([holder], f"店員已收回你借的《{game['name']}》#{box['boxNo']}")
        return self._return_box(box, "店員收回"), True

    def do_admin_game_add(self, session, data):
        self.require_admin(session)
        name = self._clean_text(data.get("name"), "名稱", 40, required=True)
        category = self._clean_text(data.get("category"), "類別", 10, required=True)
        players = self._clean_text(data.get("players"), "人數", 20) or "2-4人"
        desc = self._clean_text(data.get("description"), "介紹", 300) or "暫無介紹"
        if any(g["name"] == name for g in self.data["games"]):
            raise ApiError("INVALID_INPUT", "已經有同名的桌遊")
        try:
            copies = int(data.get("copies", 1))
        except (TypeError, ValueError):
            copies = 0
        if not 1 <= copies <= 5:
            raise ApiError("INVALID_INPUT", "盒數需為 1~5")
        m = re.fullmatch(r"data:image/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)", str(data.get("imageData", "")))
        if not m:
            raise ApiError("INVALID_INPUT", "請上傳 PNG / JPG / WebP / GIF 圖片")
        try:
            raw = base64.b64decode(m.group(2), validate=True)
        except ValueError:
            raise ApiError("INVALID_INPUT", "圖片資料損毀")
        magic, ext = IMAGE_TYPES[m.group(1)]
        if not raw.startswith(magic):
            raise ApiError("INVALID_INPUT", "圖片格式和副檔名不符")
        if len(raw) > IMAGE_MAX:
            raise ApiError("INVALID_INPUT", f"圖片最大 {IMAGE_MAX // 1024} KB")
        gid = self.store.new_id()
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        with open(os.path.join(UPLOAD_DIR, f"game-{gid}.{ext}"), "wb") as f:
            f.write(raw)
        game = {"id": gid, "name": name, "category": category, "players": players,
                "image": f"images/uploads/game-{gid}.{ext}", "description": desc}
        self.data["games"].append(game)
        n = max((int(b["id"][4:]) for b in self.data["boxes"] if b["id"][4:].isdigit()), default=0)
        for i in range(copies):
            self.data["boxes"].append({"id": f"INV-{n + i + 1:03d}", "gameId": gid, "boxNo": f"{i + 1:02d}",
                                       "health": 100, "status": "良好", "missingParts": "無", "loan": None})
        log_sys("GAME", f"店員新增桌遊《{name}》({copies} 盒)，推播給所有 Client")
        return {"game": game}, True

    def do_admin_game_delete(self, session, data):
        self.require_admin(session)
        game = self._game(data.get("gameId"))
        if any(b.get("loan") for b in self._boxes_of(game["id"])):
            raise ApiError("INVALID_INPUT", "還有人借著這款桌遊，收回後才能下架")
        waiting = [e["userId"] for e in self.data["queues"].pop(str(game["id"]), [])]
        if waiting:
            self.notify(waiting, f"《{game['name']}》已下架，你的排隊已取消")
        self.data["games"].remove(game)
        self.data["boxes"] = [b for b in self.data["boxes"] if b["gameId"] != game["id"]]
        image = str(game.get("image", ""))
        if image.startswith("images/uploads/"):          # 後台上傳的圖片一起刪掉；內建圖片不動
            try:
                os.remove(os.path.join(UPLOAD_DIR, os.path.basename(image)))
            except OSError:
                pass
        log_sys("GAME", f"店員下架《{game['name']}》")
        return {}, True

    def do_monitor_subscribe(self, session, data):
        """投影用監控台：之後每一行日誌、線上 Client 清單都會即時推給這條連線"""
        self.require_admin(session)
        session.monitor = True
        return {"logs": list(HUB.recent), "clients": self.client_list(), "stats": self.stats_public(),
                "info": self.info, "state": self.public_state()}, False

    def do_admin_list_reservations(self, session, data):
        self.require_admin(session)
        return {"reservations": self.data["reservations"]}, False

    def do_admin_list_users(self, session, data):
        self.require_admin(session)
        return {"users": [self.store.public_user(u) for u in self.data["users"]]}, False

    def do_admin_kick_user(self, session, data):
        self.require_admin(session)
        u = self.store.user_by_id(data.get("id"))
        if not u:
            raise ApiError("NOT_FOUND")
        if u["role"] == "admin":
            raise ApiError("FORBIDDEN", "不能踢除管理員")
        for p in list(self.data["lfg"]):
            if p.get("hostId") == u["id"]:
                self._remove_lfg(p, f"主揪 {u['name']} 已被移除，《{p['game']}》揪團解散", exclude=u["id"])
            elif u["id"] in p.get("memberIds", []):
                p["memberIds"].remove(u["id"])
                if u["name"] in p["currentPlayers"]:
                    p["currentPlayers"].remove(u["name"])
        self.data["users"].remove(u)
        self.data["reservations"] = [r for r in self.data["reservations"] if r["userId"] != u["id"]]
        for q in self.data["queues"].values():
            q[:] = [e for e in q if e["userId"] != u["id"]]
        for b in self.data["boxes"]:
            if b.get("loan") and b["loan"]["userId"] == u["id"]:
                self._return_box(b, f"會員 {u['name']} 被移除，收回")
        for t, uid in list(self.tokens.items()):
            if uid == u["id"]:
                del self.tokens[t]
        kicked = [s for s in self.sessions if s.user_id == u["id"]]
        for s in kicked:
            s.user_id = None
        self.emit("kicked", {"text": "你的帳號已被管理員移除"}, users=kicked)
        return {"kicked": u["id"]}, True

    # ---------------- WebSocket 連線 (瀏覽器) ----------------
    async def ws_handler(self, ws):
        peer = "%s:%s" % ws.remote_address[:2]

        async def sender(obj):
            await ws.send(json.dumps(obj, ensure_ascii=False))

        session = Session("WS", peer, sender)
        self.sessions.add(session)
        log(peer, "WS", "++", f"WebSocket 連線建立 (目前 {len(self.sessions)} 個 Client)")
        try:
            await sender({"type": "event", "event": "welcome",
                          "data": {"message": "已連線到圈圈桌遊店 Server", "yourAddress": peer}})
            async for raw in ws:
                await self.handle_raw(session, raw)
        except websockets.ConnectionClosed:
            pass
        finally:
            self.sessions.discard(session)
            log(peer, "WS", "--", f"連線中斷 (剩 {len(self.sessions)} 個 Client)")

    # ---------------- 原始 TCP 連線 (CLI Client) ----------------
    async def tcp_handler(self, reader, writer):
        addr = writer.get_extra_info("peername")
        peer = "%s:%s" % addr[:2]

        async def sender(obj):
            writer.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))
            await writer.drain()

        session = Session("TCP", peer, sender)
        self.sessions.add(session)
        log(peer, "TCP", "++", f"TCP 連線建立 (目前 {len(self.sessions)} 個 Client)")
        try:
            await sender({"type": "event", "event": "welcome",
                          "data": {"message": "已連線到圈圈桌遊店 Server", "yourAddress": peer}})
            while True:
                line = await reader.readline()        # 以 '\n' 切出一則訊息
                if not line:                          # 收到 0 bytes = 對方關閉連線 (FIN)
                    break
                text = line.decode("utf-8", errors="replace").strip()
                if text:
                    await self.handle_raw(session, text)
        except (ConnectionResetError, asyncio.IncompleteReadError):
            pass                                      # Client 異常中斷 (RST)
        except ValueError:
            log(peer, "TCP", "<-", "單則訊息過長，關閉連線")
        finally:
            self.sessions.discard(session)
            log(peer, "TCP", "--", f"連線中斷 (剩 {len(self.sessions)} 個 Client)")
            writer.close()


# ---------------------------------------------------------------------------
# HTTP 靜態網頁 + QR Code (另開一條執行緒)
# ---------------------------------------------------------------------------
def make_qr_svg(text):
    if not qrcode:
        return None
    img = qrcode.make(text, image_factory=qrcode.image.svg.SvgPathImage, border=2)
    return img.to_string(encoding="unicode")


class WebHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".css": "text/css", ".html": "text/html",
                      ".svg": "image/svg+xml"}

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/qr.svg":
            return self.send_qr()
        if path in VENDOR and not os.path.exists(os.path.join(WEB_ROOT, path.lstrip("/"))):
            self.send_response(302)                   # 本機沒有 → 轉址到 CDN
            self.send_header("Location", VENDOR[path])
            self.end_headers()
            return
        super().do_GET()

    def send_qr(self):
        query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
        text = (query.get("u") or [""])[0]
        svg = make_qr_svg(text) if text.startswith(("http://", "https://")) and len(text) <= 200 else None
        if svg is None:
            self.send_error(404, "QR code unavailable (pip install qrcode)")
            return
        body = svg.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "image/svg+xml")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")   # 改了 JS 後重新整理就會拿到新版
        super().end_headers()

    def log_message(self, fmt, *args):
        path = urllib.parse.urlsplit(self.path).path
        if path in ("/", "/index.html", "/monitor.html"):
            peer = "%s:%s" % self.client_address[:2]
            log(peer, "WEB", "->", f"GET {path} (下載{'監控台' if 'monitor' in path else '網頁'})")


def start_http(host):
    handler = functools.partial(WebHandler, directory=WEB_ROOT)
    httpd = http.server.ThreadingHTTPServer((host, HTTP_PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def local_ips():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))       # UDP 不會真的送出封包，只是查本機對外 IP (放第一個)
        ips.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            if info[4][0] not in ips:
                ips.append(info[4][0])
    except OSError:
        pass
    ips = [ip for ip in ips if not ip.startswith("127.")]
    return ips or ["127.0.0.1"]


async def main(host):
    store = Store(DATA_FILE)
    ips = local_ips()
    server = Server(store, {"ips": ips, "host": host, "httpPort": HTTP_PORT,
                            "wsPort": WS_PORT, "tcpPort": TCP_PORT, "qr": qrcode is not None})
    HUB.loop = asyncio.get_running_loop()

    start_http(host)
    tcp_server = await asyncio.start_server(server.tcp_handler, host, TCP_PORT)

    # ping_interval：websockets 每 10 秒自動送 ping，10 秒沒回 pong 就關閉 (清掉拔網路後殘留的連線)
    async with serve(server.ws_handler, host, WS_PORT, ping_interval=10, ping_timeout=10):
        print("=" * 64)
        print(" 圈圈桌遊店 Server 已啟動 (Final Project 版)")
        print(f" 監聽位址 {host}  |  HTTP {HTTP_PORT}  |  WebSocket {WS_PORT}  |  TCP {TCP_PORT}")
        print(" 其他電腦 / 手機請連：")
        for ip in ips:
            print(f"   網頁  ->  http://{ip}:{HTTP_PORT}")
            print(f"   CLI   ->  python cli_client.py --host {ip}")
        print(f" 投影監控台 (QR Code、日誌) -> http://127.0.0.1:{HTTP_PORT}/monitor.html")
        if not qrcode:
            print(" (未安裝 qrcode 套件，監控台不會顯示 QR Code：pip install qrcode)")
        print(" 按 Ctrl+C 關閉 Server")
        print("=" * 64, flush=True)
        monitor_task = asyncio.create_task(server.monitor_loop())
        async with tcp_server:
            await asyncio.Future()   # 永遠執行
        monitor_task.cancel()


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="圈圈桌遊店 Server")
    ap.add_argument("--host", default="0.0.0.0", help="監聽的 IP，預設 0.0.0.0 (所有網卡)")
    ap.add_argument("--reset", action="store_true", help="清除 data.json，回到預設資料")
    args = ap.parse_args()
    if args.reset and os.path.exists(DATA_FILE):
        os.remove(DATA_FILE)
        print("已清除 data.json")
    try:
        asyncio.run(main(args.host))
    except KeyboardInterrupt:
        print("\nServer 已關閉")
    except OSError as e:
        if e.errno in (98, 10048):
            print(f"\n✘ Port 已被占用：{e}\n  可能已經有一個 Server 在執行，請先關掉它 (或關掉占用 8000/8765/9000 的程式)")
        else:
            raise
