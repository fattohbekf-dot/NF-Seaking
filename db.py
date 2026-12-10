import os
import json
import uuid
import sqlite3
import datetime
from config import DATA_DIR, PREMIUM_PRICE_UZS, FREE_SECTION_USES, SECTION_MODULES, SECTION_TICKET_HOURS

DB_PATH = os.path.join(DATA_DIR, "nf_sever.db")
PREMIUM_DAYS = 30
ON_CHANGE = None   # backup.start() shu yerga zaxira funksiyasini qo'yadi


def _changed():
    if ON_CHANGE:
        try:
            ON_CHANGE()
        except Exception:
            pass
SESSION_DAYS = 365


def get_conn():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_conn()
    cur = conn.cursor()
    cur.executescript("""
    PRAGMA journal_mode=WAL;

    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        google_sub TEXT UNIQUE,
        email TEXT UNIQUE,
        name TEXT NOT NULL,
        avatar TEXT DEFAULT '',
        plan TEXT NOT NULL DEFAULT 'basic',
        full_mocks_used INTEGER NOT NULL DEFAULT 0,
        xp INTEGER NOT NULL DEFAULT 0,
        streak_days INTEGER NOT NULL DEFAULT 1,
        last_active_date TEXT DEFAULT '',
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        amount_uzs INTEGER NOT NULL,
        method TEXT NOT NULL,
        sender_card_last4 TEXT DEFAULT '',
        receipt_note TEXT DEFAULT '',
        receipt_image_path TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        telegram_msg_id TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        reviewed_at TEXT DEFAULT '',
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        module TEXT NOT NULL,
        test_id TEXT NOT NULL,
        part_id TEXT DEFAULT 'full',
        raw_score INTEGER DEFAULT 0,
        max_score INTEGER DEFAULT 0,
        multilevel_score INTEGER DEFAULT 0,
        cefr_level TEXT DEFAULT '',
        details_json TEXT DEFAULT '{}',
        ai_feedback_json TEXT DEFAULT '{}',
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS recordings (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        test_id TEXT NOT NULL,
        part_id TEXT NOT NULL,
        question_index INTEGER DEFAULT 0,
        question_text TEXT DEFAULT '',
        audio_filename TEXT NOT NULL,
        mime_type TEXT DEFAULT 'audio/webm',
        duration_sec REAL DEFAULT 0,
        transcript TEXT DEFAULT '',
        ai_analysis_json TEXT DEFAULT '{}',
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS daily_activity (
        user_id TEXT NOT NULL,
        date_str TEXT NOT NULL,
        tasks_completed INTEGER NOT NULL DEFAULT 0,
        xp_earned INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, date_str)
    );

    CREATE TABLE IF NOT EXISTS section_uses (
        user_id TEXT NOT NULL,
        module TEXT NOT NULL,
        uses INTEGER NOT NULL DEFAULT 0,
        active_until TEXT DEFAULT '',
        last_req TEXT DEFAULT '',
        PRIMARY KEY (user_id, module)
    );
    """)
    # --- migration: premium muddati (premium_until) ---
    cols = [r[1] for r in cur.execute("PRAGMA table_info(users)").fetchall()]
    if "premium_until" not in cols:
        cur.execute("ALTER TABLE users ADD COLUMN premium_until TEXT DEFAULT ''")
    su_cols = [r[1] for r in cur.execute("PRAGMA table_info(section_uses)").fetchall()]
    if "last_req" not in su_cols:
        cur.execute("ALTER TABLE section_uses ADD COLUMN last_req TEXT DEFAULT ''")
    future = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=PREMIUM_DAYS)).isoformat()
    cur.execute(
        "UPDATE users SET premium_until = ? WHERE plan = 'premium' AND (premium_until IS NULL OR premium_until = '')",
        (future,),
    )
    conn.commit()
    conn.close()


def _now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def _today():
    return datetime.date.today().isoformat()


def expire_premium(conn=None):
    """Muddati tugagan Premium foydalanuvchilarni Basic'ga qaytaradi."""
    own = conn is None
    if own:
        conn = get_conn()
    conn.execute(
        "UPDATE users SET plan = 'basic' WHERE plan = 'premium' AND premium_until != '' AND premium_until < ?",
        (_now(),),
    )
    conn.commit()
    if own:
        conn.close()


