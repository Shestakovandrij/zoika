"""Печатка на першому екрані (views/Home.astro, .hero-badge): козеня «виглядає» з круглого віконця.

З src/assets/brand/goat-full.png робить два шари однакового кадру (квадрат навколо голови):
  badge-scene.png — повний кадр; на сайті обрізається колом-віконцем (clip-path);
  badge-head.png  — лише голова з ріжками й вухами (небо навколо них у оригіналі прозоре),
                    лежить поверх віконця без обрізання, тож ріжки й вуха виходять за рамку.
Радіус віконця в частках кадру друкується в консоль і використовується в CSS (--win).

Запуск із папки site/:  python3 tools/make_badge.py
"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src/assets/brand/goat-full.png"
OUT = ROOT / "src/assets/brand"

CX, CY, HALF = 415, 360, 330  # центр кадру й половина сторони (px оригіналу)
WIN_R = 195  # радіус віконця (px оригіналу): мордочка у віконці, ріжки трохи над ним, вуха з боків
SIZE = 640  # розмір шару на виході

im = cv2.imread(str(SRC), cv2.IMREAD_UNCHANGED)
crop = im[CY - HALF : CY + HALF, CX - HALF : CX + HALF].copy()
x0, y0 = CX - HALF, CY - HALF

# Маска голови в координатах оригіналу: ріжки, вуха й голова до підборіддя.
# Межа йде по справжньому контуру: усе, що не голова (кущ за вухом — зелений, хатка, хмара), відсікається,
# тож нижні краї вух не зрізаються прямою лінією.
H, W = im.shape[:2]
head = np.zeros((H, W), np.uint8)
cv2.rectangle(head, (150, 0), (705, 290), 255, -1)  # ріжки й вуха разом з нижніми краями
cv2.ellipse(head, (405, 300), (160, 130), 0, 0, 360, 255, -1)  # голова до підборіддя
cv2.rectangle(head, (640, 0), (W, 140), 0, -1)  # хмара праворуч угорі
cv2.rectangle(head, (650, 300), (W, H), 0, -1)  # хатка праворуч
hsv = cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2HSV)
green = (hsv[..., 0] > 25) & (hsv[..., 0] < 95) & (hsv[..., 1] > 70)  # листя куща й трава
green = cv2.morphologyEx(green.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
green = cv2.dilate(green, np.ones((5, 5), np.uint8)).astype(bool)
fur = np.zeros((H, W), np.uint8)
cv2.ellipse(fur, (405, 300), (150, 125), 0, 0, 360, 255, -1)  # усередині голови зелений не шукаємо
head[green & (fur == 0)] = 0
# лишаємо лише зв'язну область голови (відсікає дрібні острівці куща)
n, lab, st, _ = cv2.connectedComponentsWithStats(((head > 0) & (im[..., 3] > 40)).astype(np.uint8), 8)
main = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
head = np.where(lab == main, 255, 0).astype(np.uint8)
head = cv2.GaussianBlur(head, (0, 0), 0.8)
head_crop = crop.copy()
mask = head[y0 : y0 + 2 * HALF, x0 : x0 + 2 * HALF].astype(np.float32) / 255
head_crop[..., 3] = (head_crop[..., 3].astype(np.float32) * mask).astype(np.uint8)

scene = cv2.resize(crop, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
head_crop = cv2.resize(head_crop, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
cv2.imwrite(str(OUT / "badge-scene.png"), scene)
cv2.imwrite(str(OUT / "badge-head.png"), head_crop)
print(f"--win (радіус віконця / сторона кадру): {WIN_R / (2 * HALF):.4f}")
