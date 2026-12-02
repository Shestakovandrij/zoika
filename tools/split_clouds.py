"""Вирізає хмаринки з шару hero (src/assets/brand/landscape-clouds.png, його робить split_landscape.py)
в окремі PNG, щоб кожну анімувати окремо (падіння з відскоком і плавання, views/Home.astro).

Пише:
  src/assets/brand/clouds/cloud-<n>.png — одна хмаринка, обрізана по краях із запасом;
  src/data/hero-clouds.json             — положення й ширина кожної у % від шару, тож вони стають рівно туди,
                                          де були в цілому малюнку.
Пікселі не змінюються. Напівпрозорі пікселі в межах 30 px відходять до найближчої великої хмаринки,
далекий ледь видимий шум відкидається.

Запуск із папки site/:  python3 tools/split_clouds.py
"""
import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src/assets/brand/landscape-clouds.png"
OUT = ROOT / "src/assets/brand/clouds"
DATA = ROOT / "src/data/hero-clouds.json"
PAD = 6

im = cv2.imread(str(SRC), cv2.IMREAD_UNCHANGED)
alpha = im[..., 3]
H, W = alpha.shape

n, lab, st, cen = cv2.connectedComponentsWithStats((alpha > 8).astype(np.uint8), 8)
big = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 2000]
# кожен видимий піксель (і дрібний «пил») — до найближчої великої хмаринки
dist = np.stack([cv2.distanceTransform((lab != i).astype(np.uint8), cv2.DIST_L2, 5) for i in big])
owner = np.argmin(dist, axis=0)
visible = alpha > 0

OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob("cloud-*.png"):
    old.unlink()

clouds = []
# зліва направо, щоб номери були передбачувані
for k, i in sorted(enumerate(big), key=lambda kv: st[kv[1], cv2.CC_STAT_LEFT]):
    # лише пікселі поруч із хмаринкою: ледь видимий шум по всьому шару не розтягує обрізку
    mask = visible & (owner == k) & (dist[k] < 30)
    ys, xs = np.nonzero(mask)
    x0, x1 = max(xs.min() - PAD, 0), min(xs.max() + PAD + 1, W)
    y0, y1 = max(ys.min() - PAD, 0), min(ys.max() + PAD + 1, H)
    piece = im[y0:y1, x0:x1].copy()
    piece[~mask[y0:y1, x0:x1], 3] = 0
    name = f"cloud-{len(clouds) + 1}.png"
    cv2.imwrite(str(OUT / name), piece)
    clouds.append({
        "file": name,
        "left": round(x0 / W * 100, 3),
        "top": round(y0 / H * 100, 3),
        "width": round((x1 - x0) / W * 100, 3),
    })

DATA.write_text(json.dumps(clouds, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(clouds)} clouds from {W}x{H}:", ", ".join(f"{c['file']} @{c['left']}%,{c['top']}% w{c['width']}%" for c in clouds))
