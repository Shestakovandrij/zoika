import { uk } from './uk';
import { en } from './en';
import { LOCALES, SITE } from '../site.config.mjs';

export type Lang = 'uk' | 'en';
export const dicts = { uk, en };
export const useT = (lang: Lang) => dicts[lang];

/** getStaticPaths для сторінок у src/pages/[...lang]/: "/" для uk і "/en/" для en (якщо увімкнено). */
export function langPaths() {
  return (LOCALES as Lang[]).map((l) => ({ params: { lang: l === 'uk' ? undefined : l } }));
}

export function getLang(param: string | undefined): Lang {
  return param === 'en' && SITE.enableEn ? 'en' : 'uk';
}

// Підпапка сайту без кінцевої косої: '' у корені домену, '/zoika' на GitHub Pages (див. site.config.mjs)
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');

/** Файл із public/ з урахуванням підпапки сайту. asset('/favicon.png') = '/zoika/favicon.png' на Pages. */
export function asset(path: string) {
  return `${BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Шлях без мовного префікса → шлях для мови. href('en', '/catalog/') = '/en/catalog/' (з підпапкою, якщо вона є). */
export function href(lang: Lang, path = '/') {
  const p = path.startsWith('/') ? path : `/${path}`;
  return asset(lang === 'uk' ? p : `/en${p}`);
}

export const otherLang = (lang: Lang): Lang => (lang === 'uk' ? 'en' : 'uk');

export function formatPrice(n: number, lang: Lang) {
  const num = new Intl.NumberFormat(lang === 'uk' ? 'uk-UA' : 'en-US').format(n);
  return `${num} ${dicts[lang].units.uah}`;
}

export function formatWeight(g: number, lang: Lang) {
  const d = dicts[lang].units;
  if (g >= 1000) return `${(g / 1000).toLocaleString(lang === 'uk' ? 'uk-UA' : 'en-US')} ${d.kg}`;
  return `${g} ${d.g}`;
}
