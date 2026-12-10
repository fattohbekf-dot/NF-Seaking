import os
import json
import time
import uuid
import threading
import urllib.request
from config import get_settings, save_settings, BRAND_NAME, CARD_NUMBER, CARD_HOLDER, PREMIUM_PRICE_UZS
import db


class TelegramBotWorker:
    def __init__(self):
        self._stop = False
        self._offset = 0
        self._thread = None
        self._menu_set_for_url = None

    def start(self):
        if self._thread and self._thread.is_alive():
            return
        self._thread = threading.Thread(target=self._run_loop, daemon=True, name="NF-CEFR-TelegramBot")
        self._thread.start()

    def _api_call(self, method: str, payload: dict = None, timeout: int = 30):
        settings = get_settings()
        token = settings.get("TELEGRAM_BOT_TOKEN", "").strip()
        if not token:
            return None
        url = f"https://api.telegram.org/bot{token}/{method}"
        data = json.dumps(payload or {}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception:
            return None

    def _get_webapp_url(self) -> str:
        s = get_settings()
        u = (s.get("WEBAPP_URL") or s.get("SITE_URL") or "").strip()
        if u.startswith("https://"):
            return u
        return ""

    def _ensure_menu_button(self):
        webapp_url = self._get_webapp_url()
        if webapp_url and webapp_url != self._menu_set_for_url:
            res = self._api_call("setChatMenuButton", {
                "menu_button": {
                    "type": "web_app",
                    "text": "Открыть",
                    "web_app": {"url": webapp_url}
                }
            })
            if res and res.get("ok"):
                self._menu_set_for_url = webapp_url

    def _send_photo_file(self, chat_id: str, photo_path: str, caption: str, reply_markup: dict = None):
        settings = get_settings()
        token = settings.get("TELEGRAM_BOT_TOKEN", "").strip()
        if not token or not os.path.exists(photo_path):
            return None
        boundary = "----NFCEFRBoundary" + uuid.uuid4().hex
        parts = []

        def add_field(name, val):
            parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{val}\r\n".encode("utf-8"))

        add_field("chat_id", str(chat_id))
        add_field("caption", caption)
        add_field("parse_mode", "HTML")
        if reply_markup:
            add_field("reply_markup", json.dumps(reply_markup))

        fname = os.path.basename(photo_path)
        with open(photo_path, "rb") as f:
            file_bytes = f.read()
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"{fname}\"\r\nContent-Type: image/png\r\n\r\n".encode("utf-8")
            + file_bytes
            + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode("utf-8"))
        body = b"".join(parts)
        url = f"https://api.telegram.org/bot{token}/sendPhoto"
        req = urllib.request.Request(
            url,
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception:
            return None

    def send_payment_notification(self, payment: dict, user: dict) -> tuple[bool, str]:
        settings = get_settings()
        token = settings.get("TELEGRAM_BOT_TOKEN", "").strip()
        admin_chat = settings.get("TELEGRAM_ADMIN_CHAT_ID", "").strip()
        if not token or not admin_chat:
            return False, "Bot config pending"

        text = (
            f"💳 <b>{BRAND_NAME} — YANGI PREMIUM TO'LOV</b>\n\n"
            f"🆔 <b>To'lov ID:</b> <code>{payment['id']}</code>\n"
            f"👤 <b>Foydalanuvchi:</b> {user['name']}\n"
            f"📧 <b>Account:</b> {user['email']}\n"
            f"💰 <b>Summa:</b> {PREMIUM_PRICE_UZS:,} so'm (oyiga · barcha 4 ta bo'lim)\n"
            f"🏦 <b>Usul:</b> {payment['method'].upper()}\n"
            f"💳 <b>Karta:</b> <code>{CARD_NUMBER}</code> ({CARD_HOLDER})\n"
            f"🔢 <b>Oxirgi 4 raqam:</b> {payment.get('sender_card_last4') or '—'}\n"
            f"📝 <b>Izoh:</b> {payment.get('receipt_note') or '—'}\n\n"
            f"⏳ <i>Holat: Jarayonda (Tasdiqlash kutilmoqda)</i>"
        )
        keyboard = {
            "inline_keyboard": [
                [
                    {"text": "✅ Подтвердить (Premium ochish)", "callback_data": f"approve:{payment['id']}"},
                    {"text": "❌ Rad etish", "callback_data": f"reject:{payment['id']}"},
                ]
            ]
        }
        receipt_path = payment.get("receipt_image_path", "")
        res = None
        if receipt_path and os.path.exists(receipt_path):
            res = self._send_photo_file(admin_chat, receipt_path, text, keyboard)
        if not res or not res.get("ok"):
            res = self._api_call("sendMessage", {
                "chat_id": admin_chat,
                "text": text,
                "parse_mode": "HTML",
                "reply_markup": keyboard,
            })
        if res and res.get("ok"):
            msg_id = res["result"]["message_id"]
            db.update_payment_tg_msg(payment["id"], str(msg_id))
            return True, str(msg_id)
        return False, "Telegram API error"

    def _handle_update(self, upd: dict):
        settings = get_settings()
        admin_chat = settings.get("TELEGRAM_ADMIN_CHAT_ID", "").strip()
        webapp_url = self._get_webapp_url()

        if "message" in upd:
            msg = upd["message"]
            chat_id = str(msg["chat"]["id"])
            text = (msg.get("text") or "").strip()
            if text.startswith("/start"):
                # Auto-bind first admin if not set
                is_admin = (not admin_chat) or (chat_id == admin_chat)
                if not admin_chat:
                    save_settings({"TELEGRAM_ADMIN_CHAT_ID": chat_id})
                    admin_chat = chat_id

                payload = {
                    "chat_id": chat_id,
                    "parse_mode": "HTML",
                    "text": (
                        f"🎓 <b>{BRAND_NAME} — CEFR Multilevel Platforma</b>\n\n"
                        f"Speaking, Listening, Reading, Writing va Full Mock imtihonlarni to'g'ridan-to'g'ri Telegram ichida topshiring!\n\n"
                        + (f"🔑 <i>Sizning Chat ID:</i> <code>{chat_id}</code>\n" if is_admin else "")
                        + ("" if webapp_url else "ℹ️ <i>Mini App tugmasi uchun .env fayliga HTTPS WEBAPP_URL kiriting.</i>")
                    ),
                }
                if webapp_url:
                    payload["reply_markup"] = {
                        "inline_keyboard": [
                            [{"text": "🚀 Открыть (NF CEFR)", "web_app": {"url": webapp_url}}]
                        ]
                    }
                self._api_call("sendMessage", payload)

            elif text.startswith("/pending"):
                if admin_chat and chat_id != admin_chat:
                    return
                pendings = db.get_pending_payments()
                if not pendings:
                    self._api_call("sendMessage", {"chat_id": chat_id, "text": "✅ Kutilayotgan to'lovlar yo'q."})
                    return
                for p in pendings[:10]:
                    kb = {"inline_keyboard": [[
                        {"text": "✅ Подтвердить", "callback_data": f"approve:{p['id']}"},
                        {"text": "❌ Rad etish", "callback_data": f"reject:{p['id']}"},
                    ]]}
                    self._api_call("sendMessage", {
                        "chat_id": chat_id,
                        "parse_mode": "HTML",
                        "text": f"⏳ <b>{p['id']}</b>\n👤 {p['user_name']} ({p['user_email']})\n💰 {p['amount_uzs']:,} so'm · {p['method'].upper()}",
                        "reply_markup": kb,
                    })

            elif text.startswith("/stats"):
                if admin_chat and chat_id != admin_chat:
                    return
                s = db.get_stats()
                self._api_call("sendMessage", {
                    "chat_id": chat_id,
                    "parse_mode": "HTML",
                    "text": (
                        f"📊 <b>{BRAND_NAME} Statistika</b>\n"
                        f"👥 Foydalanuvchilar: {s['totalUsers']}\n"
                        f"💎 Premium: {s['premiumUsers']}\n"
                        f"⏳ Jarayondagi to'lovlar: {s['pendingPayments']}\n"
                        f"✅ Tasdiqlangan to'lovlar: {s['approvedPayments']}\n"
                        f"📝 Topshirilgan testlar: {s['totalAttempts']}"
                    )
                })

        elif "callback_query" in upd:
            cq = upd["callback_query"]
            cq_id = cq["id"]
            from_chat = str(cq["message"]["chat"]["id"])
            msg_id = cq["message"]["message_id"]
            data = cq.get("data", "")

            if admin_chat and from_chat != admin_chat:
                self._api_call("answerCallbackQuery", {"callback_query_id": cq_id, "text": "Ruxsat yo'q!", "show_alert": True})
                return

            if ":" in data:
                action, pay_id = data.split(":", 1)
                if action == "approve":
                    updated = db.approve_payment(pay_id)
                    if updated:
                        self._api_call("answerCallbackQuery", {"callback_query_id": cq_id, "text": "✅ Tasdiqlandi! Premium ochildi."})
                        done_text = (
                            f"✅ <b>TASDIQLANDI (ПОДТВЕРЖДЕНО)</b>\n"
                            f"🆔 {updated['id']}\n"
                            f"👤 {updated['user_name']} ({updated['user_email']})\n"
                            f"💎 <b>{BRAND_NAME} Premium (30 kun · Reading, Speaking, Listening, Writing) ochildi!</b>"
                        )
                        if "caption" in cq["message"]:
                            self._api_call("editMessageCaption", {"chat_id": from_chat, "message_id": msg_id, "caption": done_text, "parse_mode": "HTML"})
                        else:
                            self._api_call("editMessageText", {"chat_id": from_chat, "message_id": msg_id, "text": done_text, "parse_mode": "HTML"})
                    else:
                        self._api_call("answerCallbackQuery", {"callback_query_id": cq_id, "text": "To'lov topilmadi"})
                elif action == "reject":
                    updated = db.reject_payment(pay_id)
                    if updated:
                        self._api_call("answerCallbackQuery", {"callback_query_id": cq_id, "text": "❌ Rad etildi."})
                        rej_text = f"❌ <b>RAD ETILDI</b>\n🆔 {updated['id']}\n👤 {updated['user_name']}"
                        if "caption" in cq["message"]:
                            self._api_call("editMessageCaption", {"chat_id": from_chat, "message_id": msg_id, "caption": rej_text, "parse_mode": "HTML"})
                        else:
                            self._api_call("editMessageText", {"chat_id": from_chat, "message_id": msg_id, "text": rej_text, "parse_mode": "HTML"})

    def _run_loop(self):
        while not self._stop:
            settings = get_settings()
            token = settings.get("TELEGRAM_BOT_TOKEN", "").strip()
            if not token:
                time.sleep(3)
                continue
            self._ensure_menu_button()
            res = self._api_call("getUpdates", {"offset": self._offset, "timeout": 20}, timeout=25)
            if res and res.get("ok"):
                for upd in res.get("result", []):
                    self._offset = max(self._offset, upd["update_id"] + 1)
                    try:
                        self._handle_update(upd)
                    except Exception:
                        pass
            else:
                time.sleep(3)


bot_worker = TelegramBotWorker()
