import os
import json

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
MEDIA_DIR = os.path.join(BASE_DIR, "media")
RECORDINGS_DIR = os.path.join(MEDIA_DIR, "recordings")
RECEIPTS_DIR = os.path.join(MEDIA_DIR, "receipts")
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
SETTINGS_FILE = os.path.join(DATA_DIR, "settings.json")
ENV_FILE = os.path.join(BASE_DIR, ".env")

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(RECORDINGS_DIR, exist_ok=True)
os.makedirs(RECEIPTS_DIR, exist_ok=True)

# Payment & Plan Constants
BRAND_NAME = "NF CEFR"
# Bepul (Basic) tarif qoidasi:
# Har bir bo'lim (Reading / Listening / Writing / Speaking) bepul ishlatilishi mumkin.
# Agar BITTA bo'lim FREE_SECTION_USES marta ishlatilsa -> barcha 4 ta bo'lim Premium talab qiladi.
# (Full Mock = 4 ta bo'limning har biridan 1 marta foydalanish hisoblanadi.)
FREE_SECTION_USES = 2
SECTION_MODULES = ("listening", "reading", "writing", "speaking")
SECTION_TICKET_HOURS = 4  # bo'lim boshlangandan keyin natijani yuborish uchun beriladigan vaqt
BASIC_FULL_MOCK_LIMIT = FREE_SECTION_USES  # eski nom (moslik uchun)
PREMIUM_PRICE_UZS = 30000
CARD_NUMBER = "9860 1606 3961 3209"
CARD_NUMBER_RAW = "9860160639613209"
CARD_HOLDER = "Nuriddin Toshpo'latov"
CARD_TYPE = "Humo"

DEFAULT_SETTINGS = {
    "PORT": "8080",
    "SITE_URL": "",
    "WEBAPP_URL": "",
    "GOOGLE_CLIENT_ID": "",
    "GOOGLE_SITE_VERIFICATION": "",
    "TELEGRAM_BOT_TOKEN": "",
    "TELEGRAM_ADMIN_CHAT_ID": "",
    "GEMINI_API_KEY": "",
    "ELEVENLABS_API_KEY": "",
    "ELEVENLABS_VOICE_ID": "pNInz6obpgDQGcFmaJgB",
    "CLICK_MERCHANT_ID": "",
    "CLICK_SERVICE_ID": "",
    "PAYME_MERCHANT_ID": "",
    "ADMIN_PIN": "2026"
}


def _load_env_file():
    if not os.path.exists(ENV_FILE):
        return
    try:
        with open(ENV_FILE, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
    except Exception:
        pass


_load_env_file()


def get_settings():
    data = dict(DEFAULT_SETTINGS)
    if os.path.exists(SETTINGS_FILE):
        try:
            with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                saved = json.load(f)
                if isinstance(saved, dict):
                    for k, v in saved.items():
                        if k in data and v is not None:
                            data[k] = str(v)
        except Exception:
            pass
    for k in list(data.keys()):
        env_v = os.environ.get(k, "").strip()
        if env_v:
            data[k] = env_v
    return data


def save_settings(updates: dict):
    current = get_settings()
    for k, v in updates.items():
        if k in DEFAULT_SETTINGS and v is not None:
            current[k] = str(v).strip()
    with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
        json.dump(current, f, ensure_ascii=False, indent=2)
    return current
