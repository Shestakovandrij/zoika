// Обробник заявок для Vercel (аналог public/api/order.php, бо Vercel не виконує PHP).
// Сайт надсилає сюди POST, якщо збирався з ORDER_ENDPOINT=/api/order (див. vercel.json і src/site.config.mjs).
// Токен і чат беруться зі змінних оточення проєкту на Vercel (Settings → Environment Variables):
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, необов'язково ALLOWED_ORIGINS (через кому).
// Обмеження частоти, як у PHP, тут немає: функція не має постійного сховища. Від ботів захищає пастка (isBot).
import { buildMessage, loadPrices, isBot } from '../tools/order-message.mjs';

const send = (res, code, body) => res.status(code).setHeader('Cache-Control', 'no-store').json(body);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { ok: false, error: 'method' });
  }
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat, ALLOWED_ORIGINS: origins = '' } = process.env;
  if (!token || !chat) {
    console.error('zoika order: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID не задано');
    return send(res, 500, { ok: false, error: 'config' });
  }
  const allowed = origins.split(',').map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.origin || '';
  if (allowed.length && origin && !allowed.includes(origin)) return send(res, 403, { ok: false, error: 'origin' });

  let d = req.body;
  if (typeof d === 'string') {
    try { d = JSON.parse(d); } catch { d = null; }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return send(res, 400, { ok: false, error: 'json' });
  if (isBot(d)) return send(res, 200, { ok: true });

  let msg;
  try {
    msg = buildMessage(d, loadPrices(process.cwd()));
  } catch (e) {
    return send(res, 422, { ok: false, error: 'invalid', field: e.message });
  }

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: msg, parse_mode: 'HTML', disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000),
    });
    const j = await r.json();
    if (!j.ok) {
      console.error('zoika order: telegram', r.status, j.description);
      return send(res, 502, { ok: false, error: 'telegram' });
    }
  } catch (e) {
    console.error('zoika order: telegram недоступний', e.message);
    return send(res, 502, { ok: false, error: 'telegram' });
  }
  return send(res, 200, { ok: true });
}