def upsert_google_user(google_sub: str, email: str, name: str, avatar: str = ""):
    conn = get_conn()
    cur = conn.cursor()
    cur.execute("SELECT * FROM users WHERE google_sub = ? OR email = ?", (google_sub, email))
    row = cur.fetchone()
    now = _now()
    today = _today()
    if row:
        user_id = row["id"]
        last_date = row["last_active_date"] or ""
        streak = row["streak_days"] or 1
        if last_date and last_date != today:
            try:
                prev = datetime.date.fromisoformat(last_date)
                diff = (datetime.date.today() - prev).days
                streak = streak + 1 if diff == 1 else 1
            except Exception:
                streak = 1
        cur.execute(
            "UPDATE users SET google_sub = ?, email = ?, name = ?, avatar = ?, streak_days = ?, last_active_date = ? WHERE id = ?",
            (google_sub, email, name, avatar or row["avatar"], streak, today, user_id),
        )
    else:
        user_id = "u_" + uuid.uuid4().hex[:12]
        cur.execute(
            "INSERT INTO users (id, google_sub, email, name, avatar, plan, full_mocks_used, xp, streak_days, last_active_date, created_at) VALUES (?, ?, ?, ?, ?, 'basic', 0, 20, 1, ?, ?)",
            (user_id, google_sub, email, name, avatar, today, now),
        )
    conn.commit()
    _changed()
    cur.execute("SELECT * FROM users WHERE id = ?", (user_id,))
    user = dict(cur.fetchone())
    conn.close()
    return user


def create_session(user_id: str) -> str:
    token = uuid.uuid4().hex + uuid.uuid4().hex
    now = datetime.datetime.now(datetime.timezone.utc)
    expires = (now + datetime.timedelta(days=SESSION_DAYS)).isoformat()
    conn = get_conn()
    conn.execute(
        "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        (token, user_id, expires, now.isoformat()),
    )
    conn.commit()
    conn.close()
    _changed()
    return token


def get_user_by_token(token: str):
    if not token:
        return None
    conn = get_conn()
    expire_premium(conn)
    cur = conn.cursor()
    cur.execute(
        """
        SELECT u.* FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND s.expires_at > ?
        """,
        (token, _now()),
    )
    row = cur.fetchone()
    conn.close()
    return dict(row) if row else None


def delete_session(token: str):
    conn = get_conn()
    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
    conn.commit()
    conn.close()


