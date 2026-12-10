import os
import re
import json
import hmac
import hashlib
import time
import uuid
import base64
import mimetypes
import urllib.request
import urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

import config
import db
import ai_engine
from telegram_bot import bot_worker
import backup


def load_all_exams():
    def read_json(name):
        p = os.path.join(config.DATA_DIR, name)
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)

    scoring = read_json("scoring.json")
    speaking = read_json("speaking.json")
    listening = read_json("listening.json")
    reading = read_json("reading.json")
    writing = read_json("writing.json")
    extra = read_json("extra_drills.json")

    listening_tests = listening["tests"] + extra.get("listeningExtra", [])
    reading_tests = reading["tests"] + extra.get("readingExtra", [])

    full_mocks = []
    for i in range(5):
        sp = speaking["tests"][i]
        li = listening["tests"][i]
        re_t = reading["tests"][i]
        wr = writing["tests"][i]
        full_mocks.append({
            "id": f"full-{i+1}",
            "number": i + 1,
            "title": f"Full Multilevel Mock #{i+1}",
            "subtitle": f"Listening #{i+1} · Reading #{i+1} · Writing #{i+1} · Speaking #{i+1}",
            "durationMin": 170,
            "difficulty": 5 if i >= 3 else 4,
            "listeningId": li["id"],
            "readingId": re_t["id"],
            "writingId": wr["id"],
            "speakingId": sp["id"],
        })

    return {
        "scoring": scoring,
        "speaking": speaking["tests"],
        "listening": listening_tests,
        "reading": reading_tests,
        "writing": writing["tests"],
        "fullMocks": full_mocks,
        "vocabCards": extra.get("vocabCards", []),
    }


def _norm_answer(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").strip().lower())


def grade_test(module: str, test_id: str, user_answers: dict, part_filter: str = "full"):
    exams = load_all_exams()
    scoring = exams["scoring"]
    answer_key = {}
    title = test_id

    if module == "listening":
        t = next((x for x in exams["listening"] if x["id"] == test_id), None)
        if not t:
            return None
        title = t["title"]
        parts = t["parts"]
        if part_filter in ("full", "part1") and "part1" in parts:
            for q in parts["part1"]["questions"]:
                answer_key[str(q["num"])] = q["answer"]
        if part_filter in ("full", "part2") and "part2" in parts:
            for k, v in parts["part2"]["answers"].items():
                answer_key[str(k)] = v
        if part_filter in ("full", "part3") and "part3" in parts:
            for q in parts["part3"]["questions"]:
                answer_key[str(q["num"])] = q["answer"]
        if part_filter in ("full", "part4") and "part4" in parts:
            for q in parts["part4"]["questions"]:
                answer_key[str(q["num"])] = q["answer"]
        if part_filter in ("full", "part5") and "part5" in parts:
            for ex in parts["part5"]["extracts"]:
                for q in ex["questions"]:
                    answer_key[str(q["num"])] = q["answer"]
        if part_filter in ("full", "part6") and "part6" in parts:
            for k, v in parts["part6"]["answers"].items():
                answer_key[str(k)] = v

    elif module == "reading":
        t = next((x for x in exams["reading"] if x["id"] == test_id), None)
        if not t:
            return None
        title = t["title"]
        parts = t["parts"]
        if part_filter in ("full", "part1") and "part1" in parts:
            for k, v in parts["part1"]["answers"].items():
                answer_key[str(k)] = v
        if part_filter in ("full", "part2") and "part2" in parts:
            for it in parts["part2"]["items"]:
                answer_key[str(it["num"])] = it["answer"]
        if part_filter in ("full", "part3") and "part3" in parts:
            for p in parts["part3"]["paragraphs"]:
                answer_key[str(p["num"])] = p["answer"]
        if part_filter in ("full", "part4") and "part4" in parts:
            for q in parts["part4"].get("mcqs", []):
                answer_key[str(q["num"])] = q["answer"]
            for q in parts["part4"].get("tfni", []):
                answer_key[str(q["num"])] = q["answer"]
        if part_filter in ("full", "part5") and "part5" in parts:
            for k, v in parts["part5"].get("gapAnswers", {}).items():
                answer_key[str(k)] = v
            for q in parts["part5"].get("mcqs", []):
                answer_key[str(q["num"])] = q["answer"]
    else:
        return None

    correct_count = 0
    breakdown = {}
    for qnum, accepted in answer_key.items():
        uval = _norm_answer(str(user_answers.get(str(qnum), "")))
        acc_list = [_norm_answer(a) for a in (accepted if isinstance(accepted, list) else [accepted])]
        ok = uval != "" and uval in acc_list
        if ok:
            correct_count += 1
        breakdown[qnum] = {
            "user": user_answers.get(str(qnum), ""),
            "accepted": accepted if isinstance(accepted, list) else [accepted],
            "correct": ok,
        }

    total_q = len(answer_key)
    scaled_raw = round((correct_count / max(1, total_q)) * 35)
    table = scoring["listening"] if module == "listening" else scoring["reading"]
    multi_score = table.get(str(scaled_raw), 0) if total_q > 0 else 0
    cefr = "A2"
    for band in scoring["cefrBands"]:
        if band["min"] <= multi_score <= band["max"]:
            cefr = band["level"]
            break

    return {
        "title": title,
        "rawScore": correct_count,
        "maxScore": total_q,
        "multilevelScore": multi_score,
        "cefrLevel": cefr,
        "breakdown": breakdown,
        "answerKey": answer_key,
    }


def _verify_google_id_token(id_token: str, expected_client_id: str):
    url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(id_token)
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=10) as resp:
        info = json.loads(resp.read().decode("utf-8"))
    if expected_client_id and info.get("aud") != expected_client_id:
        raise ValueError("Google Client ID mos kelmadi")
    if not info.get("sub") or not info.get("email"):
        raise ValueError("Google hisob ma'lumotlari to'liq emas")
    return {
        "sub": info["sub"],
        "email": info["email"],
        "name": info.get("name") or info["email"].split("@")[0],
        "avatar": info.get("picture", ""),
    }


