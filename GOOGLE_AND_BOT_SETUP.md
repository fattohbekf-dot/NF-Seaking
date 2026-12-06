# NF CEFR — Ishga Tushirish, Telegram Mini App va Google Qo'llanmasi

Barcha maxfiy kalitlar (Bot Token, Google Client ID, Gemini Key) faqat `.env` faylida (kod ichida) saqlanadi — sayt interfeysida ko'rinmaydi.

## 1. Saytni ishga tushirish
- [start_nf_sever.bat](start_nf_sever.bat) ga ikki marta bosing -> `http://localhost:8080` ochiladi.
- Sozlash uchun `.env.example` faylidan nusxa olib `.env` nomli fayl yarating va qiymatlarni kiriting.

---

## 2. Telegram Bot + Mini App ("Открыть" tugmasi) va To'lov tasdiqlash
1. `@BotFather` da bot yarating (`TELEGRAM_BOT_TOKEN` ni `.env` ga yozing).
2. Saytni HTTPS hostingga (Render, Railway yoki VPS) joylaganingizda olingan manzilni `.env` dagi `WEBAPP_URL=https://sizning-manzilingiz` ga kiriting.
3. Server ishga tushganda:
   - Botga `/start` bosilganda foydalanuvchiga **`🚀 Открыть (NF CEFR)`** Mini App tugmasi chiqadi va foydalanuvchi Telegramdan chiqmasdan saytdan foydalanishi mumkin.
   - Birinchi `/start` yuborgan adminning Chat ID si avtomatik `TELEGRAM_ADMIN_CHAT_ID` sifatida saqlanadi.
   - Foydalanuvchi 30,000 so'm to'lov yuborganda botga **`✅ Подтвердить (Premium ochish)`** / **`❌ Rad etish`** tugmalari boradi.

---

## 3. Google bilan kirish va Google Search Console
1. **Google Login**: [Google Cloud Console](https://console.cloud.google.com/) dan Web OAuth Client ID olib `.env` dagi `GOOGLE_CLIENT_ID` ga yozing.
2. **Google Search Console**:
   - Saytda `/robots.txt`, `/sitemap.xml`, `/manifest.json` va `schema.org` JSON-LD avtomatik domen asosida ishlaydi.
   - Search Console dagi HTML verification kodini `.env` dagi `GOOGLE_SITE_VERIFICATION` ga kiriting va Sitemap sifatida `https://sizning-domeningiz/sitemap.xml` ni yuboring.
