// Увесь інтерактив сайту: кошик-заявка, форми, фільтр каталогу, меню, галерея.
// Без фреймворків. Дані про сири й тексти приходять з JSON у <body> (див. layouts/Base.astro).

// v: підпис варіанта витримки («Витримка: 24 міс.»), якщо сир продається з вибором витримки
type Product = { t: string; p: number; w: number; u: string; i?: string; v?: string };
type Config = {
  lang: 'uk' | 'en';
  endpoint: string;
  freeFrom: number;
  s: Record<string, string>;
};

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel));

const readJson = <T,>(id: string, fallback: T): T => {
  try {
    return JSON.parse(document.getElementById(id)?.textContent || '') as T;
  } catch {
    return fallback;
  }
};

const products = readJson<Record<string, Product>>('zoika-products', {});
const cfg = readJson<Config>('zoika-config', { lang: 'uk', endpoint: '/api/order.php', freeFrom: 1500, s: {} });
const S = cfg.s;
const nf = new Intl.NumberFormat(cfg.lang === 'uk' ? 'uk-UA' : 'en-US');
// Іконки Lucide (minus / plus) для кнопок кількості в кошику — ті самі, що в components/Icon.astro
const svgIcon = (inner: string) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ICON_MINUS = svgIcon('<path d="M5 12h14"/>');
const ICON_PLUS = svgIcon('<path d="M5 12h14"/><path d="M12 5v14"/>');
const money = (n: number) => `${nf.format(n)} ${S.uah}`;
const weight = (g: number) => (g >= 1000 ? `${nf.format(g / 1000)} ${S.kg}` : `${g} ${S.g}`);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const clampQty = (n: number) => Math.max(1, Math.min(99, Math.round(Number.isFinite(n) ? n : 1)));

/* ------------------------------------------------------------------ кошик */
const KEY = 'zoika-cart-v1';
type Cart = Record<string, number>;

function load(): Cart {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out: Cart = {};
    for (const [slug, q] of Object.entries(raw)) if (products[slug]) out[slug] = clampQty(Number(q));
    return out;
  } catch {
    return {};
  }
}
let cart: Cart = load();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cart));
  } catch {
    /* приватний режим або заблоковане сховище: кошик живе до перезавантаження */
  }
  render();
}

const lines = () => Object.entries(cart).map(([slug, qty]) => ({ slug, qty, ...products[slug] }));
const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
const total = () => lines().reduce((a, l) => a + l.p * l.qty, 0);

function add(slug: string, qty: number) {
  if (!products[slug]) return;
  cart[slug] = clampQty((cart[slug] || 0) + qty);
  save();
  $$('[data-cart-count]').forEach((badge) => {
    badge.classList.remove('bump');
    void badge.offsetWidth;
    badge.classList.add('bump');
  });
}

function render() {
  const n = count();
  $$('[data-cart-count]').forEach((el) => {
    el.textContent = String(n);
    el.hidden = n === 0;
  });
  $$('[data-cart-open][data-aria-prefix]').forEach((el) => el.setAttribute('aria-label', `${el.dataset.ariaPrefix}${n}`));

  const drawer = $('[data-drawer]');
  if (!drawer) return;
  drawer.classList.toggle('is-empty', n === 0);

  const list = $('[data-cart-list]', drawer)!;
  list.innerHTML = lines()
    .map(
      (l) => `<li class="cart-item" data-line="${esc(l.slug)}">
        <a class="cart-item-img" href="${esc(l.u)}" tabindex="-1" aria-hidden="true">${l.i ? `<img src="${esc(l.i)}" alt="" width="72" height="72" loading="lazy" decoding="async">` : ''}</a>
        <a class="cart-item-title" href="${esc(l.u)}">${esc(l.t)}</a>
        <span class="cart-item-sum">${money(l.p * l.qty)}</span>
        <span class="cart-item-meta">${l.v ? `<span class="cart-item-variant">${esc(l.v)}</span>` : ''}${weight(l.w)} · ${money(l.p)} / ${S.pcs}</span>
        <div class="cart-item-ctrl">
          <div class="qty" data-qty>
            <button type="button" data-qty-step="-1" aria-label="${esc(S.less)}">${ICON_MINUS}</button>
            <input type="number" inputmode="numeric" min="1" max="99" value="${l.qty}" aria-label="${esc(S.qty)}: ${esc(l.t)}" data-qty-input data-line-qty>
            <button type="button" data-qty-step="1" aria-label="${esc(S.more)}">${ICON_PLUS}</button>
          </div>
          <button type="button" class="cart-item-remove" data-remove="${esc(l.slug)}">${esc(S.remove)}</button>
        </div>
      </li>`,
    )
    .join('');

  const sum = total();
  $('[data-cart-total]', drawer)!.textContent = money(sum);
  const left = Math.max(0, cfg.freeFrom - sum);
  $('[data-ship-text]', drawer)!.textContent = left > 0 ? S.freeLeft.replace('{sum}', money(left)) : S.freeDone;
  ($('[data-ship-bar]', drawer) as HTMLElement).style.width = `${Math.min(100, (sum / cfg.freeFrom) * 100)}%`;

  const mini = $('[data-cart-mini]', drawer);
  if (mini) {
    mini.innerHTML = n
      ? `<ul>${lines().map((l) => `<li>${esc(l.t)}${l.v ? ` (${esc(l.v.toLowerCase())})` : ''} × ${l.qty}</li>`).join('')}</ul><p>${esc(S.total)}: ${money(sum)}</p>`
      : '';
  }
}