def _verify_google_access_token(access_token: str):
    req = urllib.request.Request(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        headers={"Authorization": "Bearer " + access_token},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        info = json.loads(resp.read().decode("utf-8"))
    if not info.get("sub") or not info.get("email"):
        raise ValueError("Google hisob ma'lumotlari topilmadi")
    return {
        "sub": info["sub"],
        "email": info["email"],
        "name": info.get("name") or info["email"].split("@")[0],
        "avatar": info.get("picture", ""),
    }


def _verify_telegram_webapp_init_data(init_data: str, bot_token: str):
    pairs = urllib.parse.parse_qsl(init_data, keep_blank_values=True)
    data = dict(pairs)
    tg_hash = data.pop("hash", "")
    user_raw = data.get("user", "")
    if not user_raw:
        raise ValueError("Telegram user ma'lumoti topilmadi")

    if bot_token and tg_hash:
        check_string = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
        secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
        calc_hash = hmac.new(secret_key, check_string.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(calc_hash, tg_hash):
            raise ValueError("Telegram WebApp imzosi noto'g'ri")

    tg_user = json.loads(user_raw)
    tg_id = str(tg_user.get("id", ""))
    if not tg_id:
        raise ValueError("Telegram ID topilmadi")
    full_name = " ".join(x for x in [tg_user.get("first_name", ""), tg_user.get("last_name", "")] if x).strip()
    username = tg_user.get("username", "")
    email = f"tg_{tg_id}@telegram.user" if not username else f"@{username}"
    return {
        "sub": "tg_" + tg_id,
        "email": email,
        "name": full_name or username or "Telegram User",
        "avatar": tg_user.get("photo_url", ""),
    }


class NFCEFRHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print(f"[{self.address_string()}] {fmt % args}")

    def _base_url(self) -> str:
        s = config.get_settings()
        configured = (s.get("SITE_URL") or "").strip().rstrip("/")
        if configured:
            return configured
        proto = self.headers.get("X-Forwarded-Proto", "http").split(",")[0].strip()
        host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or f"localhost:{s.get('PORT', '8080')}"
        return f"{proto}://{host}".rstrip("/")

    def _send_json(self, code: int, data: dict):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_text(self, code: int, text: str, ctype: str = "text/plain; charset=utf-8", no_store: bool = False):
        body = text.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        if no_store:
            self.send_header("Cache-Control", "no-store, must-revalidate")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self, max_bytes: int = 25 * 1024 * 1024):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        if length > max_bytes:
            raise ValueError("Payload too large")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _get_auth_user(self):
        auth = self.headers.get("Authorization", "")
        token = ""
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
        if not token:
            cookie = self.headers.get("Cookie", "")
            for part in cookie.split(";"):
                if "=" in part:
                    k, v = part.strip().split("=", 1)
                    if k == "nf_token":
                        token = v
                        break
        return db.get_user_by_token(token), token

    def _serve_file_with_range(self, file_path: str):
        if not os.path.isfile(file_path):
            self._send_json(404, {"error": "File not found"})
            return
        size = os.path.getsize(file_path)
        ctype, _ = mimetypes.guess_type(file_path)
        if file_path.endswith(".webm"):
            ctype = "audio/webm"
        elif file_path.endswith(".mp3"):
            ctype = "audio/mpeg"
        elif not ctype:
            ctype = "application/octet-stream"

        range_hdr = self.headers.get("Range")
        if range_hdr and range_hdr.startswith("bytes="):
            try:
                spec = range_hdr.replace("bytes=", "").split(",")[0].strip()
                start_s, end_s = spec.split("-", 1)
                start = int(start_s) if start_s else 0
                end = int(end_s) if end_s else size - 1
                start = max(0, min(start, size - 1))
                end = max(start, min(end, size - 1))
                length = end - start + 1
                self.send_response(206)
                self.send_header("Content-Type", ctype)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
                self.send_header("Content-Length", str(length))
                self.end_headers()
                with open(file_path, "rb") as f:
                    f.seek(start)
                    rem = length
                    while rem > 0:
                        chunk = f.read(min(65536, rem))
                        if not chunk:
                            break
                        try:
                            self.wfile.write(chunk)
                        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                            return
                        rem -= len(chunk)
                return
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                return
            except Exception:
                pass

        try:
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(size))
            if file_path.endswith((".png", ".jpg", ".mp3")):
                self.send_header("Cache-Control", "public, max-age=3600")
            elif file_path.endswith((".js", ".css", ".html")):
                self.send_header("Cache-Control", "no-cache, must-revalidate")
            self.end_headers()
            with open(file_path, "rb") as f:
                while True:
                    chunk = f.read(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            return

    def _serve_index_html(self):
        idx_path = os.path.join(config.PUBLIC_DIR, "index.html")
        with open(idx_path, "r", encoding="utf-8") as f:
            html = f.read()
        gv = config.get_settings().get("GOOGLE_SITE_VERIFICATION", "").strip()
        meta_tag = f'<meta name="google-site-verification" content="{gv}" />' if gv else ""
        base_url = self._base_url()
        html = html.replace("<!--GOOGLE_SITE_VERIFICATION-->", meta_tag)
        html = html.replace("<!--CANONICAL_URL-->", base_url + "/")
        self._send_text(200, html, "text/html; charset=utf-8", no_store=True)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/robots.txt":
            base_url = self._base_url()
            self._send_text(200, f"User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: {base_url}/sitemap.xml\n")
            return
        if path == "/sitemap.xml":
            base_url = self._base_url()
            xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>{base_url}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>
</urlset>"""
            self._send_text(200, xml, "application/xml; charset=utf-8")
            return
        if path == "/manifest.json":
            manifest = {
                "name": "NF CEFR — Multilevel Exam & AI Prep",
                "short_name": "NF CEFR",
                "start_url": "/",
                "display": "standalone",
                "background_color": "#FFFBF7",
                "theme_color": "#0074D9",
                "description": "CEFR Multilevel Speaking, Listening, Reading, Writing va Full Mock imtihon platformasi."
            }
            self._send_json(200, manifest)
            return

        if path.startswith("/media/"):
            rel = path[len("/media/"):].lstrip("/")
            safe = os.path.normpath(os.path.join(config.MEDIA_DIR, rel))
            if not safe.startswith(os.path.normpath(config.MEDIA_DIR)):
                self._send_json(403, {"error": "Forbidden"})
                return
            # Listening mp3 fayllari repoda media/audio/ da yoki loyiha ildizida turishi mumkin
            if rel.startswith("audio/") and rel.endswith(".mp3") and not os.path.isfile(safe):
                alt = os.path.join(config.BASE_DIR, os.path.basename(rel))
                if os.path.isfile(alt):
                    safe = alt
            self._serve_file_with_range(safe)
            return

        if path == "/api/config/public":
            s = config.get_settings()
            self._send_json(200, {
                "brandName": config.BRAND_NAME,
                "googleClientId": s.get("GOOGLE_CLIENT_ID", ""),
                "basicLimit": config.BASIC_FULL_MOCK_LIMIT,
                "sectionLimit": config.BASIC_SECTION_LIMIT,
                "sections": list(config.FREE_SECTIONS),
                "premiumPriceUzs": config.PREMIUM_PRICE_UZS,
                "premiumPeriodDays": config.PREMIUM_PERIOD_DAYS,
                "card": {
                    "number": config.CARD_NUMBER,
                    "raw": config.CARD_NUMBER_RAW,
                    "holder": config.CARD_HOLDER,
                    "type": config.CARD_TYPE,
                },
                "clickMerchantId": s.get("CLICK_MERCHANT_ID", ""),
                "clickServiceId": s.get("CLICK_SERVICE_ID", ""),
                "paymeMerchantId": s.get("PAYME_MERCHANT_ID", ""),
            })
            return

        if path == "/api/exams":
            self._send_json(200, load_all_exams())
            return

        if path == "/api/auth/me":
            user, _ = self._get_auth_user()
            if not user:
                self._send_json(401, {"error": "Unauthorized"})
                return
            self._send_json(200, {"user": db.enrich_user(user)})
            return

        if path == "/api/attempts":
            user, _ = self._get_auth_user()
            if not user:
                self._send_json(401, {"error": "Unauthorized"})
                return
            self._send_json(200, {"attempts": db.get_user_attempts(user["id"])})
            return

        if path == "/api/recordings":
            user, _ = self._get_auth_user()
            if not user:
                self._send_json(401, {"error": "Unauthorized"})
                return
            self._send_json(200, {"recordings": db.get_user_recordings(user["id"])})
            return

        if path == "/api/payments/status":
            user, _ = self._get_auth_user()
            if not user:
                self._send_json(401, {"error": "Unauthorized"})
                return
            enriched = db.enrich_user(user)
            self._send_json(200, {
                "plan": enriched["plan"],
                "isPremium": enriched["isPremium"],
                "latestPayment": enriched["latestPayment"],
            })
            return

        if path == "/api/admin/settings":
            pin = qs.get("pin", [""])[0]
            s = config.get_settings()
            if pin != s.get("ADMIN_PIN", "2026"):
                self._send_json(403, {"error": "Forbidden"})
                return
            self._send_json(200, {
                "settings": {k: v for k, v in s.items() if k != "ADMIN_PIN"},
                "pendingPayments": db.get_pending_payments(),
                "stats": db.get_stats(),
            })
            return

        if path == "/" or path == "/index.html":
            self._serve_index_html()
            return

        rel_pub = path.lstrip("/")
        pub_path = os.path.normpath(os.path.join(config.PUBLIC_DIR, rel_pub))
        if pub_path.startswith(os.path.normpath(config.PUBLIC_DIR)) and os.path.isfile(pub_path):
            self._serve_file_with_range(pub_path)
            return

        self._serve_index_html()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json_body()
        except Exception as e:
            self._send_json(400, {"error": f"Invalid JSON: {e}"})
            return

        if path == "/api/auth/google":
            s = config.get_settings()
            client_id = s.get("GOOGLE_CLIENT_ID", "").strip()
            id_token = (body.get("credential") or "").strip()
            access_token = (body.get("accessToken") or "").strip()
            if access_token:
                try:
                    info = _verify_google_access_token(access_token)
                except Exception as e:
                    self._send_json(401, {"error": f"Google OAuth tekshiruvi xato: {e}"})
                    return
            elif id_token and client_id:
                try:
                    info = _verify_google_id_token(id_token, client_id)
                except Exception as e:
                    self._send_json(401, {"error": f"Google tekshiruvi xato: {e}"})
                    return
            else:
                email = (body.get("email") or "").strip().lower()
                name = (body.get("name") or "").strip()
                if not email or not email.endswith("@gmail.com"):
                    self._send_json(400, {"error": "Faqat haqiqiy @gmail.com manzilini kiriting"})
                    return
                info = {
                    "sub": "local_google_" + email,
                    "email": email,
                    "name": name or email.split("@")[0].title(),
                    "avatar": body.get("avatar", ""),
                }

            user = db.upsert_google_user(info["sub"], info["email"], info["name"], info.get("avatar", ""))
            token = db.create_session(user["id"])
            self._send_json(200, {"token": token, "user": db.enrich_user(user)})
            return

        if path == "/api/auth/telegram-webapp":
            s = config.get_settings()
            bot_token = s.get("TELEGRAM_BOT_TOKEN", "").strip()
            init_data = (body.get("initData") or "").strip()
            if not init_data:
                self._send_json(400, {"error": "Telegram initData bo'sh"})
                return
            try:
                info = _verify_telegram_webapp_init_data(init_data, bot_token)
            except Exception as e:
                self._send_json(401, {"error": str(e)})
                return
            user = db.upsert_google_user(info["sub"], info["email"], info["name"], info.get("avatar", ""))
            token = db.create_session(user["id"])
            self._send_json(200, {"token": token, "user": db.enrich_user(user)})
            return

        if path == "/api/auth/logout":
            _, token = self._get_auth_user()
            if token:
                db.delete_session(token)
            self._send_json(200, {"ok": True})
            return

        if path == "/api/admin/settings":
            pin = str(body.get("pin", ""))
            s = config.get_settings()
            if pin != s.get("ADMIN_PIN", "2026"):
                self._send_json(403, {"error": "Forbidden"})
                return
            updates = body.get("settings", {})
            if updates:
                config.save_settings(updates)
            action = body.get("action")
            pay_id = body.get("paymentId")
            if action == "approve" and pay_id:
                db.approve_payment(pay_id)
            elif action == "reject" and pay_id:
                db.reject_payment(pay_id)
            self._send_json(200, {
                "ok": True,
                "settings": {k: v for k, v in config.get_settings().items() if k != "ADMIN_PIN"},
                "pendingPayments": db.get_pending_payments(),
                "stats": db.get_stats(),
            })
            return

        user, auth_token = self._get_auth_user()
        if not user:
            self._send_json(401, {"error": "Avval tizimga kiring"})
            return

        if path == "/api/exams/check-limit":
            module = (body.get("module") or "full_mock").strip().lower()
            ok, info = db.can_start_section(user["id"], module)
            self._send_json(200 if ok else 403, info)
            return

        if path == "/api/exams/submit":
            module = body.get("module", "")
            test_id = body.get("testId", "")
            part_id = body.get("partId", "full")
            answers = body.get("answers", {})
            is_full_mock = bool(body.get("isFullMock", False))

            if module in ("listening", "reading"):
                result = grade_test(module, test_id, answers, part_id)
                if not result:
                    self._send_json(404, {"error": "Test topilmadi"})
                    return
                ok, info = db.consume_section_use(user["id"], module)
                if not ok:
                    self._send_json(403, info)
                    return
                att_id = db.record_attempt(
                    user["id"],
                    "full_mock" if is_full_mock else module,
                    test_id,
                    part_id,
                    result["rawScore"],
                    result["maxScore"],
                    result["multilevelScore"],
                    result["cefrLevel"],
                    result["breakdown"],
                    {},
                )
                updated_user = db.enrich_user(db.get_user_by_token(auth_token))
                self._send_json(200, {"attemptId": att_id, "result": result, "user": updated_user})
                return

            if module == "full_mock":
                li_res = grade_test("listening", body.get("listeningId", ""), body.get("listeningAnswers", {}), "full")
                re_res = grade_test("reading", body.get("readingId", ""), body.get("readingAnswers", {}), "full")
                li_score = li_res["multilevelScore"] if li_res else 0
                re_score = re_res["multilevelScore"] if re_res else 0
                wr_score = int(body.get("writingScore", 0) or 0)
                sp_score = int(body.get("speakingScore", 0) or 0)
                scores = [s for s in [li_score, re_score, wr_score, sp_score] if s > 0]
                overall = round(sum(scores) / max(1, len(scores)))
                cefr = "C1" if overall >= 65 else ("B2" if overall >= 51 else ("B1" if overall >= 38 else "A2"))
                att_id = db.record_attempt(
                    user["id"], "full_mock", test_id, "full",
                    (li_res["rawScore"] if li_res else 0) + (re_res["rawScore"] if re_res else 0),
                    70, overall, cefr,
                    {"listening": li_res, "reading": re_res, "writingScore": wr_score, "speakingScore": sp_score},
                    {}
                )
                updated_user = db.enrich_user(db.get_user_by_token(auth_token))
                self._send_json(200, {
                    "attemptId": att_id,
                    "overallScore": overall,
                    "cefrLevel": cefr,
                    "listening": li_res,
                    "reading": re_res,
                    "user": updated_user,
                })
                return

            self._send_json(400, {"error": "Noto'g'ri modul"})
            return

        if path == "/api/recordings":
            session_id = (body.get("sessionId") or "").strip()
            ok, info = db.consume_section_use(
                user["id"], "speaking", session_id=session_id, max_calls_per_session=10, max_age_hours=2
            )
            if not ok:
                self._send_json(403, info)
                return

            test_id = body.get("testId", "sp-1")
            part_id = body.get("partId", "part1_1")
            q_idx = int(body.get("questionIndex", 0) or 0)
            q_text = body.get("questionText", "")
            duration_sec = float(body.get("durationSec", 0) or 0)
            client_transcript = body.get("transcript", "")
            mime_type = body.get("mimeType", "audio/webm")
            audio_b64 = body.get("audioBase64", "")

            if "," in audio_b64:
                audio_b64 = audio_b64.split(",", 1)[1]
            try:
                audio_bytes = base64.b64decode(audio_b64) if audio_b64 else b""
            except Exception:
                audio_bytes = b""

            ext = "webm"
            if "ogg" in mime_type:
                ext = "ogg"
            elif "wav" in mime_type:
                ext = "wav"
            elif "mp4" in mime_type or "m4a" in mime_type:
                ext = "m4a"

            filename = ""
            audio_url = ""
            if len(audio_bytes) > 0:
                filename = f"{user['id']}_{uuid.uuid4().hex[:10]}.{ext}"
                out_path = os.path.join(config.RECORDINGS_DIR, filename)
                with open(out_path, "wb") as f:
                    f.write(audio_bytes)
                audio_url = "/media/recordings/" + filename

            analysis = ai_engine.analyze_speaking(audio_bytes, mime_type, q_text, part_id, duration_sec, client_transcript)
            transcript = analysis.get("transcript") or client_transcript
            rec_id = db.save_recording(user["id"], test_id, part_id, q_idx, q_text, filename, mime_type, duration_sec, transcript, analysis)

            db.record_attempt(
                user["id"], "speaking", test_id, part_id,
                analysis.get("multilevelScore", 0), 75,
                analysis.get("multilevelScore", 0),
                analysis.get("cefrLevel", "B1"),
                {"question": q_text, "recordingId": rec_id},
                analysis,
            )

            updated_user = db.enrich_user(db.get_user_by_token(auth_token))
            self._send_json(200, {
                "recordingId": rec_id,
                "audioUrl": audio_url,
                "analysis": analysis,
                "user": updated_user,
            })
            return

        if path == "/api/tts/speak":
            text = (body.get("text") or "").strip()[:1000]
            speaker = (body.get("speaker") or "jack").strip().lower()
            if not text:
                self._send_json(400, {"error": "Text bo'sh"})
                return
            s = config.get_settings()
            el_key = s.get("ELEVENLABS_API_KEY", "").strip()
            default_vid = s.get("ELEVENLABS_VOICE_ID", "pNInz6obpgDQGcFmaJgB").strip() or "pNInz6obpgDQGcFmaJgB"
            voice_map = {
                "jack": default_vid,
                "john": "TxGEqnHWrfWFTfGW9XjX",
            }
            voice_id = voice_map.get(speaker, default_vid)
            if not el_key:
                self._send_json(200, {"fallback": "webspeech", "audioUrl": ""})
                return
            tts_dir = os.path.join(config.MEDIA_DIR, "tts")
            os.makedirs(tts_dir, exist_ok=True)
            key_hash = hashlib.sha256(f"{voice_id}:{text}".encode("utf-8")).hexdigest()[:16]
            fname = f"tts_{key_hash}.mp3"
            fpath = os.path.join(tts_dir, fname)
            if not os.path.exists(fpath):
                el_url = f"https://api.elevenlabs.io/v1/text-to-speech/{urllib.parse.quote(voice_id)}"
                payload = {
                    "text": text,
                    "model_id": "eleven_multilingual_v2",
                    "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
                }
                req = urllib.request.Request(
                    el_url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"xi-api-key": el_key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
                    method="POST",
                )
                try:
                    with urllib.request.urlopen(req, timeout=20) as resp:
                        audio_data = resp.read()
                    with open(fpath, "wb") as f:
                        f.write(audio_data)
                except Exception:
                    self._send_json(200, {"fallback": "webspeech", "audioUrl": ""})
                    return
            self._send_json(200, {"fallback": "", "audioUrl": "/media/tts/" + fname})
            return

        if path == "/api/ai/writing-eval":
            session_id = (body.get("sessionId") or "").strip()
            ok, info = db.consume_section_use(
                user["id"], "writing", session_id=session_id, max_calls_per_session=3, max_age_hours=3
            )
            if not ok:
                self._send_json(403, info)
                return

            task_type = body.get("taskType", "Task 2")
            prompt = body.get("prompt", "")
            text = body.get("text", "")
            min_w = int(body.get("minWords", 50) or 50)
            max_w = int(body.get("maxWords", 200) or 200)
            test_id = body.get("testId", "wr-1")
            res = ai_engine.analyze_writing(task_type, prompt, text, min_w, max_w)
            db.record_attempt(
                user["id"], "writing", test_id, task_type,
                res.get("multilevelScore", 0), 75,
                res.get("multilevelScore", 0),
                res.get("cefrLevel", "B1"),
                {"wordCount": res.get("wordCount", 0), "text": text[:2000]},
                res,
            )
            updated_user = db.enrich_user(db.get_user_by_token(auth_token))
            self._send_json(200, {"evaluation": res, "user": updated_user})
            return

        if path == "/api/ai/explain":
            module = body.get("module", "reading")
            title = body.get("title", "")
            context_text = body.get("contextText", "")
            answers = body.get("answers", {})
            user_answers = body.get("userAnswers", {})
            res = ai_engine.explain_listening_or_reading(module, title, context_text, answers, user_answers)
            self._send_json(200, {"ai": res})
            return

        if path == "/api/payments/create":
            method = body.get("method", "humo_card")
            last4 = re.sub(r"\D", "", str(body.get("senderCardLast4", "")))[:4]
            note = (body.get("receiptNote") or "").strip()[:300]
            img_b64 = body.get("receiptImageBase64", "")
            receipt_path = ""
            if img_b64:
                if "," in img_b64:
                    img_b64 = img_b64.split(",", 1)[1]
                try:
                    img_bytes = base64.b64decode(img_b64)
                    if len(img_bytes) > 0:
                        receipt_path = os.path.join(config.RECEIPTS_DIR, f"rcpt_{uuid.uuid4().hex[:10]}.png")
                        with open(receipt_path, "wb") as f:
                            f.write(img_bytes)
                except Exception:
                    receipt_path = ""

            payment = db.create_payment(user["id"], method, last4, note, receipt_path)
            sent_ok, tg_info = bot_worker.send_payment_notification(payment, user)
            self._send_json(200, {
                "payment": payment,
                "telegramSent": sent_ok,
                "telegramInfo": tg_info,
                "message": "To'lovingiz ko'rib chiqilmoqda. Tasdiqlangach avtomatik tarzda Premium tarifga o'tasiz.",
            })
            return

        self._send_json(404, {"error": "Endpoint not found"})


def run_server():
    backup.restore_if_missing()   # Render qayta ishga tushganda bazani Telegram zaxirasidan tiklaydi
    db.init_db()
    backup.start()
    bot_worker.start()
    settings = config.get_settings()
    port = int(settings.get("PORT", "8080") or "8080")
    server = ThreadingHTTPServer(("0.0.0.0", port), NFCEFRHandler)
    print(f"============================================================")
    print(f"  {config.BRAND_NAME} server running at http://localhost:{port}")
    print(f"  Card: {config.CARD_NUMBER} ({config.CARD_HOLDER})")
    print(f"============================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        server.server_close()


if __name__ == "__main__":
    run_server()
