import { json, stores, tg, paymentText, PRICE } from '../lib/common.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "Noto'g'ri so'rov" }, 400); }

  const userId = String(body.userId || '').trim();
  const userName = String(body.userName || '').trim().slice(0, 60);
  const last4 = String(body.senderLast4 || '').trim();
  const receipt = String(body.receiptRef || '').trim().slice(0, 60);

  if (!/^[\w-]{16,64}$/.test(userId)) return json({ error: "Foydalanuvchi aniqlanmadi. Sahifani yangilang." }, 400);
  if (!/^\d{4}$/.test(last4)) return json({ error: 'Karta oxirgi 4 ta raqamini to\'g\'ri kiriting.' }, 400);
  if (receipt.length < 4) return json({ error: 'Chek / tranzaksiya ID ni kiriting.' }, 400);

  const { payments, users, receipts } = stores();
  const user = (await users.get(userId, { type: 'json' })) || {};

  if (user.lastStatus === 'pending') {
    return json({ error: "Oldingi arizangiz hali ko'rib chiqilmoqda. Iltimos, kuting." }, 409);
  }

  const receiptKey = encodeURIComponent(receipt.toLowerCase().replace(/\s+/g, ''));
  if (await receipts.get(receiptKey)) {
    return json({ error: 'Bu chek raqami avval yuborilgan.' }, 409);
  }

  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const record = {
    id, userId, userName, last4, receipt, receiptKey,
    amount: PRICE, status: 'pending', createdAt: new Date().toISOString()
  };

  await payments.setJSON(id, record);
  await receipts.set(receiptKey, id);
  await users.setJSON(userId, { ...user, lastPaymentId: id, lastStatus: 'pending' });

  const sent = await tg('sendMessage', {
    chat_id: process.env.ADMIN_CHAT_ID,
    text: paymentText(record),
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [[
        { text: '✅ Tasdiqlash', callback_data: `ok:${id}` },
        { text: '❌ Rad etish', callback_data: `no:${id}` }
      ]]
    }
  });

  if (!sent.ok) {
    // Botga yetkazilmadi: hammasini qaytaramiz, foydalanuvchi qayta urinib ko'ra oladi
    await receipts.delete(receiptKey);
    await payments.delete(id);
    await users.setJSON(userId, { ...user, lastStatus: user.lastStatus === 'pending' ? null : user.lastStatus });
    console.error('Telegram sendMessage failed:', JSON.stringify(sent));
    return json({ error: "Arizani adminga yuborib bo'lmadi. Birozdan so'ng qayta urinib ko'ring." }, 502);
  }

  return json({ ok: true, id }, 201);
};

export const config = { path: '/api/payments' };
