"""Пейзаж для футера з ../футер .png (силует ферми на прозорому тлі).

З оригіналу береться лише форма (альфа-канал): колір задає CSS (маска + background у Footer.astro),
тож пейзаж має той самий солом'яний відтінок, що й решта футера. Ледь видимий шум (alpha < 24)
відкидається, малюнок обрізається по краях і зменшується до 1800 px.

Пише public/brand/footer-farm.webp (біле на прозорому, використовується як mask-image).
Запуск із папки site/:  python3 tools/make_footer_art.py
"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "футер .png"
OUT = ROOT / "public/brand/footer-farm.webp"

a = cv2.imread(str(SRC), cv2.IMREAD_UNCHANGED)[..., 3]
a = np.where(a < 24, 0, a).astype(np.uint8)
ys, xs = np.nonzero(a)
pad = 6
a = a[max(ys.min() - pad, 0) : ys.max() + pad, max(xs.min() - pad, 0) : xs.max() + pad]
w = 1800
a = cv2.resize(a, (w, round(a.shape[0] * w / a.shape[1])), interpolation=cv2.INTER_AREA)
out = np.dstack([np.full_like(a, 255)] * 3 + [a])
cv2.imwrite(str(OUT), out, [cv2.IMWRITE_WEBP_QUALITY, 90])
print(f"{OUT.name}: {a.shape[1]}x{a.shape[0]}, {OUT.stat().st_size // 1024} KB")
