import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { SITE } from './src/site.config.mjs';
import { orderMock } from './tools/order-mock.mjs';

export default defineConfig({
  site: SITE.url,
  base: SITE.base,
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/admin/'),
      i18n: SITE.enableEn
        ? { defaultLocale: 'uk', locales: { uk: 'uk-UA', en: 'en' } }
        : undefined,
    }),
  ],
  image: { responsiveStyles: false },
  vite: {
    // Лише для `npm run dev`: імітує api/order.php, бо PHP локально немає.
    plugins: [orderMock()],
  },
});