/* ------------------------------------------------------------------ drawer */
const drawer = $<HTMLDialogElement>('[data-drawer]');

function setView(view: 'cart' | 'form' | 'success') {
  if (!drawer) return;
  if (view === 'form' && count() === 0) view = 'cart';
  drawer.dataset.view = view;
  const panel = $(`[data-view-panel="${view}"]`, drawer);
  panel?.scrollTo(0, 0);
  if (view === 'form') ($('input[name="name"]', drawer) as HTMLInputElement | null)?.focus();
  if (view === 'success') panel?.focus();
}

function openDrawer(view: 'cart' | 'form' = 'cart') {
  if (!drawer) return;
  hideToast();
  setView(view);
  if (!drawer.open) drawer.showModal();
}
function closeDrawer() {
  drawer?.close();
}
drawer?.addEventListener('click', (e) => {
  if (e.target === drawer) closeDrawer(); // клік по затемненню
});
drawer?.addEventListener('close', () => {
  if (drawer.dataset.view === 'success') drawer.dataset.view = 'cart';
});

/* ------------------------------------------------------------------ toast */
const toast = $('[data-toast]');
let toastTimer: number | undefined;
function showToast() {
  if (!toast) return;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hideToast, 3500);
}
function hideToast() {
  if (toast) toast.hidden = true;
}

/* ------------------------------------------------------------------ кліки */
document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>(
    '[data-add],[data-order-now],[data-qty-step],[data-cart-open],[data-drawer-close],[data-view-go],[data-remove]',
  );
  if (!el) return;

  if (el.dataset.qtyStep) {
    const input = $<HTMLInputElement>('[data-qty-input]', el.closest('[data-qty]')!)!;
    input.value = String(clampQty(Number(input.value) + Number(el.dataset.qtyStep)));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  if (el.dataset.add || el.dataset.orderNow) {
    const slug = (el.dataset.add || el.dataset.orderNow)!;
    const scope = el.closest('[data-buy]');
    const input = scope ? $<HTMLInputElement>('[data-qty-input]', scope) : null;
    add(slug, clampQty(Number(input?.value || 1)));
    if (input) input.value = '1';
    if (el.dataset.orderNow) {
      openDrawer('form');
      return;
    }
    // якщо в кнопці є іконка, міняємо лише підпис ([data-add-label]), а не весь вміст
    const labelEl = $<HTMLElement>('[data-add-label]', el) || el;
    // зберігаємо розмітку, а не текст: у картці підпис має повний і короткий (телефон) варіанти
    // (повторне натискання, поки видно «Додано», не має запам'ятати «Додано» як підпис)
    const label = (labelEl.dataset.label ??= labelEl.innerHTML);
    el.classList.add('is-added');
    labelEl.textContent = el.dataset.addedLabel || S.added;
    setTimeout(() => {
      el.classList.remove('is-added');
      labelEl.innerHTML = label;
    }, 1400);
    showToast();
    return;
  }
  if (el.dataset.remove) {
    delete cart[el.dataset.remove];
    save();
    return;
  }
  if (el.hasAttribute('data-cart-open')) return openDrawer('cart');
  if (el.hasAttribute('data-drawer-close')) return closeDrawer();
  if (el.dataset.viewGo) return setView(el.dataset.viewGo as 'cart' | 'form');
});

