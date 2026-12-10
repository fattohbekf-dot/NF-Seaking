import os
import json
import uuid
import sqlite3
import datetime
import threading
from config import (
    DATA_DIR,
    BASIC_FULL_MOCK_LIMIT,
    BASIC_SECTION_LIMIT,
    FREE_SECTIONS,
    PREMIUM_PERIOD_DAYS,
    PREMIUM_PRICE_UZS,
)

DB_PATH = os.path.join(DATA_DIR, "nf_sever.db")
PREMIUM_DAYS = PREMIUM_PERIOD_DAYS
ON_CHANGE = None   # backup.start() shu yerga zaxira funksiyasini qo'yadi
_quota_lock = threading.Lock()

SECTION_LABELS = {
    "reading": "Reading",
    "speaking": "Speaking",
    "listening": "Listening",
    "writing": "Writing",
}
SECTION_COL_MAP = {s: f"{s}_used" for s in FREE_SECTIONS}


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
        reading_used INTEGER NOT NULL DEFAULT 0,
        speaking_used INTEGER NOT NULL DEFAULT 0,
        listening_used INTEGER NOT NULL DEFAULT 0,
        writing_used INTEGER NOT NULL DEFAULT 0,
        xp INTEGER NOT NULL DEFAULT 0,
        streak_days INTEGER NOT NULL DEFAULT 1,
        last_active_date TEXT DEFAULT '',
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS section_sessions (
        session_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        module TEXT NOT NULL,
        call_count INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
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
    """)
    # --- migration: premium muddati (premium_until) va section limit ustunlari ---
    cols = [r[1] for r in cur.execute("PRAGMA table_info(users)").fetchall()]
    if "premium_until" not in cols:
        cur.execute("ALTER TABLE users ADD COLUMN premium_until TEXT DEFAULT ''")
    for sec_col in SECTION_COL_MAP.values():
        if sec_col not in cols:
            cur.execute(f"ALTER TABLE users ADD COLUMN {sec_col} INTEGER NOT NULL DEFAULT 0")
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


def get_section_usage(user: dict) -> dict:
    return {s: int(user.get(SECTION_COL_MAP[s]) or 0) for s in FREE_SECTIONS}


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
    used = int(user["full_mocks_used"] or 0)
    section_usage = get_section_usage(user)
    section_remaining = {
        s: (999999 if is_premium else max(0, BASIC_SECTION_LIMIT - section_usage[s]))
        for s in FREE_SECTIONS
    }
    exhausted_sections = [s for s in FREE_SECTIONS if not is_premium and section_remaining[s] <= 0]
    all_sections_exhausted = (not is_premium) and len(exhausted_sections) == len(FREE_SECTIONS)
    total_free_remaining = 999999 if is_premium else sum(section_remaining.values())
    total_free_limit = BASIC_SECTION_LIMIT * len(FREE_SECTIONS)
    remaining = 999999 if is_premium else min(section_remaining.values())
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
        "fullMocksUsed": used,
        "basicLimit": BASIC_FULL_MOCK_LIMIT,
        "sectionLimit": BASIC_SECTION_LIMIT,
        "sectionUsage": section_usage,
        "sectionRemaining": section_remaining,
        "exhaustedSections": exhausted_sections,
        "allSectionsExhausted": all_sections_exhausted,
        "totalFreeRemaining": total_free_remaining,
        "totalFreeLimit": total_free_limit,
        "remainingMocks": remaining,
        "xp": user["xp"],
        "level": max(1, (user["xp"] // 400) + 1),
        "streakDays": user["streak_days"],
        "todayTasks": min(3, today_act["tasks_completed"]),
        "activityMap": activity,
        "latestPayment": dict(latest_pay) if latest_pay else None,
    }


def _limit_error_payload(module: str, usage: dict, remaining_map: dict, exhausted: list[str] | None = None) -> dict:
    if module in FREE_SECTIONS:
        label = SECTION_LABELS[module]
        used = usage[module]
        return {
            "error": (
                f"{label} bo'limi uchun bepul limit tugadi ({used}/{BASIC_SECTION_LIMIT}). "
                f"Barcha 4 ta bo'lim (Reading, Speaking, Listening, Writing) uchun Premiumga o'ting — oyiga {PREMIUM_PRICE_UZS:,} so'm!"
            ),
            "limitReached": True,
            "module": module,
            "used": used,
            "limit": BASIC_SECTION_LIMIT,
            "sectionUsage": usage,
            "sectionRemaining": remaining_map,
        }
    ex_list = exhausted or [s for s in FREE_SECTIONS if usage[s] >= BASIC_SECTION_LIMIT]
    names = ", ".join(SECTION_LABELS[s] for s in ex_list)
    return {
        "error": (
            f"{names} bo'limi uchun bepul limit tugadi (2/2). "
            f"Barcha 4 ta bo'lim va Full Mock uchun Premiumga o'ting — oyiga {PREMIUM_PRICE_UZS:,} so'm!"
        ),
        "limitReached": True,
        "module": "full_mock",
        "exhaustedSections": ex_list,
        "limit": BASIC_SECTION_LIMIT,
        "sectionUsage": usage,
        "sectionRemaining": remaining_map,
    }


def can_start_section(user_id: str, module: str = "full_mock") -> tuple[bool, dict]:
    mod = (module or "full_mock").strip().lower()
    conn = get_conn()
    expire_premium(conn)
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    if not row:
        return False, {"error": "User not found"}
    u = dict(row)
    if u["plan"] == "premium":
        return True, {
            "remaining": 999999,
            "plan": "premium",
            "module": mod,
            "sectionRemaining": {s: 999999 for s in FREE_SECTIONS},
        }
    usage = get_section_usage(u)
    remaining_map = {s: max(0, BASIC_SECTION_LIMIT - usage[s]) for s in FREE_SECTIONS}
    if mod in FREE_SECTIONS:
        if usage[mod] >= BASIC_SECTION_LIMIT:
            return False, _limit_error_payload(mod, usage, remaining_map)
        return True, {
            "remaining": remaining_map[mod],
            "plan": "basic",
            "module": mod,
            "limit": BASIC_SECTION_LIMIT,
            "sectionUsage": usage,
            "sectionRemaining": remaining_map,
        }
    exhausted = [s for s in FREE_SECTIONS if usage[s] >= BASIC_SECTION_LIMIT]
    if exhausted:
        return False, _limit_error_payload("full_mock", usage, remaining_map, exhausted)
    return True, {
        "remaining": min(remaining_map.values()),
        "plan": "basic",
        "module": "full_mock",
        "limit": BASIC_SECTION_LIMIT,
        "sectionUsage": usage,
        "sectionRemaining": remaining_map,
    }


def can_start_full_mock(user_id: str) -> tuple[bool, dict]:
    return can_start_section(user_id, "full_mock")


def consume_section_use(
    user_id: str,
    module: str,
    session_id: str = "",
    max_calls_per_session: int = 1,
    max_age_hours: int = 3,
) -> tuple[bool, dict]:
    mod = (module or "").strip().lower()
    if mod not in FREE_SECTIONS:
        return True, {"plan": "basic", "consumed": False}

    sid = (session_id or "").strip()[:120]
    with _quota_lock:
        conn = get_conn()
        expire_premium(conn)
        cur = conn.cursor()
        row = cur.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            conn.close()
            return False, {"error": "User not found"}
        u = dict(row)
        if u["plan"] == "premium":
            conn.close()
            return True, {"plan": "premium", "consumed": False}

        now_dt = datetime.datetime.now(datetime.timezone.utc)
        now_iso = now_dt.isoformat()

        if sid:
            srow = cur.execute(
                "SELECT * FROM section_sessions WHERE session_id = ?",
                (sid,),
            ).fetchone()
            if srow and srow["user_id"] == user_id and srow["module"] == mod:
                valid_window = False
                try:
                    created_dt = datetime.datetime.fromisoformat(srow["created_at"])
                    valid_window = (now_dt - created_dt) <= datetime.timedelta(hours=max_age_hours)
                except Exception:
                    valid_window = False
                if valid_window and int(srow["call_count"] or 0) < max_calls_per_session:
                    cur.execute(
                        "UPDATE section_sessions SET call_count = call_count + 1 WHERE session_id = ?",
                        (sid,),
                    )
                    conn.commit()
                    conn.close()
                    return True, {"plan": "basic", "consumed": False, "sessionReused": True}

        usage = get_section_usage(u)
        remaining_map = {s: max(0, BASIC_SECTION_LIMIT - usage[s]) for s in FREE_SECTIONS}
        if usage[mod] >= BASIC_SECTION_LIMIT:
            conn.close()
            return False, _limit_error_payload(mod, usage, remaining_map)

        col = SECTION_COL_MAP[mod]
        cur.execute(f"UPDATE users SET {col} = {col} + 1 WHERE id = ?", (user_id,))
        if sid:
            cur.execute(
                """
                INSERT OR REPLACE INTO section_sessions (session_id, user_id, module, call_count, created_at)
                VALUES (?, ?, ?, 1, ?)
                """,
                (sid, user_id, mod, now_iso),
            )
        conn.commit()
        conn.close()
        _changed()
        return True, {
            "plan": "basic",
            "consumed": True,
            "module": mod,
            "remaining": max(0, BASIC_SECTION_LIMIT - (usage[mod] + 1)),
        }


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
