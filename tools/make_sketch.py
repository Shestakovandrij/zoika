"""Бібліотека для tools/make_drawing.py: перемальовування ілюстрації «пером».

  prepare()  — XDoG (стилізація під малюнок пером): маска ліній і сила краю; прибирає рвані краї вирізки;
  hatching() — штрихування тіней короткими прямими рисками під одним кутом (у тінях щільніше);
  trace()    — однопіксельні лінії → ламані.
Окремо не запускається.
"""
import math
import random
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
UP = 2  # контури трасуємо в подвоєній роздільності, щоб криві були гладкими
N8 = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]


# ---------------------------------------------------------------- підготовка
def load(path, sky_end, flatten=0, foliage_off=True, sr=22):
    im = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    a = im[..., 3].astype(np.float32) / 255
    bg = np.array([205, 212, 218], np.float32)  # сіре «небо», щоб світлі хмари теж дали контур
    rgb = im[..., :3].astype(np.float32) * a[..., None] + bg * (1 - a[..., None])
    rgb = rgb.astype(np.uint8)
    foliage = None if foliage_off else foliage_mask(rgb, alpha_ok=im[..., 3] > 128)
    if flatten:
        # мальовнича фактура листя дає «потріскані» лінії; mean-shift спрощує її до чистих форм (крони, дахи, пагорби)
        for _ in range(2):
            rgb = cv2.pyrMeanShiftFiltering(rgb, flatten, sr)
    g = cv2.cvtColor(rgb, cv2.COLOR_BGR2GRAY)
    g = cv2.bilateralFilter(g, 9, 50, 9)

    # рваний край вирізки: прозорі пікселі нижче лінії неба + смуга навколо
    alpha = im[..., 3]
    H, W = alpha.shape
    top = np.full(W, H)
    y0 = int(H * sky_end)
    for x in range(W):
        ys = np.nonzero(alpha[y0:, x] > 200)[0]
        if ys.size:
            top[x] = y0 + ys[0]
    torn = (alpha < 128) & (np.arange(H)[:, None] > top[None, :] + 6)
    bad = cv2.dilate(torn.astype(np.uint8), np.ones((17, 17), np.uint8)).astype(bool)
    return g, alpha > 128, bad, foliage


