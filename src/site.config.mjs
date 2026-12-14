// Головні налаштування сайту. Змінюються тут, без правок у компонентах.
// Збірка для тимчасового показу (GitHub Pages, .github/workflows/pages.yml) підміняє адресу змінними оточення:
// SITE_URL (домен), BASE_PATH (підпапка, напр. /zoika), SITE_NOINDEX=1 (сторінки не індексуються пошуковиками),
// ORDER_ENDPOINT (куди форма надсилає заявки).
const env = typeof process !== 'undefined' ? process.env : {};
export const SITE = {
  // [уточнити] тимчасовий домен, потім домен клієнта. Потрібен для canonical, sitemap, OG.
  url: env.SITE_URL || 'https://zoika.example.com',
  // Підпапка, в якій лежить сайт ('/' — корінь домену).
  base: env.BASE_PATH || '/',
  // true = заборонити індексацію (тимчасовий показ клієнту).
  noindex: env.SITE_NOINDEX === '1',
  // Англійська версія. false = EN-сторінки не збираються, перемикач мов зникає.
  enableEn: true,
  // Куди форма надсилає заявки (PHP-обробник у public/api/).
  // На Vercel збірка ставить ORDER_ENDPOINT=/api/order (функція api/order.mjs), бо PHP там не виконується.
  orderEndpoint: env.ORDER_ENDPOINT || '/api/order.php',
  // Безкоштовна доставка від цієї суми, грн.
  freeShippingFrom: 1500,
};

export const LOCALES = SITE.enableEn ? ['uk', 'en'] : ['uk'];
export const DEFAULT_LOCALE = 'uk';
