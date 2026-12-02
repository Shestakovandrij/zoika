"""Малюнки олівцем із анімацією «промальовування» (components/Drawing.astro).

Для кожного малюнка:
  public/brand/sketch/<name>.webp — сам малюнок як маска яскравості (біле = графіт), колір задає CSS;
  src/data/drawing-<name>.json    — осьові лінії штрихів і таймінги: невидиме «перо» проходить уздовж кожної
     лінії й відкриває під собою оригінал (ширина пера = товщина штриха, тож відкривається лише лінія).

Джерела:
  farm  — малюнок ферми олівцем (../CC920D16-C0F5-4525-840B-EBEB41A7C8BE.png), «Чому обирають нас»;
  panorama — широка панорама ферми олівцем (../EAC6F033-EA85-4097-A805-288BE4D3273C.png), футер;
             з боків домальована фрагментами малюнка ферми (пагорби з деревцем зліва, велике дерево справа).
  field — нижня частина того ж малюнка: заштриховані пагорби поля, «Як оформити замовлення»;
  goat  — козеня з логотипа, перемальоване пером (XDoG + штрихування з make_sketch.py), FAQ і каталог.
  fence — паркан із кущами олівцем (../985EE07D-…png, дерева вирізані), «Як оформити замовлення»: половина заходить під бланк.
  cheese — сирна головка з гілочками, гравюра (../D6385A06-…png), FAQ.
  footer — пейзаж ферми тонким пером для футера (../футер_тонкий.png): Higgsfield (GPT Image 2.6) перемалював
           ../футер .png з тими самими елементами, але тоншими лініями; чорне на прозорому.

Запуск із папки site/:  python3 tools/make_drawing.py
"""
import json
import re
from pathlib import Path

import cv2
import numpy as np
from skimage.morphology import skeletonize

import make_sketch as MS

ROOT = Path(__file__).resolve().parent.parent
PENCIL = ROOT.parent / "CC920D16-C0F5-4525-840B-EBEB41A7C8BE.png"
PANORAMA = ROOT.parent / "EAC6F033-EA85-4097-A805-288BE4D3273C.png"
FENCE = ROOT.parent / "985EE07D-08F0-486F-8CA6-FEB7F517258B.png"
CHEESE = ROOT.parent / "D6385A06-DA16-4FB7-963E-E34CF0032594.png"
FOOTER = ROOT.parent / "футер_тонкий.png"


def crop_to_ink(a, pad=10):
    ys, xs = np.nonzero(a > 20)
    return a[max(ys.min() - pad, 0) : ys.max() + pad, max(xs.min() - pad, 0) : xs.max() + pad]


def reverse(d):
    return "M" + "L".join(reversed(d[1:].split("L")))


def chain(items, top_down=False):
    """Порядок «рука не відривається»: щоразу найближча лінія до кінця попередньої.
    Старт — найлівіша лінія, або найвища (top_down: для портрета — спершу голова)."""
    if not items:
        return []
    rest = sorted(items, key=lambda l: (l["a"][1], l["a"][0]) if top_down else (l["a"][0], l["a"][1]))
    out = [rest.pop(0)]
    while rest:
        end = out[-1]["b"]
        j = min(range(len(rest)), key=lambda k: min(np.hypot(*(rest[k]["a"] - end)), np.hypot(*(rest[k]["b"] - end))))
        nxt = rest.pop(j)
        if np.hypot(*(nxt["b"] - end)) < np.hypot(*(nxt["a"] - end)):
            nxt["d"] = reverse(nxt["d"])
            nxt["a"], nxt["b"] = nxt["b"], nxt["a"]
        out.append(nxt)
    return out


def schedule(items, W, pens, start, span, pause_max, top_down=False):
    """Кілька «пер» паралельно (кожне у своїй смузі по ширині), рівна швидкість, короткі паузи між лініями."""
    bands = [[] for _ in range(pens)]
    for l in items:
        bands[min(pens - 1, int(l["a"][0] / W * pens))].append(l)
    out = []
    for band in bands:
        band = chain(band, top_down)
        if not band:
            continue
        pause = min(pause_max, span * 0.25 / len(band))  # паузи не довші за чверть часу пера
        total = sum(l["len"] for l in band) + 1e-6
        speed = total / max(0.1, span - pause * len(band))
        t = start
        for l in band:
            dur = l["len"] / speed
            out.append({"d": l["d"], "w": l["w"], "s": round(t, 3), "t": round(max(dur, 0.04), 3)})
            t += dur + pause
    return out