def foliage_mask(rgb, alpha_ok):
    """Крони дерев: «шумна» фактура (поле гладке), без дахів і білих стін."""
    g = cv2.cvtColor(rgb, cv2.COLOR_BGR2GRAY).astype(np.float32)
    m = cv2.GaussianBlur(g, (0, 0), 3)
    std = np.sqrt(np.maximum(cv2.GaussianBlur(g * g, (0, 0), 3) - m * m, 0))
    hsv = cv2.cvtColor(rgb, cv2.COLOR_BGR2HSV)
    hue, sat, val = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    built = ((hue < 14) & (sat > 110)) | ((val > 190) & (sat < 70))  # дахи, стіни
    built = cv2.dilate(built.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
    f = (std > 13) & alpha_ok & ~built
    f = cv2.morphologyEx(f.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    f = cv2.morphologyEx(f, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(f, 8)
    keep = np.zeros(n, bool)
    keep[1:] = st[1:, cv2.CC_STAT_AREA] >= 500
    return keep[lab]


def xdog_lines(g, sigma=1.1, k=1.6, p=22, eps=0.55, phi=60):
    f = cv2.resize(g, None, fx=UP, fy=UP, interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    s = sigma * UP
    g1 = cv2.GaussianBlur(f, (0, 0), s)
    g2 = cv2.GaussianBlur(f, (0, 0), s * k)
    d = (1 + p) * g1 - p * g2
    e = np.where(d >= eps, 1.0, 1 + np.tanh(phi * (d - eps)))
    strength = np.abs(g1 - g2)  # сила краю → натиск пера
    return e < 0.5, strength


# ---------------------------------------------------------------- контури
def trace(mask):
    pts = set(zip(*np.nonzero(mask)))
    deg = {q: sum((q[0] + dy, q[1] + dx) in pts for dy, dx in N8) for q in pts}
    seen, lines = set(), []

    def walk(q):
        line = [q]
        seen.add(q)
        while True:
            nxt = None
            for dy, dx in N8:
                c = (q[0] + dy, q[1] + dx)
                if c in pts and c not in seen:
                    nxt = c
                    break
            if nxt is None:
                return line
            seen.add(nxt)
            line.append(nxt)
            q = nxt

    for q in sorted(pts, key=lambda q: deg[q]):
        if q not in seen and deg[q] <= 1:
            lines.append(walk(q))
    for q in pts:
        if q not in seen:
            lines.append(walk(q))
    return lines


# ---------------------------------------------------------------- штрихування
def hatching(g, solid, bad, box, angle=62, spacing=5.5, seed=11, levels=2):
    """Короткі прямі риски під одним кутом; у тінях удвічі щільніше."""
    rnd = random.Random(seed)
    x0, y0, x1, y1 = box
    tone = cv2.GaussianBlur(g.astype(np.float32) / 255, (0, 0), 2.2)[y0:y1, x0:x1]
    ok = solid[y0:y1, x0:x1] & ~bad[y0:y1, x0:x1]
    lo, hi = np.percentile(tone[ok], [12, 88]) if ok.any() else (0, 1)
    t = np.clip((tone - lo) / (hi - lo + 1e-6), 0, 1)
    mid = ok & (t < 0.5)
    dark = ok & (t < 0.24)
    H, W = t.shape

    th = math.radians(angle)
    d = np.array([math.cos(th), -math.sin(th)])  # напрямок риски «/»
    n = np.array([math.sin(th), math.cos(th)])  # нормаль
    corners = np.array([[0, 0], [W, 0], [0, H], [W, H]], np.float32)
    proj_n, proj_d = corners @ n, corners @ d
    tt = np.arange(proj_d.min(), proj_d.max(), 1.0)
    out = []
    for k, off in enumerate(np.arange(proj_n.min(), proj_n.max(), spacing / 2)):
        layer = mid if k % 2 == 0 else dark  # парні лінії — півтінь, непарні — лише глибока тінь
        xs = off * n[0] + tt * d[0]
        ys = off * n[1] + tt * d[1]
        inb = (xs >= 0) & (xs < W - 1) & (ys >= 0) & (ys < H - 1)
        on = np.zeros_like(inb)
        on[inb] = layer[ys[inb].astype(int), xs[inb].astype(int)]
        # ряди «увімкнених» точок ріжемо на короткі риски з розривами
        i = 0
        while i < len(on):
            if not on[i]:
                i += 1
                continue
            j = i
            while j < len(on) and on[j]:
                j += 1
            a = i + rnd.randint(0, 3)
            while a < j - 5:
                b = min(j - rnd.randint(0, 2), a + rnd.randint(9, 22))
                if b - a >= 5:
                    jx, jy = rnd.uniform(-0.9, 0.9), rnd.uniform(-0.6, 0.6)  # рука ледь «гуляє»
                    out.append(f"M{xs[a] + jx:.1f} {ys[a]:.1f}L{xs[b - 1] - jx:.1f} {ys[b - 1] + jy:.1f}")
                a = b + rnd.randint(2, 5)
            i = j
    if levels >= 3:
        # найглибша тінь (крони з тіньового боку): поперечні риски під іншим кутом, як у гравюрі
        deepest = ok & (t < 0.12)
        th2 = math.radians(angle - 75)
        d2 = np.array([math.cos(th2), -math.sin(th2)])
        n2 = np.array([math.sin(th2), math.cos(th2)])
        pn, pd = corners @ n2, corners @ d2
        t2 = np.arange(pd.min(), pd.max(), 1.0)
        for off in np.arange(pn.min(), pn.max(), spacing * 0.8):
            xs = off * n2[0] + t2 * d2[0]
            ys = off * n2[1] + t2 * d2[1]
            inb = (xs >= 0) & (xs < W - 1) & (ys >= 0) & (ys < H - 1)
            on = np.zeros_like(inb)
            on[inb] = deepest[ys[inb].astype(int), xs[inb].astype(int)]
            idx = np.nonzero(np.diff(np.r_[0, on.astype(np.int8), 0]))[0].reshape(-1, 2)
            for a, b in idx:
                while a < b - 4:
                    e = min(b, a + rnd.randint(6, 14))
                    out.append(f"M{xs[a]:.1f} {ys[a]:.1f}L{xs[e - 1]:.1f} {ys[e - 1] + rnd.uniform(-0.5, 0.5):.1f}")
                    a = e + rnd.randint(2, 4)
    return out


def prepare(path, sky_end, flatten=0, sr=22, **xdog):
    g, solid, bad, foliage = load(path, sky_end, flatten, sr=sr)
    lines_mask, strength = xdog_lines(g, **xdog)
    return g, solid, bad, foliage, lines_mask, strength


