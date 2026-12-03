import { json, stores } from '../lib/common.mjs';

export default async (req) => {
  const userId = new URL(req.url).searchParams.get('userId') || '';
  if (!/^[\w-]{16,64}$/.test(userId)) return json({ error: 'userId noto\'g\'ri' }, 400);

  const { users } = stores();
  const user = (await users.get(userId, { type: 'json' })) || {};
  const premium = !!user.premiumUntil && new Date(user.premiumUntil) > new Date();

  return json({
    premium,
    premiumUntil: premium ? user.premiumUntil : null,
    lastStatus: user.lastStatus || null,
    lastPaymentId: user.lastPaymentId || null
  });
};

export const config = { path: '/api/status' };
