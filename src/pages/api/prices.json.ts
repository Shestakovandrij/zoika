// Збирається в dist/api/prices.json. PHP-обробник бере звідси назви й ціни,
// щоб сума в Telegram не залежала від того, що надіслав браузер.
import type { APIRoute } from 'astro';
import { getCheeses } from '../../lib/cheeses';

export const GET: APIRoute = async () => {
  const list = await getCheeses('uk');
  const data = Object.fromEntries(
    list.map((c) => [c.slug, { title: c.title, weight_g: c.weight_g, price_uah: c.price_uah, status: c.status }]),
  );
  return new Response(JSON.stringify(data, null, 1), { headers: { 'Content-Type': 'application/json' } });
};