def enrich_user(user: dict) -> dict:
    if not user:
        return None
    conn = get_conn()
    cur = conn.cursor()
    cur.execute(
        "SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 1",
        (user["id"],),
    )
    latest_pay = cur.fetchone()
    cur.execute(
        "SELECT date_str, tasks_completed, xp_earned FROM daily_activity WHERE user_id = ? ORDER BY date_str DESC LIMIT 91",
        (user["id"],),
    )
    activity = [dict(r) for r in cur.fetchall()]
    conn.close()

    is_premium = user["plan"] == "premium"
    uses = get_section_uses(user["id"])
    used = max(uses.values()) if uses else 0
    remaining = 999999 if is_premium else max(0, FREE_SECTION_USES - used)
    today = _today()
    today_act = next((a for a in activity if a["date_str"] == today), {"tasks_completed": 0, "xp_earned": 0})
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "avatar": user["avatar"],
        "plan": user["plan"],
        "isPremium": is_premium,
        "premiumUntil": (user.get("premium_until") or "") if is_premium else "",
        "fullMocksUsed": int(user["full_mocks_used"] or 0),
        "sectionUses": uses,
        "sectionLimit": FREE_SECTION_USES,
        "locked": (not is_premium) and used >= FREE_SECTION_USES,
        "basicLimit": FREE_SECTION_USES,
        "remainingMocks": remaining,
        "xp": user["xp"],
        "level": max(1, (user["xp"] // 400) + 1),
        "streakDays": user["streak_days"],
        "todayTasks": min(3, today_act["tasks_completed"]),
        "activityMap": activity,
        "latestPayment": dict(latest_pay) if latest_pay else None,
    }


def get_section_uses(user_id: str) -> dict:
    """Har bir bo'lim necha marta ishlatilganini qaytaradi: {'listening': 0, 'reading': 1, ...}"""
    conn = get_conn()
    rows = conn.execute("SELECT module, uses FROM section_uses WHERE user_id = ?", (user_id,)).fetchall()
    conn.close()
    uses = {m: 0 for m in SECTION_MODULES}
    for r in rows:
        if r["module"] in uses:
            uses[r["module"]] = int(r["uses"] or 0)
    return uses


LIMIT_MESSAGE = (
    f"Bepul limit tugadi: bitta bo'lim {FREE_SECTION_USES} marta ishlatildi. "
    f"Barcha 4 ta bo'lim (Reading, Listening, Writing, Speaking) uchun Premium kerak "
    f"(oyiga {PREMIUM_PRICE_UZS:,} so'm)."
).replace(",", " ")


def can_start_section(user_id: str) -> tuple[bool, dict]:
    """Yangi bo'lim (yoki Full Mock) boshlash mumkinmi?
    Premium - doim mumkin. Basic - agar birorta bo'lim FREE_SECTION_USES marta ishlatilgan bo'lsa, 4 ta bo'lim ham yopiladi."""
    conn = get_conn()
    expire_premium(conn)
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        return False, {"error": "User not found"}
    if row["plan"] == "premium":
        return True, {"remaining": 999999, "plan": "premium"}
    uses = get_section_uses(user_id)
    used = max(uses.values()) if uses else 0
    if used >= FREE_SECTION_USES:
        return False, {
            "error": LIMIT_MESSAGE,
            "limitReached": True,
            "uses": uses,
            "limit": FREE_SECTION_USES,
        }
    return True, {"remaining": FREE_SECTION_USES - used, "plan": "basic", "uses": uses}


# eski nom (moslik uchun)
can_start_full_mock = can_start_section


def start_section(user_id: str, module: str, req_id: str = "") -> tuple[bool, dict]:
    """Bo'lim boshlanganini qayd qiladi (limitni tekshiradi). module: listening/reading/writing/speaking yoki full_mock."""
    if module == "full_mock":
        modules = list(SECTION_MODULES)
    elif module in SECTION_MODULES:
        modules = [module]
    else:
        return False, {"error": "Noto'g'ri bo'lim"}
    # Bir xil so'rov (qo'sh bosish / tarmoq qayta urinishi) ikki marta sanalmasin
    if req_id:
        conn = get_conn()
        dup = conn.execute(
            "SELECT 1 FROM section_uses WHERE user_id = ? AND module = ? AND last_req = ?",
            (user_id, modules[0], req_id),
        ).fetchone()
        conn.close()
        if dup:
            return True, {"duplicate": True, "uses": get_section_uses(user_id)}
    ok, info = can_start_section(user_id)
    if not ok:
        return False, info
    until = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=SECTION_TICKET_HOURS)).isoformat()
    conn = get_conn()
    for m in modules:
        conn.execute(
            """
            INSERT INTO section_uses (user_id, module, uses, active_until, last_req) VALUES (?, ?, 1, ?, ?)
            ON CONFLICT(user_id, module) DO UPDATE SET uses = uses + 1, active_until = excluded.active_until, last_req = excluded.last_req
            """,
            (user_id, m, until, req_id),
        )
    conn.commit()
    conn.close()
    return True, {"plan": info.get("plan"), "uses": get_section_uses(user_id)}


def has_section_ticket(user_id: str, module: str) -> bool:
    """Natija yuborishga ruxsat bormi? (Premium yoki yaqinda 'start' qilingan bo'lim.)"""
    conn = get_conn()
    expire_premium(conn)
    u = conn.execute("SELECT plan FROM users WHERE id = ?", (user_id,)).fetchone()
    if u and u["plan"] == "premium":
        conn.close()
        return True
    row = conn.execute(
        "SELECT active_until FROM section_uses WHERE user_id = ? AND module = ?", (user_id, module)
    ).fetchone()
    conn.close()
    return bool(row and row["active_until"] and row["active_until"] > _now())


