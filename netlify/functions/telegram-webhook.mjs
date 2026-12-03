import { json, stores, tg, paymentText, esc, PREMIUM_DAYS } from '../lib/common.mjs';

const ok = () => new Response('ok');

export default async (req) => {
  if (req.method !== 'POST') return ok();

  // Faqat Telegramdan kelgan so'rovlarni qabul qilamiz
  if (req.headers.get('x-telegram-bot-api-secret-token') !== process.env.WEBHOOK_SECRET) {
    return new Response('forbidden', { status: 403 });
  }

  const update = await req.json().catch(() => ({}));

  // /start yoki /id — chat ID ni ko'rsatadi (admin ID ni bilish uchun qulay)
  if (update.message?.text && /^\/(start|id)\b/.test(update.message.text)) {
    await tg('sendMessage', {
      chat_id: update.message.chat.id,
      text: `Sizning chat ID: <code>${esc(update.message.from.id)}</code>`,
      parse_mode: 'HTML'
    });
    return ok();
  }

  const cb = update.callback_query;
  if (!cb) return ok();

  // Faqat admin tugmalarni bosa oladi
  if (String(cb.from.id) !== String(process.env.ADMIN_CHAT_ID)) {
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Ruxsat yo\'q', show_alert: true });
    return ok();
  }

  const [action, id] = String(cb.data || '').split(':');
  const { payments, users, receipts } = stores();
  const record = await payments.get(id, { type: 'json' });

  if (!record) {
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Ariza topilmadi', show_alert: true });
    return ok();
  }
  if (record.status !== 'pending') {
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: `Allaqachon: ${record.status}`, show_alert: true });
    return ok();
  }

  const user = (await users.get(record.userId, { type: 'json' })) || {};
  let verdict;

  if (action === 'ok') {
    const now = Date.now();
    const base = user.premiumUntil && new Date(user.premiumUntil).getTime() > now
      ? new Date(user.premiumUntil).getTime() : now;
    const until = new Date(base + PREMIUM_DAYS * 86400000).toISOString();
    record.status = 'approved';
    await users.setJSON(record.userId, { ...user, premiumUntil: until, lastStatus: 'approved', lastPaymentId: id });
    verdict = `✅ <b>TASDIQLANDI</b> — Premium ${esc(new Date(until).toLocaleDateString('uz-UZ'))} gacha`;
  } else if (action === 'no') {
    record.status = 'rejected';
    await users.setJSON(record.userId, { ...user, lastStatus: 'rejected', lastPaymentId: id });
    if (record.receiptKey) await receipts.delete(record.receiptKey);
    verdict = '❌ <b>RAD ETILDI</b>';
  } else {
    return ok();
  }

  record.decidedAt = new Date().toISOString();
  await payments.setJSON(id, record);

  await tg('editMessageText', {
    chat_id: cb.message.chat.id,
    message_id: cb.message.message_id,
    text: `${paymentText(record)}\n\n${verdict}`.replace('Kartangizga pul tushganini tekshirib, tugmani bosing 👇\n\n', ''),
    parse_mode: 'HTML'
  });
  await tg('answerCallbackQuery', { callback_query_id: cb.id, text: action === 'ok' ? 'Tasdiqlandi ✅' : 'Rad etildi ❌' });

  return ok();
};

export const config = { path: '/api/telegram-webhook' };
