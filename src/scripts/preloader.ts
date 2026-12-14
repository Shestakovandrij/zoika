// Прелоудер «Пробудження ферми» (розмітка й стилі: components/Preloader.astro).
// Сценарій (~2,6 с, якщо сторінка встигла завантажитись):
//   0.00  олівцевий пейзаж промальовується пером знизу екрана;
//   0.15  у центрі крізь органічну пляму проявляється козеня з логотипу, потім ледь помітно «дихає»;
//   0.50  назва бренду виводиться пером і заливається, за нею слоган;
//   0.25+ колосок: стебло малюється, зернята наливаються в міру завантаження сторінки;
//   1.75  (коли все готово) перехід ~1 с: козеня зникає крізь ту саму пляму, напис тане, пейзаж пливе й масштабується
//         точно на місце пейзажу першого екрана й розчиняється в кольоровій ілюстрації; тло заставки розчиняється,
//         а перший екран оживає своїми вступними анімаціями (заголовок рядок за рядком, кнопки, шапка).
// Якщо щось піде не так, заставка зникає одразу (catch), а вбудований у <head> запобіжник прибирає її за 7 с навіть
// без цього скрипта. Нічого не зберігається в localStorage / cookies: показ вирішує тип навігації (Base.astro).
import { gsap } from 'gsap';

declare global {
  interface Window { __plFailsafe?: number }
}

const root = document.documentElement;
const pl = document.querySelector<HTMLElement>('[data-pl]');

function finish() {
  root.classList.remove('pl-on', 'pl-hold', 'pl-reveal', 'pl-home');
  pl?.remove();
}

if (!pl || !root.classList.contains('pl-on')) {
  pl?.remove();
} else {
  try {
    run(pl);
  } catch (err) {
    console.error(err);
    finish();
  }
}

