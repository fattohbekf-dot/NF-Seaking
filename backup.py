"""
NF CEFR — ma'lumotlar bazasini Telegram orqali zaxiralash va tiklash.

Render bepul tarifida disk har qayta ishga tushganda o'chadi. Bu modul:
  * bazani (foydalanuvchilar, sessiyalar, premium, to'lovlar) admin Telegram chatiga
    BITTA fayl sifatida yuboradi va uni "pin" qiladi (har safar o'sha xabar yangilanadi);
  * server qayta ishga tushganda baza yo'q bo'lsa, shu fayldan avtomatik tiklaydi.
Uchun kerak: TELEGRAM_BOT_TOKEN va TELEGRAM_ADMIN_CHAT_ID (Render Environment'da).
"""
import os
import json
import time
import uuid
import shutil
import sqlite3
import tempfile
import threading
import urllib.request

from config import get_settings
import db

API = "https://api.telegram.org"
BACKUP_PREFIX = "nf_backup"
MAX_DB_BYTES = 19 * 1024 * 1024   # Telegram getFile limiti 20 MB

_lock = threading.Lock()
_wake = threading.Event()
_block_backup = False
_last_sig = None
_last_ts = 0.0


def _log(*a):
    print("[backup]", *a, flush=True)


def _creds():
    s = get_settings()
    return s.get("TELEGRAM_BOT_TOKEN", "").strip(), s.get("TELEGRAM_ADMIN_CHAT_ID", "").strip()


