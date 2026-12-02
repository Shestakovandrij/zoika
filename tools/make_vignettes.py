"""Маски «рваного аркуша» для місць під фото в блоці «Від ферми до сиру».

Беремо силует (альфа-канал) ілюстрацій кроків src/assets/farm/step-*.png: нижню половину (траву з рваними
мазками), дзеркалену вгору, і зберігаємо як маски public/brand/vignette-{1,2}.png (рваний овал).
Місця під фото отримують ті самі рвані «фарбовані» краї,
що й готові ілюстрації, тож усі кроки виглядають однією серією.

Запуск із папки site/:  python3 tools/make_vignettes.py
"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SIZE = 520

for i, name in enumerate(["step-pasture", "step-milking"], 1):
    a = cv2.imread(str(ROOT / f"src/assets/farm/{name}.png"), cv2.IMREAD_UNCHANGED)[..., 3]
    # суцільний силует: заповнюємо дірки (небо між хмарами) і прибираємо дрібний «пил» по краях
    m = (a > 60).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    m = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    cnts, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    fill = np.zeros_like(m)
    cv2.drawContours(fill, cnts, -1, 1, -1)
    # рваний край беремо з оригінальної альфи, середину робимо суцільною
    inner = cv2.erode(fill, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))).astype(np.float32)
    inner = cv2.GaussianBlur(inner, (0, 0), 6) * 255  # м'який перехід від суцільної середини до рваного краю
    alpha = np.maximum(np.where(fill > 0, a, 0).astype(np.float32), inner).astype(np.uint8)
    # Верх ілюстрацій несе ріжки, хмари й дахи — для нейтральної форми беремо лише нижню половину
    # (трава з рваними мазками) і дзеркалимо її вгору (ще й по горизонталі, щоб не було симетрії).
    ys, xs = np.nonzero(alpha > 20)
    alpha = alpha[:, xs.min() : xs.max() + 1]
    rows = np.nonzero((alpha > 200).sum(1) > alpha.shape[1] * 0.75)[0]
    mid = int(rows[len(rows) // 2])  # рядок, де силует майже на всю ширину
    lower = alpha[mid:]
    lower = lower[: np.nonzero(lower.max(1) > 20)[0].max() + 1]
    shape = np.vstack([np.flipud(np.fliplr(lower)), lower])
    side = max(shape.shape) + 24
    canvas = np.zeros((side, side), np.uint8)
    oy, ox = (side - shape.shape[0]) // 2, (side - shape.shape[1]) // 2
    canvas[oy : oy + shape.shape[0], ox : ox + shape.shape[1]] = shape
    canvas = cv2.resize(canvas, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    rgba = np.dstack([np.full_like(canvas, 255)] * 3 + [canvas])
    cv2.imwrite(str(ROOT / f"public/brand/vignette-{i}.png"), rgba, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print(f"vignette-{i}.png", SIZE)
