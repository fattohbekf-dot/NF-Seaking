import { getStore } from '@netlify/blobs';

export const PRICE = Number(process.env.PRICE_UZS || 30000);
export const PREMIUM_DAYS = Number(process.env.PREMIUM_DAYS || 30);

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });

export function stores() {
  return {
    payments: getStore({ name: 'payments', consistency: 'strong' }),
    users: getStore({ name: 'users', consistency: 'strong' }),
    receipts: getStore({ name: 'receipts', consistency: 'strong' })
  };
}

export async function tg(method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

export const esc = (s) =>
  String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function paymentText(p) {
  const when = new Date(p.createdAt).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' });
  return (
    `💳 <b>Yangi Premium ariza</b>\n\n` +
    `👤 Ism: <b>${esc(p.userName || 'Noma\'lum')}</b>\n` +
    `💳 Karta oxirgi 4 raqami: <code>${esc(p.last4)}</code>\n` +
    `🧾 Chek / ID: <code>${esc(p.receipt)}</code>\n` +
    `💰 Summa: <b>${Number(p.amount).toLocaleString('uz-UZ')} so'm</b>\n` +
    `🕒 ${esc(when)}\n` +
    `🆔 Ariza: <code>${esc(p.id)}</code>\n\n` +
    `Kartangizga pul tushganini tekshirib, tugmani bosing 👇`
  );
}
