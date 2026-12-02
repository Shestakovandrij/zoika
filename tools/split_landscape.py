"""Розділяє пейзаж для hero на шари без зміни пікселів:
  landscape-clouds.png — хмари (попереду заголовка й кнопок: при прокрутці текст заходить за них),
  landscape-hills.png  — пагорби, дерева, ферма (теж попереду тексту).
Друкує висоту гребеня пагорбів у центрі (частка висоти): її використовує data-crest у views/Home.astro.

Запуск із папки site/:  python3 tools/split_landscape.py
"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "image.png"
OUT = ROOT / "src/assets/brand"

im = cv2.imread(str(SRC), cv2.IMREAD_UNCHANGED)
alpha = im[..., 3]
H, W = alpha.shape

# Найбільший непрозорий острів = земля; решта островів угорі = хмари.
n, lab, st, _ = cv2.connectedComponentsWithStats((alpha > 16).astype(np.uint8), 8)
land_id = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
land = lab == land_id
# напівпрозорий «пил» поруч із землею відносимо до землі
near_land = cv2.dilate(land.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
land_mask = land | (near_land & (alpha <= 16))


def layer(keep):
    out = im.copy()
    out[~keep, 3] = 0
    return out


cv2.imwrite(str(OUT / "landscape-hills.png"), layer(land_mask))
cv2.imwrite(str(OUT / "landscape-clouds.png"), layer(~land_mask))

ys = [np.nonzero(land[:, x])[0][0] for x in range(int(W * 0.35), int(W * 0.65))]
print(f"layers saved {W}x{H}; crest (35–65% width): {min(ys) / H:.3f}")