function run(pl: HTMLElement) {
  window.clearTimeout(window.__plFailsafe);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = <T extends Element = HTMLElement>(s: string) => pl.querySelector<T>(s)!;
  const land = $('[data-pl-land]');
  const sketch = $<SVGSVGElement>('.pl-sketch');
  const goat = $('[data-pl-goat]');
  const breath = $('[data-pl-breath]');
  const word = $<SVGSVGElement>('[data-pl-word]');
  const letters = Array.from(word.querySelectorAll('path'));
  const slogan = $('[data-pl-slogan]');
  const wheat = $<SVGSVGElement>('[data-pl-wheat]');
  const stem = $<SVGPathElement>('[data-pl-stem]');
  const grains = Array.from(pl.querySelectorAll<SVGGElement>('[data-pl-grain]'));
  const bg = $('.pl-bg');
  const hills = document.querySelector<HTMLElement>('.hero-layer--hills');
  if (hills) root.classList.add('pl-home');

  // ---------- готовність сторінки: шрифти + подія load, але не довше за 4,5 с ----------
  const loaded = new Promise<void>((res) => (document.readyState === 'complete' ? res() : addEventListener('load', () => res(), { once: true })));
  const fonts = document.fonts?.ready.then(() => undefined) ?? Promise.resolve();
  const ready = Promise.race([Promise.all([loaded, fonts]), new Promise((r) => setTimeout(r, 4500))]);

  // ---------- колосок як індикатор: p = 0…1 → зернята знизу догори ----------
  const prog = { p: 0 };
  const drawGrains = () => {
    const n = grains.length;
    grains.forEach((g, i) => {
      const k = Math.min(1, Math.max(0, prog.p * (n + 1.2) - i));
      g.style.transform = `scale(${(k * (2 - k)).toFixed(3)})`; // м'яке «наливання» (easeOutQuad)
    });
  };

  if (reduced) {
    // спокійний варіант без руху: усе просто проявляється і розчиняється
    gsap.set([goat], { '--m': '170%' });
    gsap.set(letters, { strokeDashoffset: 0, fillOpacity: 1 });
    gsap.set(stem, { strokeDashoffset: 0 });
    prog.p = 1; drawGrains();
    const brand = $('.pl-brand');
    gsap.fromTo([brand, land], { opacity: 0 }, { opacity: (i) => (i ? 0.55 : 1), duration: 0.5, ease: 'none' });
    gsap.set(slogan, { opacity: 1 });
    Promise.all([ready, new Promise((r) => setTimeout(r, 900))]).then(() => {
      root.classList.remove('pl-hold');
      gsap.to(pl, { opacity: 0, duration: 0.5, ease: 'none', onComplete: finish });
    });
    return;
  }

  // ---------- вступ ----------
  const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
  intro
    .add(() => sketch.classList.add('is-in'), 0)
    .fromTo(land, { y: 18 }, { y: 0, duration: 1.2 }, 0)
    .fromTo(goat, { '--m': '0%', y: 14 }, { '--m': '170%', y: 0, duration: 0.85, ease: 'power2.out' }, 0.15)
    .to(letters, { strokeDashoffset: 0, duration: 0.6, stagger: 0.07, ease: 'power2.inOut' }, 0.5)
    .to(letters, { fillOpacity: 1, duration: 0.45, stagger: 0.05, ease: 'power1.out' }, 0.85)
    .fromTo(slogan, { opacity: 0, y: 6, letterSpacing: '0.34em' }, { opacity: 1, y: 0, letterSpacing: '0.22em', duration: 0.6 }, 0.95)
    .to(stem, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' }, 0.25)
    .to(prog, { p: 0.85, duration: 1.15, ease: 'power1.inOut', onUpdate: drawGrains }, 0.35);

  // дихання: ледь помітне, від копит угору, без деформації малюнка
  const breathe = gsap.to(breath, { scaleY: 1.012, scaleX: 1.004, duration: 1.7, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 0.8 });
  // якщо сторінка ще вантажиться після вступу, колосок тихо гойдається
  let sway: gsap.core.Tween | undefined;
  intro.add(() => { sway = gsap.to(wheat, { rotation: 3, duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: -1 }); }, 1.5);

  const introDone = new Promise<void>((res) => intro.eventCallback('onComplete', () => res()));
  Promise.all([introDone, ready]).then(() => {
    gsap.to(prog, {
      p: 1, duration: 0.22, ease: 'power2.out', onUpdate: drawGrains,
      onComplete: () => { sway?.kill(); gsap.to(wheat, { rotation: 0, duration: 0.3 }); outro(); },
    });
  });

  // ---------- перехід до сайту ----------
  function outro() {
    // кінематографічний перехід лише коли видно перший екран (після оновлення браузер міг лишити сторінку прокрученою)
    const cinematic = !!hills && scrollY < innerHeight * 0.3;
    const tl = gsap.timeline({ onComplete: () => { breathe.kill(); finish(); } });

    // козеня йде тією ж органічною плямою, з якої з'явилось; напис і колосок тануть слідом,
    // і лише коли бренд пішов, тло розчиняється, а заголовок першого екрана піднімається рядок за рядком
    // (з 125%, а не зі 170%: ширша маска вже нічого не відкриває, і стискання почалося б «вхолосту»)
    tl.fromTo(goat, { '--m': '125%' }, { '--m': '0%', y: -6, duration: 0.5, ease: 'sine.in' }, 0)
      .to([word, slogan, wheat], { opacity: 0, y: -10, duration: 0.35, stagger: 0.04, ease: 'power2.in' }, 0.05)
      .add(() => { root.classList.add('pl-reveal'); root.classList.remove('pl-hold'); }, 0.3)
      .to(bg, { opacity: 0, duration: 0.65, ease: 'power2.inOut' }, 0.35);

    if (cinematic && hills) {
      // FLIP: пейзаж заставки пливе й масштабується на місце пейзажу першого екрана (гребінь ≈ 27% висоти шару)
      const from = land.getBoundingClientRect();
      const to = hills.getBoundingClientRect();
      const x0 = gsap.getProperty(land, 'x') as number;
      const y0 = gsap.getProperty(land, 'y') as number;
      tl.to(land, {
        x: x0 + to.left - from.left,
        y: y0 + to.top + to.height * 0.27 - from.top,
        scale: to.width / from.width, duration: 0.95, ease: 'power3.inOut',
      }, 0)
        // олівець «розфарбовується»: ескіз тане, коли під ним проступає кольорова ілюстрація
        .to(land, { opacity: 0, duration: 0.5, ease: 'power1.inOut' }, 0.55);
    } else {
      tl.to(land, { opacity: 0, y: '+=24', duration: 0.7, ease: 'power2.inOut' }, 0.1);
    }
  }
}
