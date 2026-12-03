# NF IELTS — Telegram bot orqali Premium to'lov

## Tizim qanday ishlaydi
Foydalanuvchi to'lov arizasini yuboradi → ariza botga (adminga) keladi → admin ✅ bossa → sayt Premiumni avtomatik yoqadi.

## O'rnatish (qadamma-qadam)

### 1. Netlify'ga joylash
**GitHub orqali (tavsiya):** loyiha papkasini GitHub'ga yuklang → Netlify → *Add new site → Import from Git* → shu repo'ni tanlang. Sozlamalar `netlify.toml` dan o'zi olinadi.

**Yoki CLI orqali:**
```
npm install -g netlify-cli
netlify login
netlify deploy --prod
```
> Muhim: Netlify'ga papkani oddiy sudrab tashlash (drag & drop) funksiyalar uchun ishonchli emas.

### 2. Environment variables
Netlify → Site configuration → **Environment variables** → quyidagilarni qo'shing:

| Nomi | Qiymati |
|---|---|
| `BOT_TOKEN` | @BotFather bergan token |
| `ADMIN_CHAT_ID` | Sizning chat ID ingiz (raqam) |
| `WEBHOOK_SECRET` | O'zingiz o'ylab topgan uzun parol (faqat harf, raqam, `_` va `-`), masalan `nfielts_Xk29sLq7Pz41` |
| `PRICE_UZS` | (ixtiyoriy) narx, standart 30000 |
| `PREMIUM_DAYS` | (ixtiyoriy) muddat, standart 30 |

Qo'shgach **saytni qayta deploy qiling** (Deploys → Trigger deploy).

### 3. Botni saytga ulash (webhook) — bir marta
Brauzerda quyidagi manzilni o'zingizning qiymatlaringiz bilan ochasiz:

```
https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<SAYT-MANZILI>/api/telegram-webhook&secret_token=<WEBHOOK_SECRET>
```
`{"ok":true,"result":true,...}` chiqsa, tayyor.

### 4. Sinash
Saytda Premium → ariza yuboring. Botingizga xabar kelishi va ✅ bosganda sayt Premiumni yoqishi kerak.

## Qo'shimcha
- Botga `/start` yozsangiz, u sizning chat ID ingizni qaytaradi.
- Arizalar va premium holati Netlify Blobs'da saqlanadi (Netlify panelida: Blobs).
- Karta raqami va narxni o'zgartirish: `public/js/storage.js` dagi `ownerConfig`, va `PRICE_UZS` o'zgaruvchisi (ikkalasini bir xil qiling).
- Foydalanuvchi identifikatori brauzerda saqlanadi: brauzer ma'lumotlari tozalansa yoki boshqa qurilmadan kirsa, premiumni qayta ko'rmaydi.
