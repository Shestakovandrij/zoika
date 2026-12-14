// Повідомлення про заявку для Telegram: спільне для локальної імітації (tools/order-mock.mjs, `npm run dev`)
// і функції Vercel (api/order.mjs). Формат має збігатися з public/api/order.php (обробник для PHP-хостингу):
// змінюєте текст тут — змініть і там.
import fs from 'node:fs';
import path from 'node:path';
import { variantKey, variantLabelUk, variantPiecePrice } from '../src/lib/variants.mjs';

/** Назви, вага й ціни з контенту сайту (src/content/cheeses): сума не залежить від того, що надіслав браузер. */
export function loadPrices(root) {
  const dir = path.join(root, 'src/content/cheeses');
  const out = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).uk;
    const variants = Array.isArray(d.variants) ? d.variants : [];
    if (!variants.length) {
      out[d.slug] = { title: d.title, weight_g: d.weight_g, price_uah: d.price_uah };
      continue;
    }
    // як у src/pages/api/prices.json.ts: позиція на кожну витримку
    for (const v of variants) {
      out[`${d.slug}@${variantKey(v)}`] = {
        title: `${d.title} (витримка ${variantLabelUk(v)})`,
        weight_g: d.weight_g,
        price_uah: variantPiecePrice(v, d.weight_g),
      };
    }
  }
  return out;
}

/** Пастка для ботів: приховане поле заповнене або форму надіслали швидше ніж за 2 с. */
export const isBot = (d) => !!d.website || (d.elapsed !== undefined && d.elapsed < 2000);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => `${n.toLocaleString('uk-UA').replace(/ /g, ' ')} грн`;
const MESS = { telegram: 'Telegram', viber: 'Viber', whatsapp: 'WhatsApp', call: 'Телефонний дзвінок' };
const DELIV = { nova: 'Нова пошта', ukr: 'Укрпошта', meest: 'Meest', other: 'Інша' };
const KINDS = { wholesale: 'Гуртове замовлення', horeca: 'Ресторан / кафе (HoReCa)', shop: 'Магазин', gift: 'Подарункові набори', other: 'Інше' };

/** Текст повідомлення (HTML для Telegram). Кидає Error(назва поля), якщо дані неправильні. */
export function buildMessage(d, prices) {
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
