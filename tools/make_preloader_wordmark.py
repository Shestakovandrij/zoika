"""Назва бренду для прелоудера (src/components/Preloader.astro) як SVG-контури зі шрифту заголовків Amatic SC 700.
Контури потрібні, щоб напис «виводився пером»: обведення малюється stroke-dashoffset, потім проявляється заливка.
Запуск із папки site/: python3 tools/make_preloader_wordmark.py  → src/data/preloader-wordmark.json"""
import json
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

FILES = 'node_modules/@fontsource/amatic-sc/files/amatic-sc-{}-700-normal.woff2'
TRACK = 0.02  # легка розрядка, як у заголовках сайту (em)


def word(text, subset):
    f = TTFont(FILES.format(subset))
    cmap, gs, hmtx = f.getBestCmap(), f.getGlyphSet(), f['hmtx']
    upm = f['head'].unitsPerEm
    letters, x = [], 0
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))  # y донизу, як у SVG
        b = BoundsPen(gs); gs[g].draw(TransformPen(b, (1, 0, 0, -1, x, 0)))
        letters.append((pen.getCommands(), b.bounds))
        x += hmtx[g][0] + TRACK * upm
    xs = [v for _, bb in letters if bb for v in (bb[0], bb[2])]
    ys = [v for _, bb in letters if bb for v in (bb[1], bb[3])]
    pad = 6
    x0, y0, x1, y1 = min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad
    return {'viewBox': f'{x0:.0f} {y0:.0f} {x1 - x0:.0f} {y1 - y0:.0f}', 'letters': [d for d, _ in letters]}


out = {'uk': word('Зойка', 'cyrillic'), 'en': word('Zoika', 'latin')}
json.dump(out, open('src/data/preloader-wordmark.json', 'w'), ensure_ascii=False)
print({k: (v['viewBox'], sum(len(d) for d in v['letters'])) for k, v in out.items()})