def build(name, a, width, thin=True, main_len=45, timing=(2.2, 1.4, 2.2), top_down=False):
    """a — альфа-канал малюнка (0…255). timing = (тривалість обрисів, старт штрихування, його тривалість)."""
    a = crop_to_ink(a)
    a = cv2.resize(a, (width, round(a.shape[0] * width / a.shape[1])), interpolation=cv2.INTER_AREA)
    H, W = a.shape

    # 1. Малюнок. Це фонова деталь, тож лінії тоншаємо: легке стиснення штриха + гамма, що прибирає м'які краї.
    img = a
    if thin:
        img = cv2.erode(a, np.ones((2, 2), np.uint8))
        img = (255 * (img.astype(np.float32) / 255) ** 1.35).astype(np.uint8)
    cv2.imwrite(str(ROOT / f"public/brand/sketch/{name}.webp"), img, [cv2.IMWRITE_WEBP_QUALITY, 88])

    # 2. Осьові лінії — кожна лінія малюнка окремо (з оригінальної товщини, щоб перо гарантовано покривало штрих).
    ink = (a > 40).astype(np.uint8)
    dt = cv2.distanceTransform(ink, cv2.DIST_L2, 3)
    lines = []
    for ln in MS.trace(skeletonize(ink > 0)):
        if len(ln) < 4:
            continue
        pts = np.array([[x, y] for y, x in ln], np.float32)
        length = float(cv2.arcLength(pts.reshape(-1, 1, 2), False))
        if length < 6:
            continue  # дрібні цятки проявляться наприкінці разом з рештою
        s = cv2.approxPolyDP(pts.reshape(-1, 1, 2), 0.8, False).reshape(-1, 2)
        half = float(np.percentile([dt[y, x] for y, x in ln], 80))
        lines.append({
            "d": "M" + "L".join(f"{x:.0f} {y:.0f}" for x, y in s),
            "len": length,
            "w": round(min(9.0, 2 * half + 2.2), 1),
            "a": s[0].astype(float), "b": s[-1].astype(float),
        })

    main = [l for l in lines if l["len"] >= main_len]
    hatch = [l for l in lines if l["len"] < main_len]
    span_main, hatch_start, span_hatch = timing
    strokes = schedule(main, W, 4, 0.0, span_main, 0.03, top_down) + schedule(hatch, W, 6, hatch_start, span_hatch, 0.008, top_down)
    data = {"w": W, "h": H, "end": round(max(s["s"] + s["t"] for s in strokes), 2), "strokes": strokes}
    (ROOT / f"src/data/drawing-{name}.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"{name}: {W}x{H}, {len(main)} обрисів, {len(hatch)} штрихів, кінець {data['end']} с, json {len(json.dumps(data)) // 1024} KB")


def footer_alpha(pan, farm, k=0.9, ov=70):
    """Ширша панорама для футера: доповнення з малюнка ферми (той самий стиль і масштаб), м'які стики."""
    farm = farm.copy()
    farm[440:540, 800:840] = 0  # лівий край маленької хатки (земля під нею лишається)
    farm[355:500, 1420:1678] = 0  # права хатка й паркан під великим деревом
    L = cv2.resize(farm[:, 226:840], None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    R = cv2.resize(farm[:, 1440:1965], None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    L = (L * np.clip(np.arange(L.shape[1])[::-1] / 160, 0, 1)[None, :]).astype(np.uint8)
    R = (R * np.clip(np.arange(R.shape[1]) / 160, 0, 1)[None, :]).astype(np.uint8)
    P = pan[:, 30:2140]
    H = 760
    c = np.zeros((H, L.shape[1] + P.shape[1] + R.shape[1] - 2 * ov), np.uint8)

    def put(img, x, dy):
        y0, sy = max(0, dy), max(0, -dy)
        h = min(H - y0, img.shape[0] - sy)
        c[y0 : y0 + h, x : x + img.shape[1]] = np.maximum(c[y0 : y0 + h, x : x + img.shape[1]], img[sy : sy + h])

    put(L, 0, 548 - round(540 * k))  # земля доповнення на рівні землі панорами
    put(P, L.shape[1] - ov, 0)
    put(R, L.shape[1] + P.shape[1] - 2 * ov, 482 - round(489 * k))
    return c


def goat_alpha():
    """Козеня пером: лінії XDoG + штрихування з make_sketch.py, розтеровані в альфа-канал."""
    g, solid, bad, foliage, lines_mask, strength = MS.prepare(ROOT / "src/assets/brand/goat-full.png", sky_end=0.30)
    up = MS.UP
    x0, y0, x1, y1 = 150, 20, 1120, 960
    keep = ~cv2.resize(bad.astype(np.uint8), None, fx=up, fy=up, interpolation=cv2.INTER_NEAREST).astype(bool)
    lm = (lines_mask & keep)[y0 * up : y1 * up, x0 * up : x1 * up].astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(lm, 8)
    big = np.zeros(n, bool)
    big[1:] = st[1:, cv2.CC_STAT_AREA] >= 40 * up
    lm = cv2.GaussianBlur(big[lab].astype(np.uint8) * 255, (3, 3), 0)
    # штрихування: короткі риски, як у make_sketch.py
    canvas = np.zeros_like(lm)
    for seg in MS.hatching(g, solid, bad, (x0, y0, x1, y1), spacing=7):
        xa, ya, xb, yb = map(float, re.findall(r"-?\d+\.?\d*", seg))
        cv2.line(canvas, (round(xa * up), round(ya * up)), (round(xb * up), round(yb * up)), 150, 1, cv2.LINE_AA)
    a = np.maximum(lm, canvas)
    # низ м'яко тане, як в ескізу на аркуші (трава)
    fade = np.clip((a.shape[0] - np.arange(a.shape[0])) / (a.shape[0] * 0.18), 0, 1)[:, None]
    return (a * fade).astype(np.uint8)


def build_cheese():
    cheese = cv2.imread(str(CHEESE), cv2.IMREAD_UNCHANGED)[..., 3]
    build("cheese", cheese, 1000, timing=(1.6, 1.0, 1.6))


def fence_no_trees(a):
    """Паркан без обох дерев (кущі й паркан лишаються): блок «Як замовити» нижчий і спокійніший.
    Координати — пікселі оригіналу 2172×724."""
    a = a.copy()
    # ліве дерево: крона й стовбур
    a[250:515, 210:600] = 0
    a[330:475, 600:628] = 0
    a[515:597, 412:461] = 0
    # праве дерево: крона над кущами
    a[0:360, 1420:] = 0
    a[360:420, 1560:] = 0
    a[420:462, 1640:] = 0
    # стовбур проходить крізь паркан (між стовпчиками 1708–1730 і 1873–1893): над рейками стираємо,
    # нижче заповнюємо чистим відрізком паркану праворуч (1820–1870) зі зсувом за нахилом рейок
    a[400:511, 1735:1822] = 0
    for x in range(1732, 1822):
        src = 1820 + (x - 1732) % 50
        dy = round(0.04 * (x - src))
        a[511:594, x] = a[511 + dy : 594 + dy, src]
    return a


def build_fence():
    fence = cv2.imread(str(FENCE), cv2.IMREAD_UNCHANGED)[..., 3]
    build("fence", fence_no_trees(fence), 1400, timing=(1.6, 0.9, 1.5))


def build_footer():
    # лінії вже тонкі, тож додатково не стоншуємо; великий малюнок, тому обриси й штрихування трохи довші
    footer = cv2.imread(str(FOOTER), cv2.IMREAD_UNCHANGED)[..., 3]
    build("footer", footer, 2000, thin=False, main_len=50, timing=(2.4, 1.4, 2.2))


if __name__ == "__main__":
    (ROOT / "public/brand/sketch").mkdir(parents=True, exist_ok=True)
    pencil = cv2.imread(str(PENCIL), cv2.IMREAD_UNCHANGED)[..., 3]
    # таймінги: (обриси, старт штрихування, його тривалість), секунди
    build("farm", pencil, 1200, timing=(1.3, 0.8, 1.3))
    panorama = cv2.imread(str(PANORAMA), cv2.IMREAD_UNCHANGED)[..., 3]
    build("panorama", footer_alpha(panorama, pencil), 1800, timing=(1.6, 0.9, 1.6))
    build("field", pencil[596:712, 470:1990], 1200, main_len=60, timing=(1.0, 0.4, 1.0))
    # контури козеня розбиті на короткі відрізки, тож поріг «обрису» нижчий: обличчя й тулуб ідуть першими
    build("goat", goat_alpha(), 700, thin=False, main_len=18, timing=(1.4, 1.0, 1.1), top_down=True)
    build_fence()
    build_cheese()
    build_footer()