document.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (!input.matches('[data-qty-input]')) return;
  input.value = String(clampQty(Number(input.value)));
  const line = input.closest<HTMLElement>('[data-line]');
  if (line && input.matches('[data-line-qty]')) {
    // Після перемальовування повертаємо фокус на той самий елемент (поле або кнопку −/+).
    const step = (document.activeElement as HTMLElement | null)?.dataset?.qtyStep;
    const slug = line.dataset.line!;
    cart[slug] = Number(input.value);
    save();
    const row = $(`[data-line="${CSS.escape(slug)}"]`);
    (step ? $<HTMLElement>(`[data-qty-step="${step}"]`, row!) : $<HTMLElement>('[data-line-qty]', row!))?.focus();
  }
});

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    cart = load();
    render();
  }
});

/* ------------------------------------------------------------------ форми */
function validate(form: HTMLFormElement) {
  let firstBad: HTMLElement | null = null;
  for (const field of $$<HTMLInputElement | HTMLTextAreaElement>('[data-err]', form)) {
    let ok = field.checkValidity() && field.value.trim().length >= Number(field.getAttribute('minlength') || 1);
    if (ok && field.name === 'phone') {
      const digits = field.value.replace(/\D/g, '');
      ok = digits.length >= 9 && digits.length <= 15;
    }
    const err = document.getElementById(field.getAttribute('aria-describedby') || '');
    field.setAttribute('aria-invalid', String(!ok));
    if (err) err.textContent = ok ? '' : field.dataset.err || '';
    if (!ok && !firstBad) firstBad = field;
  }
  firstBad?.focus();
  return !firstBad;
}

async function submit(form: HTMLFormElement, payload: Record<string, unknown>) {
  const btn = $<HTMLButtonElement>('button[type="submit"]', form)!;
  const status = $('[data-form-status]', form)!;
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = btn.dataset.sendingLabel || '…';
  status.textContent = '';
  status.removeAttribute('data-kind');
  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || String(res.status));
    return true;
  } catch {
    status.dataset.kind = 'error';
    status.textContent = S.error;
    return false;
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

const startedAt = Date.now();
const formData = (form: HTMLFormElement) => Object.fromEntries(new FormData(form).entries()) as Record<string, string>;

$$<HTMLFormElement>('[data-order-form]').forEach((form) =>
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(form) || count() === 0) return;
    const ok = await submit(form, {
      type: 'order',
      lang: cfg.lang,
      elapsed: Date.now() - startedAt,
      items: lines().map((l) => ({ slug: l.slug, qty: l.qty })),
      ...formData(form),
    });
    if (ok) {
      cart = {};
      save();
      form.reset();
      setView('success');
    }
  }),
);

/* ------------------------------------------------------------------ попап «Індивідуальне замовлення» */
// Будь-яке посилання на #custom-order відкриває попап (components/CustomOrderModal.astro); ?kind=… у посиланні
// одразу обирає тип запиту. Без JS посилання веде до форми на головній.
const cmodal = $<HTMLDialogElement>('[data-cmodal]');
function openCustom(kind?: string | null) {
  if (!cmodal) return;
  if (drawer?.open) drawer.close();
  cmodal.dataset.state = 'form';
  if (kind) {
    const radio = $<HTMLInputElement>(`input[name="kind"][value="${CSS.escape(kind)}"]`, cmodal);
    if (radio) radio.checked = true;
  }
  if (!cmodal.open) cmodal.showModal();
  $<HTMLElement>('.cm-scroll', cmodal)?.scrollTo(0, 0);
}
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href*="#custom-order"]');
  if (!a || !cmodal || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  openCustom(new URL(a.href, location.href).searchParams.get('kind'));
});
cmodal?.addEventListener('click', (e) => {
  const t = e.target as Element;
  if (t === cmodal || t.closest('[data-cmodal-close]')) cmodal.close(); // клік по затемненню або «закрити»
});
cmodal?.addEventListener('close', () => {
  cmodal.dataset.state = 'form';
});

