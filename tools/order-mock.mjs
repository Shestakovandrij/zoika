// Лише для `npm run dev`. Імітує public/api/order.php, бо PHP локально немає:
// перевіряє дані так само, друкує в консоль повідомлення, яке піде в Telegram,
// і відповідає { ok: true }.
// Якщо в site/.env задано TELEGRAM_BOT_TOKEN і TELEGRAM_CHAT_ID, повідомлення справді надсилається в бот.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMessage, loadPrices, isBot } from './order-message.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function orderMock() {
  try {
    process.loadEnvFile?.(path.join(ROOT, '.env'));
  } catch {
    /* .env немає: просто друкуємо в консоль */
  }
  return {
    name: 'zoika-order-mock',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/order.php', (req, res) => {
        const send = (code, body) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return send(405, { ok: false, error: 'method' });
        let raw = '';
        req.on('data', (c) => (raw += c));
        req.on('end', async () => {
          let d;
          try {
            d = JSON.parse(raw);
          } catch {
            return send(400, { ok: false, error: 'json' });
          }
          if (isBot(d)) {
            console.log('\n[order-mock] спрацювала пастка для ботів, нічого не надсилаємо');
            return send(200, { ok: true });
          }
          let msg;
          try {
            msg = buildMessage(d, loadPrices(ROOT));
          } catch (e) {
            return send(422, { ok: false, error: 'invalid', field: e.message });
          }
          console.log('\n[order-mock] повідомлення для Telegram:\n' + '-'.repeat(48) + '\n' + msg + '\n' + '-'.repeat(48));
          const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
          if (token && chat) {
            try {
              const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chat_id: chat, text: msg, parse_mode: 'HTML', disable_web_page_preview: true }),
              });
              const j = await r.json();
              console.log('[order-mock] Telegram:', j.ok ? 'надіслано' : j.description);
              if (!j.ok) return send(502, { ok: false, error: 'telegram' });
            } catch (e) {
              console.log('[order-mock] Telegram недоступний:', e.message);
              return send(502, { ok: false, error: 'telegram' });
            }
          }
          send(200, { ok: true });
        });
      });
    },
  };
}
