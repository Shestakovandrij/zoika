import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from '../i18n';
import { href } from '../i18n';

type Raw = CollectionEntry<'cheeses'>['data'];
export type Cheese = Raw['uk'] & { url: string };

/** Українська частина — основа; англійська перекриває лише заповнені поля. */
export function localize(data: Raw, lang: Lang): Cheese {
  const base = data.uk;
  const tr = lang === 'en' && data.en ? data.en : {};
  const merged = { ...base } as Raw['uk'];
  for (const [k, v] of Object.entries(tr)) {
    if (v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)) (merged as any)[k] = v;
  }
  // Ці поля спільні для обох мов, завжди беремо з uk.
  for (const k of ['slug', 'category', 'weight_g', 'aging_months', 'price_uah', 'status', 'featured', 'sort'] as const) {
    (merged as any)[k] = base[k];
  }
  if (!merged.images?.length) merged.images = base.images;
  return { ...merged, url: href(lang, `/cheese/${base.slug}/`) };
}

export async function getCheeses(lang: Lang): Promise<Cheese[]> {
  const all = await getCollection('cheeses');
  return all.map((e) => localize(e.data, lang)).sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
}
