import type { APIRoute } from 'astro';
import { SITE } from '../site.config.mjs';
import { asset } from '../i18n';

// тимчасовий показ (SITE.noindex): пошуковикам закрито все
const rules = SITE.noindex ? 'Disallow: /' : `Disallow: ${asset('/admin/')}\nDisallow: ${asset('/api/')}`;

export const GET: APIRoute = () =>
  new Response(`User-agent: *\n${rules}\n\nSitemap: ${new URL(asset('/sitemap-index.xml'), SITE.url).href}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
