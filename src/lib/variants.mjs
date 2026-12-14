// Варіанти витримки: спільні правила для сайту (lib/cheeses.ts, prices.json) і для обробника заявок
// (tools/order-message.mjs: імітація в `npm run dev` і функція Vercel). Звичайний JS, щоб працювало й без збірки.

/** Ключ варіанта: '24' або '6-12'. У кошику позиція має ключ `${slug}@${key}`. */
export const variantKey = (v) => (v.aging_to && v.aging_to !== v.aging_from ? `${v.aging_from}-${v.aging_to}` : `${v.aging_from}`);

/** Ціна шматочка вагою weightG за ціною за кг, округлена до гривні. */
export const variantPiecePrice = (v, weightG) => Math.round((Number(v.price_kg) * Number(weightG)) / 1000);

/** Підпис витримки для повідомлення в Telegram: «6–12 міс.», «24 міс.». */
export const variantLabelUk = (v) =>
  `${v.aging_to && v.aging_to !== v.aging_from ? `${v.aging_from}–${v.aging_to}` : v.aging_from} міс.`;
