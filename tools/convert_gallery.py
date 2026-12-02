# Конвертация .heic -> .jpg для галереи сайта-приглашения.
# Порядок - по дате съемки из EXIF (DateTimeOriginal), иначе по имени.
# Ресайз по длинной стороне до 1600 px, JPEG quality 85.
#
# Использование:
#   python tools/convert_gallery.py "<папка с heic>" "<папка назначения>"

import os
import sys
import glob

from pillow_heif import register_heif_opener
from PIL import Image, ImageOps

register_heif_opener()

SRC = sys.argv[1]
DST = sys.argv[2]
MAX_SIDE = 1600
EXTS = (".heic", ".heif", ".jpg", ".jpeg", ".png")


def exif_datetime(path):
    """Дата съемки из EXIF (36867 = DateTimeOriginal, 306 = DateTime)."""
    try:
        ex = Image.open(path).getexif()
        return ex.get(36867) or ex.get(306) or "9999-99-99"
    except Exception:
        return "9999-99-99"


files = [
    f
    for f in glob.glob(os.path.join(SRC, "*"))
    if os.path.isfile(f) and os.path.splitext(f)[1].lower() in EXTS
]

if not files:
    print("Нет фото в", SRC)
    sys.exit(1)

files.sort(key=lambda p: (exif_datetime(p), os.path.basename(p).lower()))
os.makedirs(DST, exist_ok=True)

total_bytes = 0
for i, path in enumerate(files, 1):
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    w, h = im.size
    scale = MAX_SIDE / max(w, h)
    if scale < 1:
        im = im.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    out = os.path.join(DST, f"gallery-{i}.jpg")
    im.save(out, "JPEG", quality=85, optimize=True, progressive=True)
    size = os.path.getsize(out)
    total_bytes += size
    print(f"{i:2d} <- {os.path.basename(path)}  {size // 1024} KB  {exif_datetime(path)}")

print(f"\nИТОГО: {len(files)} фото, {total_bytes // 1024 // 1024} МБ")