def record_attempt(user_id: str, module: str, test_id: str, part_id: str, raw_score: int, max_score: int, multilevel_score: int, cefr_level: str, details: dict, ai_feedback: dict):
    att_id = "att_" + uuid.uuid4().hex[:12]
    now = _now()
    today = _today()
    xp_gain = 25 if module == "full_mock" else 15

    conn = get_conn()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO attempts (id, user_id, module, test_id, part_id, raw_score, max_score, multilevel_score, cefr_level, details_json, ai_feedback_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (att_id, user_id, module, test_id, part_id, raw_score, max_score, multilevel_score, cefr_level, json.dumps(details, ensure_ascii=False), json.dumps(ai_feedback, ensure_ascii=False), now),
    )
    if module == "full_mock":
        cur.execute("UPDATE users SET full_mocks_used = full_mocks_used + 1, xp = xp + ? WHERE id = ?", (xp_gain, user_id))
    else:
        cur.execute("UPDATE users SET xp = xp + ? WHERE id = ?", (xp_gain, user_id))

    cur.execute(
        """
        INSERT INTO daily_activity (user_id, date_str, tasks_completed, xp_earned)
        VALUES (?, ?, 1, ?)
        ON CONFLICT(user_id, date_str) DO UPDATE SET
          tasks_completed = tasks_completed + 1,
          xp_earned = xp_earned + excluded.xp_earned
        """,
        (user_id, today, xp_gain),
    )
    conn.commit()
    conn.close()
    return att_id


def get_user_attempts(user_id: str, limit: int = 30):
    conn = get_conn()
    rows = conn.execute(
        "SELECT * FROM attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
        (user_id, limit),
    ).fetchall()
    conn.close()
    res = []
    for r in rows:
        d = dict(r)
        try:
            d["details"] = json.loads(d.pop("details_json", "{}") or "{}")
        except Exception:
            d["details"] = {}
        try:
            d["aiFeedback"] = json.loads(d.pop("ai_feedback_json", "{}") or "{}")
        except Exception:
            d["aiFeedback"] = {}
        res.append(d)
    return res


def save_recording(user_id: str, test_id: str, part_id: str, q_idx: int, q_text: str, filename: str, mime_type: str, duration_sec: float, transcript: str, ai_analysis: dict):
    rec_id = "rec_" + uuid.uuid4().hex[:12]
    now = _now()
    today = _today()
    conn = get_conn()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO recordings (id, user_id, test_id, part_id, question_index, question_text, audio_filename, mime_type, duration_sec, transcript, ai_analysis_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (rec_id, user_id, test_id, part_id, q_idx, q_text, filename, mime_type, duration_sec, transcript, json.dumps(ai_analysis, ensure_ascii=False), now),
    )
    cur.execute("UPDATE users SET xp = xp + 10 WHERE id = ?", (user_id,))
    cur.execute(
        """
        INSERT INTO daily_activity (user_id, date_str, tasks_completed, xp_earned)
        VALUES (?, ?, 1, 10)
        ON CONFLICT(user_id, date_str) DO UPDATE SET
          tasks_completed = tasks_completed + 1,
          xp_earned = xp_earned + 10
        """,
        (user_id, today),
    )
    conn.commit()
    conn.close()
    return rec_id


def get_user_recordings(user_id: str, limit: int = 40):
    conn = get_conn()
    rows = conn.execute(
        "SELECT * FROM recordings WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
        (user_id, limit),
    ).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        try:
            d["aiAnalysis"] = json.loads(d.pop("ai_analysis_json", "{}") or "{}")
        except Exception:
            d["aiAnalysis"] = {}
        d["audioUrl"] = "/media/recordings/" + d["audio_filename"]
        out.append(d)
    return out


