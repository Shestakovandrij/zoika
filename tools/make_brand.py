"""Готує файли логотипа з оригінальної ілюстрації ../logo.jpg.
Запуск: python3 tools/make_brand.py  (з папки site/)
Потрібні: Pillow, numpy, scipy. Шрифт Lora береться з ../логотипи/_джерела/fonts.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "..", "logo.jpg")
BRAND = os.path.join(ROOT, "src", "assets", "brand")
PUBLIC = os.path.join(ROOT, "public")
FONT = os.path.join(ROOT, "..", "логотипи", "_джерела", "fonts", "Lora[wght].ttf")
CREAM = (247, 241, 227)
GREEN = (63, 90, 46)
BROWN = (110, 75, 48)
os.makedirs(BRAND, exist_ok=True)

src = Image.open(SRC).convert("RGB")
a = np.asarray(src).astype(np.float32)
mn = a.min(axis=2)

# 1. фон: майже білі пікселі, з'єднані з краєм зображення
white = mn > 232
lab, _ = ndimage.label(white)
edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
edge = edge[edge > 0]
bg = np.isin(lab, edge)

# 2. м'який край: у смузі 3 px навколо фону альфа залежить від «білості»
band = ndimage.binary_dilation(bg, iterations=3) & ~bg
alpha = np.ones(mn.shape, np.float32)
alpha[bg] = 0
alpha[band] = np.clip((255 - mn[band]) / (255 - 200), 0, 1)
alpha = ndimage.gaussian_filter(alpha, 0.6)
alpha[bg & ~ndimage.binary_dilation(~bg, iterations=1)] = 0
# прибираємо білий ореол: «розмішуємо» колір з білим фоном
a_safe = np.maximum(alpha, 1e-3)[..., None]
rgb = np.clip((a - 255 * (1 - alpha[..., None])) / a_safe, 0, 255)
rgb[alpha < 0.02] = 0
rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
goat = Image.fromarray(rgba, "RGBA")
bbox = goat.getbbox()
goat = goat.crop(bbox)
goat.save(os.path.join(BRAND, "goat-full.png"), optimize=True)
print("goat-full", goat.size, "bbox", bbox)

# 3. медалька: голова козеняти в колі на кремовому фоні
def medallion(size, ring=True, pad=0.0):
    cx, cy, r = 468, 352, 238  # центр і радіус у координатах оригіналу
    S = 1024
    crop = src.crop((cx - r, cy - r, cx + r, cy + r)).resize((S, S), Image.LANCZOS)
    # фон ілюстрації білий: тонуємо білі пікселі в кремовий
    ca = np.asarray(crop).astype(np.float32)
    w = np.clip((ca.min(axis=2) - 225) / 30, 0, 1)[..., None]
    ca = ca * (1 - w) + np.array(CREAM) * w
    crop = Image.fromarray(ca.astype(np.uint8))
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    mask = Image.new("L", (S, S), 0)
    inset = int(S * pad)
    ImageDraw.Draw(mask).ellipse((inset, inset, S - inset - 1, S - inset - 1), fill=255)
    if pad:
        crop = crop.resize((S - 2 * inset, S - 2 * inset), Image.LANCZOS)
        base = Image.new("RGB", (S, S), CREAM)
        base.paste(crop, (inset, inset))
        crop = base
    out.paste(crop, (0, 0), mask)
    if ring:
        d = ImageDraw.Draw(out)
        lw = int(S * 0.035)
        d.ellipse((inset + lw // 2, inset + lw // 2, S - inset - lw // 2 - 1, S - inset - lw // 2 - 1), outline=GREEN + (255,), width=lw)
    return out.resize((size, size), Image.LANCZOS)

medallion(256).save(os.path.join(BRAND, "medallion.png"), optimize=True)

# 4. favicon / apple-touch-icon: квадрат кремового кольору з медалькою
os.makedirs(PUBLIC, exist_ok=True)
def icon(size, pad=0.06, bg=True):
    m = medallion(1024)
    canvas = Image.new("RGBA", (1024, 1024), CREAM + (255,) if bg else (0, 0, 0, 0))
    inner = int(1024 * (1 - 2 * pad))
    canvas.alpha_composite(m.resize((inner, inner), Image.LANCZOS), (int(1024 * pad), int(1024 * pad)))
    return canvas.resize((size, size), Image.LANCZOS)

icon(180).convert("RGB").save(os.path.join(PUBLIC, "apple-touch-icon.png"), optimize=True)
icon(512).save(os.path.join(PUBLIC, "icon-512.png"), optimize=True)
icon(192).save(os.path.join(PUBLIC, "icon-192.png"), optimize=True)
fav = icon(64, pad=0.0, bg=False)
fav.save(os.path.join(PUBLIC, "favicon.png"))
fav.save(os.path.join(PUBLIC, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])

# 5. OG-зображення 1200×630
def lora(size, weight=700):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f

for lang, title, slogan, sub in [
    ("uk", "Зойка", "Смак справжньої ферми", "Козині сири з власної ферми · під замовлення"),
    ("en", "Zoika", "The taste of a real farm", "Goat cheese from our own farm · made to order"),
]:
    og = Image.new("RGBA", (1200, 630), CREAM + (255,))
    g = goat.copy()
    g.thumbnail((600, 600), Image.LANCZOS)
    og.alpha_composite(g, (1200 - g.width - 40, (630 - g.height) // 2))
    d = ImageDraw.Draw(og)
    d.text((80, 170), title, font=lora(128), fill=GREEN)
    d.text((84, 330), slogan, font=lora(44, 500), fill=BROWN)
    d.text((84, 420), sub, font=lora(28, 400), fill=(42, 42, 34))
    d.rectangle((84, 400, 300, 404), fill=(196, 86, 47))
    og.convert("RGB").save(os.path.join(PUBLIC, f"og-{lang}.jpg"), quality=88)
print("done")