def _call(token, method, payload=None, timeout=30):
    req = urllib.request.Request(
        f"{API}/bot{token}/{method}",
        data=json.dumps(payload or {}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:
        return {"ok": False, "error": str(e)}


def _post_multipart(token, method, fields, file_field, file_name, file_bytes, timeout=90):
    boundary = uuid.uuid4().hex
    body = b""
    for k, v in fields.items():
        body += (f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n').encode("utf-8")
    body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="{file_field}"; filename="{file_name}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode("utf-8") + file_bytes + b"\r\n"
    body += f"--{boundary}--\r\n".encode("utf-8")
    req = urllib.request.Request(
        f"{API}/bot{token}/{method}",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:
        return {"ok": False, "error": str(e)}


def _pinned_backup(token, chat):
    """Admin chatdagi pin qilingan zaxira xabarini qaytaradi: (status, message dict | None).
    status: 'ok' (API javob berdi) yoki 'error' (API ishlamadi)."""
    r = _call(token, "getChat", {"chat_id": chat})
    if not r or not r.get("ok"):
        return "error", None
    pm = (r.get("result") or {}).get("pinned_message")
    if pm and (pm.get("document") or {}).get("file_name", "").startswith(BACKUP_PREFIX):
        return "ok", pm
    return "ok", None


def _db_has_users(path):
    if not os.path.exists(path) or os.path.getsize(path) == 0:
        return False
    try:
        c = sqlite3.connect(path)
        n = c.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        c.close()
        return n > 0
    except Exception:
        return False


def _valid_backup(path):
    try:
        c = sqlite3.connect(path)
        ok = c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        c.execute("SELECT COUNT(*) FROM users").fetchone()
        c.close()
        return ok
    except Exception:
        return False


# ----------------------------------------------------------------- RESTORE
def restore_if_missing():
    """Server ishga tushishidan OLDIN chaqiriladi (db.init_db() dan oldin)."""
    global _block_backup
    if _db_has_users(db.DB_PATH):
        return
    token, chat = _creds()
    if not token or not chat:
        _log("token yoki admin chat ID yo'q — tiklash o'tkazib yuborildi")
        return

    status, pm = "error", None
    for attempt in range(4):
        status, pm = _pinned_backup(token, chat)
        if status == "ok":
            break
        time.sleep(3)
    if status == "error":
        _block_backup = True   # mavjud zaxirani bo'sh baza bilan ustiga yozib yubormaslik uchun
        _log("Telegram API javob bermadi — himoya: zaxira yozish vaqtincha o'chirildi")
        return
    if not pm:
        _log("Zaxira topilmadi (birinchi ishga tushish) — bo'sh baza bilan davom etiladi")
        return

    f = _call(token, "getFile", {"file_id": pm["document"]["file_id"]})
    if not f.get("ok"):
        _block_backup = True
        _log("getFile xato — himoya yoqildi:", f.get("error") or f)
        return
    tmp = os.path.join(tempfile.gettempdir(), "nf_restore.db")
    try:
        with urllib.request.urlopen(f"{API}/file/bot{token}/{f['result']['file_path']}", timeout=60) as r, open(tmp, "wb") as out:
            shutil.copyfileobj(r, out)
    except Exception as e:
        _block_backup = True
        _log("Yuklab olishda xato — himoya yoqildi:", e)
        return
    if not _valid_backup(tmp):
        _block_backup = True
        _log("Zaxira fayli buzilgan — himoya yoqildi")
        return
    for ext in ("", "-wal", "-shm"):
        try:
            os.remove(db.DB_PATH + ext)
        except OSError:
            pass
    shutil.copyfile(tmp, db.DB_PATH)
    _log("Baza Telegram zaxirasidan tiklandi ✔")


# ------------------------------------------------------------------ BACKUP
def _sig():
    sig = []
    for ext in ("", "-wal"):
        p = db.DB_PATH + ext
        sig.append((os.path.getmtime(p), os.path.getsize(p)) if os.path.exists(p) else None)
    return tuple(sig)


def backup_now(reason=""):
    global _last_sig, _last_ts
    if _block_backup:
        return False
    token, chat = _creds()
    if not token or not chat or not os.path.exists(db.DB_PATH):
        return False
    if not _db_has_users(db.DB_PATH):
        return False   # bo'sh bazani hech qachon zaxira qilmaymiz
    with _lock:
        snap = os.path.join(tempfile.gettempdir(), "nf_snapshot.db")
        try:
            if os.path.exists(snap):
                os.remove(snap)
            src = sqlite3.connect(db.DB_PATH)
            dst = sqlite3.connect(snap)
            src.backup(dst)
            dst.close()
            src.close()
            size = os.path.getsize(snap)
            if size > MAX_DB_BYTES:
                _log("Baza 19 MB dan oshdi — zaxira yuborilmadi")
                return False
            with open(snap, "rb") as f:
                data = f.read()
        except Exception as e:
            _log("Snapshot xato:", e)
            return False

        name = f"{BACKUP_PREFIX}_{time.strftime('%Y%m%d_%H%M', time.gmtime())}.db"
        caption = "🗄 NF CEFR baza zaxirasi (o'chirmang, avtomatik yangilanadi)"
        status, pm = _pinned_backup(token, chat)
        ok = False
        if pm:
            media = json.dumps({"type": "document", "media": "attach://file", "caption": caption})
            r = _post_multipart(
                token, "editMessageMedia",
                {"chat_id": chat, "message_id": pm["message_id"], "media": media},
                "file", name, data,
            )
            ok = bool(r.get("ok"))
            if not ok and "not modified" in str(r).lower():
                ok = True
        if not ok:
            r = _post_multipart(
                token, "sendDocument",
                {"chat_id": chat, "caption": caption, "disable_notification": "true"},
                "document", name, data,
            )
            if r.get("ok"):
                mid = r["result"]["message_id"]
                _call(token, "pinChatMessage", {"chat_id": chat, "message_id": mid, "disable_notification": True})
                if pm:
                    _call(token, "deleteMessage", {"chat_id": chat, "message_id": pm["message_id"]})
                ok = True
            else:
                _log("Zaxira yuborilmadi:", r.get("error") or r)
        if ok:
            _last_sig = _sig()
            _last_ts = time.time()
            _log(f"zaxira yangilandi ({size // 1024} KB) {reason}")
        return ok


def request_backup():
    """Muhim o'zgarishdan keyin chaqiriladi (qisqa kutishdan so'ng zaxira qiladi)."""
    _wake.set()


def _worker():
    global _last_sig
    time.sleep(20)
    _last_sig = _sig()
    last_periodic = time.time()
    while True:
        triggered = _wake.wait(timeout=60)
        if triggered:
            _wake.clear()
            time.sleep(15)       # ketma-ket o'zgarishlarni birlashtirish
            backup_now("(o'zgarish)")
        elif time.time() - last_periodic > 300:
            last_periodic = time.time()
            if _sig() != _last_sig:
                backup_now("(davriy)")


def start():
    db.ON_CHANGE = request_backup
    threading.Thread(target=_worker, daemon=True, name="NF-CEFR-Backup").start()
    _log("zaxira xizmati ishga tushdi")
