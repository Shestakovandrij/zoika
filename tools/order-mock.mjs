// Лише для `npm run dev`. Імітує public/api/order.php, бо PHP локально немає:
// перевіряє дані так само, друкує в консоль повідомлення, яке піде в Telegram,
// і відповідає { ok: true }.
// Якщо в site/.env задано TELEGRAM_BOT_TOKEN і TELEGRAM_CHAT_ID, повідомлення справді надсилається в бот.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadPrices() {
  const dir = path.join(ROOT, 'src/content/cheeses');
  const out = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).uk;
    out[d.slug] = { title: d.title, weight_g: d.weight_g, price_uah: d.price_uah };
  }
  return out;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => `${n.toLocaleString('uk-UA').replace(/ /g, ' ')} грн`;
const MESS = { telegram: 'Telegram', viber: 'Viber', whatsapp: 'WhatsApp', call: 'Телефонний дзвінок' };
const DELIV = { nova: 'Нова пошта', ukr: 'Укрпошта', meest: 'Meest', other: 'Інша' };
const KINDS = { wholesale: 'Гуртове замовлення', horeca: 'Ресторан / кафе (HoReCa)', shop: 'Магазин', gift: 'Подарункові набори', other: 'Інше' };

function build(d) {
  const str = (k, max) => String(d[k] ?? '').trim().slice(0, max);
  const name = str('name', 80);
  const phone = str('phone', 25);
  const digits = phone.replace(/\D/g, '');
  if (name.length < 2) throw new Error('name');
  if (digits.length < 9 || digits.length > 15) throw new Error('phone');
  const messenger = MESS[d.messenger] || MESS.telegram;
  const comment = str('comment', 1500);
  const when = new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', dateStyle: 'short', timeStyle: 'short' });
  const lang = d.lang === 'en' ? 'EN' : 'UA';
  let msg;
  if (d.type === 'custom') {
    if (comment.length < 5) throw new Error('comment');
    msg = `📦 <b>Індивідуальне замовлення</b>\n\n<b>Тип запиту:</b> ${esc(KINDS[d.kind] || KINDS.other)}\n`;
    if (str('volume', 120)) msg += `<b>Обсяг:</b> ${esc(str('volume', 120))}\n`;
    msg += `<b>Ім’я:</b> ${esc(name)}\n<b>Телефон:</b> ${esc(phone)}\n<b>Зв’язок:</b> ${messenger}\n<b>Запит:</b>\n${esc(comment)}\n`;
  } else {
    const prices = loadPrices();
    const city = str('city', 80);
    if (city.length < 2) throw new Error('city');
    if (!Array.isArray(d.items) || !d.items.length || d.items.length > 50) throw new Error('items');
    let total = 0;
    const lines = d.items.map((it) => {
      const p = prices[it.slug];
      const qty = Number(it.qty);
      if (!p || !Number.isInteger(qty) || qty < 1 || qty > 99) throw new Error('items');
      total += p.price_uah * qty;
      const w = p.weight_g >= 1000 ? `${p.weight_g / 1000} кг` : `${p.weight_g} г`;
      return `• ${esc(p.title)} — ${w} × ${qty} = <b>${money(p.price_uah * qty)}</b>`;
    });
    msg = `🧀 <b>Нова заявка з сайту</b>\n\n${lines.join('\n')}\n\n<b>Разом: ${money(total)}</b>`;
    msg += total >= 1500 ? ' (доставка безкоштовна)' : ` (до безкоштовної доставки бракує ${money(1500 - total)})`;
    msg += `\n\n<b>Ім’я:</b> ${esc(name)}\n<b>Телефон:</b> ${esc(phone)}\n<b>Зв’язок:</b> ${messenger}\n<b>Місто:</b> ${esc(city)}\n`;
    msg += `<b>Доставка:</b> ${DELIV[d.delivery] || DELIV.nova}${str('branch', 160) ? ', ' + esc(str('branch', 160)) : ''}\n`;
    if (comment) msg += `<b>Коментар:</b>\n${esc(comment)}\n`;
  }
  return `${msg}\n<i>Мова сайту: ${lang} · ${when}</i>`;
}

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
          if (d.website || (d.elapsed !== undefined && d.elapsed < 2000)) {
            console.log('\n[order-mock] спрацювала пастка для ботів, нічого не надсилаємо');
            return send(200, { ok: true });
          }
          let msg;
          try {
            msg = build(d);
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
