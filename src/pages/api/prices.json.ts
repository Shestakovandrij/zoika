// Збирається в dist/api/prices.json. PHP-обробник бере звідси назви й ціни,
// щоб сума в Telegram не залежала від того, що надіслав браузер.
// Сир із варіантами витримки дає по позиції на кожен варіант: ключ `${slug}@${витримка}`,
// назва з витримкою в дужках. Той самий формат будує loadPrices у tools/order-message.mjs.
import type { APIRoute } from 'astro';
import { getCheeses } from '../../lib/cheeses';
import { variantLabelUk } from '../../lib/variants.mjs';

export const GET: APIRoute = async () => {
  const list = await getCheeses('uk');
  const data: Record<string, { title: string; weight_g: number; price_uah: number; status: string }> = {};
  for (const c of list) {
    if (!c.variants.length) {
      data[c.slug] = { title: c.title, weight_g: c.weight_g, price_uah: c.price_uah, status: c.status };
      continue;
    }
    for (const v of c.variants) {
      const title = `${c.title} (витримка ${variantLabelUk({ aging_from: v.from, aging_to: v.to })})`;
      data[v.id] = { title, weight_g: c.weight_g, price_uah: v.price_uah, status: c.status };
    }
  }
  return new Response(JSON.stringify(data, null, 1), { headers: { 'Content-Type': 'application/json' } });
};
