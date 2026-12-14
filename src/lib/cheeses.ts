import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from '../i18n';
import { href } from '../i18n';
import { variantKey, variantPiecePrice } from './variants.mjs';

type Raw = CollectionEntry<'cheeses'>['data'];

/** Варіант витримки: ціна за кг від клієнта й порахована ціна шматочка вагою weight_g. */
export type Variant = {
  key: string; // '6-12', '24'
  id: string; // ключ у кошику: 'chornyi-oksamyt@24'
  from: number;
  to?: number;
  price_kg: number;
  price_uah: number;
};

export type Cheese = Omit<Raw['uk'], 'variants' | 'price_uah'> & {
  url: string;
  /** Ціна за шматок; для сиру з варіантами — найменша з них (для «від … грн»). */
  price_uah: number;
  variants: Variant[];
  /** Усі значення витримки (для фільтра каталогу): [6, 12, 24, 36, 48] або [aging_months]. */
  agingAll: number[];
};

/** Українська частина — основа; англійська перекриває лише заповнені поля. */
export function localize(data: Raw, lang: Lang): Cheese {
  const base = data.uk;
  const tr = lang === 'en' && data.en ? data.en : {};
  const merged = { ...base } as Raw['uk'];
  for (const [k, v] of Object.entries(tr)) {
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    // етикетка: перекриваємо поле за полем, щоб неперекладені лишались українськими
    if (k === 'label' && v && typeof v === 'object') {
      const own = Object.fromEntries(Object.entries(v).filter(([, x]) => x));
      merged.label = { ...base.label, ...own } as Raw['uk']['label'];
      continue;
    }
    (merged as any)[k] = v;
  }
  // Ці поля спільні для обох мов, завжди беремо з uk.
  for (const k of ['slug', 'category', 'weight_g', 'aging_months', 'price_uah', 'variants', 'status', 'featured', 'sort'] as const) {
    (merged as any)[k] = base[k];
  }
  if (!merged.images?.length) merged.images = base.images;

  const variants: Variant[] = (base.variants ?? [])
    .map((v) => {
      const key = variantKey(v);
      return { key, id: `${base.slug}@${key}`, from: v.aging_from, to: v.aging_to || undefined, price_kg: v.price_kg, price_uah: variantPiecePrice(v, base.weight_g) };
    })
    .sort((a, b) => a.from - b.from);
  const price = variants.length ? Math.min(...variants.map((v) => v.price_uah)) : (base.price_uah ?? 0);
  const agingAll = variants.length
    ? [...new Set(variants.flatMap((v) => (v.to ? [v.from, v.to] : [v.from])))].sort((a, b) => a - b)
    : base.aging_months
      ? [base.aging_months]
      : [];

  return { ...merged, price_uah: price, variants, agingAll, url: href(lang, `/cheese/${base.slug}/`) };
}

export async function getCheeses(lang: Lang): Promise<Cheese[]> {
  const all = await getCollection('cheeses');
  return all.map((e) => localize(e.data, lang)).sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
}

/** Позиції для кошика й заявки: сир без варіантів — одна позиція (ключ = slug), з варіантами — по одній на витримку. */
export function orderItems(c: Cheese) {
  if (!c.variants.length) return [{ id: c.slug, variant: undefined as Variant | undefined, price_uah: c.price_uah }];
  return c.variants.map((v) => ({ id: v.id, variant: v as Variant | undefined, price_uah: v.price_uah }));
}

// Студійні фото на білому тлі готує tools/prep_cheese_photos.py, і вони завжди рівно 1600×1600.
// Решта (постановочні фото клієнта будь-яких пропорцій, зокрема квадратні) показуються як сцена на темному тлі.
export const isScenePhoto = (img: { width: number; height: number }) => !(img.width === 1600 && img.height === 1600);