// ?kind=gift у посиланні (напр. з плитки «Подарункові набори») одразу обирає потрібний тип запиту у формі
const kindParam = new URLSearchParams(location.search).get('kind');
if (kindParam) {
  const radio = $<HTMLInputElement>(`[data-custom-form] input[name="kind"][value="${CSS.escape(kindParam)}"]`);
  if (radio) radio.checked = true;
}

$$<HTMLFormElement>('[data-custom-form]').forEach((form) =>
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(form)) return;
    const ok = await submit(form, { type: 'custom', lang: cfg.lang, elapsed: Date.now() - startedAt, ...formData(form) });
    if (ok && form.closest('[data-cmodal]')) {
      // у попапі — екран подяки в тому самому вікні; форма скидається для наступного запиту
      form.reset();
      cmodal!.dataset.state = 'done';
      $<HTMLElement>('[data-cmodal-done]', cmodal!)?.focus();
    } else if (ok) {
      const done = document.createElement('div');
      done.className = 'custom-done';
      done.setAttribute('role', 'status');
      done.tabIndex = -1;
      done.innerHTML = `<p>${esc(S.customSuccess)}</p>`;
      form.replaceWith(done);
      done.focus();
    }
  }),
);

// Прибираємо повідомлення про помилку, щойно людина виправляє поле.
document.addEventListener('input', (e) => {
  const f = e.target as HTMLInputElement;
  if (f.getAttribute('aria-invalid') === 'true') {
    f.removeAttribute('aria-invalid');
    const err = document.getElementById(f.getAttribute('aria-describedby') || '');
    if (err) err.textContent = '';
  }
});

/* ------------------------------------------------------------------ шапка */
const header = $('[data-header]');
const onScroll = () => header?.classList.toggle('is-scrolled', window.scrollY > 8);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

// нижнє меню телефона з'являється з другого блоку: коли перший блок сторінки
// піднявся вище за 60% висоти екрана (тобто другий уже займає помітну частину кадру)
const tabbar = $('[data-tabbar]');
const firstBlock = $('main')?.firstElementChild as HTMLElement | null;
if (tabbar) {
  const onTabScroll = () => {
    const bottom = firstBlock ? firstBlock.getBoundingClientRect().bottom : 0;
    tabbar.classList.toggle('is-shown', bottom < window.innerHeight * 0.6);
  };
  onTabScroll();
  window.addEventListener('scroll', onTabScroll, { passive: true });
  window.addEventListener('resize', onTabScroll, { passive: true });
  // фокус із клавіатури завжди показує меню
  tabbar.addEventListener('focusin', () => tabbar.classList.toggle('is-shown', true));
}

// індикатор стрічки-слайдера (телефон): крапка на кожну картку, активна — витягнута
$$('[data-slider]').forEach((track) => {
  const dots = track.parentElement?.querySelector<HTMLElement>('[data-slider-dots]');
  const items = Array.from(track.children) as HTMLElement[];
  if (!dots || items.length < 2) return;
  dots.innerHTML = items.map(() => '<span></span>').join('');
  const marks = Array.from(dots.children);
  const update = () => {
    const max = track.scrollWidth - track.clientWidth;
    const step = items[1].offsetLeft - items[0].offsetLeft || 1;
    const i = track.scrollLeft >= max - 4 ? items.length - 1 : Math.round(track.scrollLeft / step);
    marks.forEach((m, k) => m.classList.toggle('is-on', k === i));
  };
  update();
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update, { passive: true });
});

const burger = $('[data-burger]');
const nav = $('[data-nav]');
const setMenu = (open: boolean) => {
  burger?.setAttribute('aria-expanded', String(open));
  nav?.classList.toggle('is-open', open);
  header?.classList.toggle('menu-open', open);
  // поки меню відкрите, сторінка під затемненням не гортається
  document.body.classList.toggle('menu-lock', open);
};
$('[data-nav-backdrop]')?.addEventListener('click', () => setMenu(false));
// на десктопній ширині бургера немає: відкрите меню закриваємо, щоб не лишилося блокування прокрутки
matchMedia('(min-width: 981px)').addEventListener('change', (e) => e.matches && setMenu(false));
burger?.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
nav?.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('a')) setMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && burger?.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    burger.focus();
  }
});

/* ------------------------------------------------------------------ поява блоків */
// data-draw: контурні малюнки «Ферма в лініях», що домальовуються при появі
const revealEls = $$('[data-reveal], [data-draw]');
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      }),
    { rootMargin: '0px 0px -8% 0px' },
  );
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('is-in'));
}