def create_payment(user_id: str, method: str, sender_card_last4: str, receipt_note: str, receipt_image_path: str = ""):
    pay_id = "PAY-" + uuid.uuid4().hex[:8].upper()
    now = _now()
    conn = get_conn()
    conn.execute(
        """
        INSERT INTO payments (id, user_id, amount_uzs, method, sender_card_last4, receipt_note, receipt_image_path, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
        """,
        (pay_id, user_id, PREMIUM_PRICE_UZS, method, sender_card_last4, receipt_note, receipt_image_path, now),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM payments WHERE id = ?", (pay_id,)).fetchone()
    conn.close()
    _changed()
    return dict(row)


def update_payment_tg_msg(payment_id: str, msg_id: str):
    conn = get_conn()
    conn.execute("UPDATE payments SET telegram_msg_id = ? WHERE id = ?", (str(msg_id), payment_id))
    conn.commit()
    conn.close()


def get_payment(payment_id: str):
    conn = get_conn()
    row = conn.execute(
        """
        SELECT p.*, u.name as user_name, u.email as user_email
        FROM payments p JOIN users u ON u.id = p.user_id
        WHERE p.id = ?
        """,
        (payment_id,),
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def get_pending_payments():
    conn = get_conn()
    rows = conn.execute(
        """
        SELECT p.*, u.name as user_name, u.email as user_email
        FROM payments p JOIN users u ON u.id = p.user_id
        WHERE p.status = 'pending'
        ORDER BY p.created_at DESC
        """
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def approve_payment(payment_id: str):
    now = _now()
    conn = get_conn()
    cur = conn.cursor()
    row = cur.execute("SELECT * FROM payments WHERE id = ?", (payment_id,)).fetchone()
    if not row:
        conn.close()
        return None
    if row["status"] != "approved":
        cur.execute("UPDATE payments SET status = 'approved', reviewed_at = ? WHERE id = ?", (now, payment_id))
        urow = cur.execute("SELECT plan, premium_until FROM users WHERE id = ?", (row["user_id"],)).fetchone()
        base = datetime.datetime.now(datetime.timezone.utc)
        if urow and urow["plan"] == "premium" and urow["premium_until"]:
            try:
                cur_until = datetime.datetime.fromisoformat(urow["premium_until"])
                if cur_until > base:
                    base = cur_until  # amaldagi muddatga qo'shiladi
            except Exception:
                pass
        until = (base + datetime.timedelta(days=PREMIUM_DAYS)).isoformat()
        cur.execute("UPDATE users SET plan = 'premium', premium_until = ? WHERE id = ?", (until, row["user_id"]))
    conn.commit()
    updated = cur.execute(
        """
        SELECT p.*, u.name as user_name, u.email as user_email
        FROM payments p JOIN users u ON u.id = p.user_id
        WHERE p.id = ?
        """,
        (payment_id,),
    ).fetchone()
    conn.close()
    _changed()
    return dict(updated) if updated else None


def reject_payment(payment_id: str):
    now = _now()
    conn = get_conn()
    cur = conn.cursor()
    row = cur.execute("SELECT * FROM payments WHERE id = ?", (payment_id,)).fetchone()
    if not row:
        conn.close()
        return None
    cur.execute("UPDATE payments SET status = 'rejected', reviewed_at = ? WHERE id = ?", (now, payment_id))
    conn.commit()
    updated = cur.execute(
        """
        SELECT p.*, u.name as user_name, u.email as user_email
        FROM payments p JOIN users u ON u.id = p.user_id
        WHERE p.id = ?
        """,
        (payment_id,),
    ).fetchone()
    conn.close()
    return dict(updated) if updated else None


def get_stats():
    conn = get_conn()
    expire_premium(conn)
    cur = conn.cursor()
    total_users = cur.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    premium_users = cur.execute("SELECT COUNT(*) FROM users WHERE plan = 'premium'").fetchone()[0]
    pending_pay = cur.execute("SELECT COUNT(*) FROM payments WHERE status = 'pending'").fetchone()[0]
    approved_pay = cur.execute("SELECT COUNT(*) FROM payments WHERE status = 'approved'").fetchone()[0]
    total_attempts = cur.execute("SELECT COUNT(*) FROM attempts").fetchone()[0]
    conn.close()
    return {
        "totalUsers": total_users,
        "premiumUsers": premium_users,
        "pendingPayments": pending_pay,
        "approvedPayments": approved_pay,
        "totalAttempts": total_attempts,
    }
