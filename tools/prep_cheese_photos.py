"""Готує фото сирів від клієнта для сайту.

Що робить: знаходить сир на білому тлі, кадрує в квадрат так, щоб сир займав однакову частку кадру
(у сітці каталогу всі сири виглядають одного масштабу), і зберігає JPEG 1600×1600 у src/assets/cheeses/<slug>.jpg.
Біле тло лишається білим: на сайті фото лежить на теплому фоні з mix-blend-mode: multiply,
тож біле стає кольором фону, а тіні зберігаються.

Запуск (з папки site/):  python3 tools/prep_cheese_photos.py "../сири зображення "
Відповідність «файл → slug» у MAP нижче; новий сир = новий рядок.
"""
import sys
import unicodedata
from pathlib import Path

import numpy as np
from PIL import Image

MAP = {
    'Іскристий': 'iskrystyi',
    'Витриманий': 'vytrymanyi',
    'Гауда': 'gauda',
    'Корона': 'korona',
    'Молодий': 'molodyi',
    'Памір': 'pamir',
    'Середній': 'serednii',
    'Український': 'ukrainskyi',
    'Чорний оксамит': 'chornyi-oksamyt',
}
SIZE = 1600
FILL = 0.8  # частка кадру, яку займає довша сторона сиру
OUT = Path(__file__).resolve().parent.parent / 'src' / 'assets' / 'cheeses'


def frame(im: Image.Image) -> Image.Image:
    a = np.asarray(im.convert('RGB'))
    mask = a.min(axis=2) < 238  # усе, що не чисто біле: сир і його тінь
    ys, xs = np.where(mask)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    side = max(x1 - x0, y1 - y0) / FILL
    box = (round(cx - side / 2), round(cy - side / 2), round(cx + side / 2), round(cy + side / 2))
    canvas = Image.new('RGB', (round(side), round(side)), 'white')
    # crop може виходити за межі оригіналу: вставляємо на біле полотно, щоб не було чорних країв
    src = im.convert('RGB').crop((max(box[0], 0), max(box[1], 0), min(box[2], im.width), min(box[3], im.height)))
    canvas.paste(src, (max(-box[0], 0), max(-box[1], 0)))
    return canvas.resize((SIZE, SIZE), Image.LANCZOS)


def main(src_dir: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for f in sorted(Path(src_dir).glob('*.jpg')):
        # macOS зберігає імена в NFD («й» = «и» + знак), а ключі MAP у NFC
        name = unicodedata.normalize('NFC', f.stem).split(' 0,')[0].strip()
        slug = MAP.get(name)
        if not slug:
            print(f'пропущено (немає в MAP): {f.name}')
            continue
        frame(Image.open(f)).save(OUT / f'{slug}.jpg', quality=88, optimize=True, progressive=True)
        print(f'{f.name} → src/assets/cheeses/{slug}.jpg')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '../сири зображення ')