/* ------------------------------------------------------------------ hero: текст заходить за хмари й гори */
// --hp: прогрес прокрутки 0…1 (рух шарів).
// --edge: відстань від верху блоку з текстом до гребеня пагорбів; --band: ширина зони, де текст світлішає.
// Маска в CSS робить світлішою лише ту частину тексту, що підходить до гребеня: спершу кнопку, потім букви.
const hero = $('[data-hero]');
const heroSky = $('.hero-sky', hero ?? document);
const hills = $('[data-crest]', hero ?? document);
if (hero && heroSky && hills && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const crest = parseFloat(hills.dataset.crest || '0.27');
  let frame = 0;
  const update = () => {
    frame = 0;
    const p = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.55)));
    hero.style.setProperty('--hp', p.toFixed(3));
    const h = hills.getBoundingClientRect();
    const edge = h.top + h.height * crest - heroSky.getBoundingClientRect().top;
    heroSky.style.setProperty('--edge', `${edge.toFixed(1)}px`);
    heroSky.style.setProperty('--band', `${Math.min(200, p * 420).toFixed(1)}px`);
  };
  window.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
  update();
}

/* ------------------------------------------------------------------ «Від ферми до сиру»: стежка */
// --p (0…1) на треку: наскільки «налилася» стежка (від вузла 1 до вузла 6) — до лінії на 62% висоти екрана.
// Крок отримує .is-in, коли вузол на 85% висоти екрана (поява контенту), і .is-on, коли до нього доходить стежка.
// --d (−1…1) на кроці: його центр відносно центру екрана — для легкого паралаксу. CSS у views/Home.astro.
const farmTrack = $('[data-farm-track]');
if (farmTrack) {
  const steps = $$('[data-farm-step]', farmTrack);
  const nodes = $$('.farm-num', farmTrack);
  // Межі стежки: від центру першого вузла до центру останнього (без «хвостів» над 1 і після 6).
  const spine = () => {
    if (nodes.length < 2) return { top: 0, h: farmTrack.offsetHeight };
    const t = farmTrack.getBoundingClientRect().top;
    const c = (n: HTMLElement) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2 - t; };
    const top = c(nodes[0]);
    const h = c(nodes[nodes.length - 1]) - top;
    farmTrack.style.setProperty('--spine-top', `${top.toFixed(1)}px`);
    farmTrack.style.setProperty('--spine-h', `${h.toFixed(1)}px`);
    return { top, h };
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    farmTrack.style.setProperty('--p', '1');
    spine();
    window.addEventListener('resize', spine);
    // висота кроків змінюється, коли довантажуються ілюстрації: перераховуємо межі стежки
    new ResizeObserver(() => spine()).observe(farmTrack);
    steps.forEach((s) => s.classList.add('is-in', 'is-on'));
  } else {
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      const line = vh * 0.62;
      const r = farmTrack.getBoundingClientRect();
      const sp = spine();
      const p = Math.min(1, Math.max(0, (line - r.top - sp.top) / sp.h));
      farmTrack.style.setProperty('--p', p.toFixed(4));
      for (const s of steps) {
        const node = (s.querySelector('.farm-num') as HTMLElement | null) ?? s;
        const nr = node.getBoundingClientRect();
        const c = nr.top + nr.height / 2;
        if (c <= vh * 0.85) s.classList.add('is-in'); // контент з'являється трохи раніше
        if (c <= line + 1) s.classList.add('is-on'); // вузол запалюється, коли до нього доходить стежка
        const sr = s.getBoundingClientRect();
        const d = Math.min(1, Math.max(-1, (sr.top + sr.height / 2 - vh / 2) / vh));
        s.style.setProperty('--d', d.toFixed(3));
      }
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    new ResizeObserver(request).observe(farmTrack);
    update();
  }
}

/* ------------------------------------------------------------------ фільтр каталогу */
const catalog = $('[data-catalog]');
if (catalog) {
  const cards = $$('[data-cheese]', catalog);
  const countEl = $('[data-found]', catalog);
  const empty = $('[data-empty]', catalog);
  const agingBox = $('[data-aging-filter]', catalog);
  const ranges = $$<HTMLButtonElement>('[data-age]', catalog).reduce<Record<string, [number, number]>>((acc, b) => {
    if (b.dataset.age) acc[b.dataset.age] = [Number(b.dataset.min), Number(b.dataset.max)];
    return acc;
  }, {});

  const apply = () => {
    const params = new URLSearchParams(location.search);
    let cat = params.get('cat') || '';
    let age = params.get('age') || '';
    if (cat && !cards.some((c) => c.dataset.cat === cat)) cat = '';
    if (age && !ranges[age]) age = '';
    const agingOn = !cat || cat === 'hard';
    if (!agingOn) age = '';

    let shown = 0;
    for (const card of cards) {
      // data-aging: одне значення або кілька через пробіл (сир із варіантами витримки)
      const ages = (card.dataset.aging || '').split(' ').filter(Boolean).map(Number);
      const okCat = !cat || card.dataset.cat === cat;
      const okAge = !age || (card.dataset.cat === 'hard' && ages.some((a) => a >= ranges[age][0] && a <= ranges[age][1]));
      const show = okCat && okAge;
      card.closest('li')!.hidden = !show;
      if (show) shown++;
    }
    $$<HTMLButtonElement>('[data-cat-btn]', catalog).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.catBtn || '') === cat)));
    $$<HTMLButtonElement>('[data-age]', catalog).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.age || '') === age)));
    if (agingBox) agingBox.hidden = !agingOn;
    if (countEl) countEl.textContent = String(shown);
    if (empty) empty.hidden = shown > 0;
  };

  catalog.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cat-btn],[data-age],[data-reset]');
    if (!b) return;
    const p = new URLSearchParams(location.search);
    if (b.hasAttribute('data-reset')) {
      p.delete('cat');
      p.delete('age');
    } else if (b.hasAttribute('data-cat-btn')) {
      b.dataset.catBtn ? p.set('cat', b.dataset.catBtn) : p.delete('cat');
      if (b.dataset.catBtn && b.dataset.catBtn !== 'hard') p.delete('age');
    } else {
      b.dataset.age ? p.set('age', b.dataset.age) : p.delete('age');
    }
    const q = p.toString();
    history.replaceState(null, '', q ? `?${q}` : location.pathname);
    apply();
  });
  catalog.classList.add('is-ready');
  apply();
}

/* ------------------------------------------------------------------ вибір витримки (сторінка сиру) */
// Радіокнопки [data-variant] у блоці [data-buy]: обрана витримка міняє ключ позиції в кнопках
// «Додати до заявки» / «Замовити зараз», ціну й адресу сторінки (?v=24, щоб можна було поділитися посиланням).
$$('[data-variants]').forEach((box) => {
  const buy = box.closest<HTMLElement>('[data-buy]');
  if (!buy) return;
  const radios = $$<HTMLInputElement>('input[data-variant]', box);
  const pick = (r: HTMLInputElement, push: boolean) => {
    r.checked = true;
    $$('[data-add]', buy).forEach((b) => (b.dataset.add = r.value));
    $$('[data-order-now]', buy).forEach((b) => (b.dataset.orderNow = r.value));
    $$('[data-price-piece]', buy).forEach((el) => (el.textContent = r.dataset.piece || ''));
    $$('[data-price-kg]', buy).forEach((el) => (el.textContent = r.dataset.kg || ''));
    if (push) {
      const u = new URL(location.href);
      u.searchParams.set('v', r.dataset.key || '');
      history.replaceState(null, '', u);
    }
  };
  const fromUrl = new URLSearchParams(location.search).get('v');
  const start = radios.find((r) => r.dataset.key === fromUrl) || radios.find((r) => r.checked) || radios[0];
  if (start) pick(start, false);
  box.addEventListener('change', (e) => {
    const r = e.target as HTMLInputElement;
    if (r.matches('input[data-variant]')) pick(r, true);
  });
});

/* ------------------------------------------------------------------ галерея товару */
$$('[data-gallery]').forEach((g) => {
  const slides = $$('[data-slide]', g);
  g.addEventListener('click', (e) => {
    const thumb = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-thumb]');
    if (!thumb) return;
    const i = Number(thumb.dataset.thumb);
    slides.forEach((s, j) => (s.hidden = j !== i));
    $$('[data-thumb]', g).forEach((t, j) => t.setAttribute('aria-current', String(j === i)));
  });
});

render();
