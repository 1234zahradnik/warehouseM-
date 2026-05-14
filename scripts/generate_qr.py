"""Generate QR code PNGs for every bin in the warehouse.

Usage:
    pip install qrcode pillow
    python scripts/generate_qr.py

Output: ./labels/qr_<BIN_ID>.png — one PNG per bin, labeled with the bin ID
underneath the QR so a human can read it if the camera fails.

Edit BASE_URL if your GitHub Pages URL is different. Edit BINS to match your
real warehouse — start with the 5-10 bins you want to test first, then expand.
"""

from __future__ import annotations

import os
from pathlib import Path

import qrcode
from PIL import Image, ImageDraw, ImageFont

BASE_URL = "https://1234zahradnik.github.io/warehouseM-/?bin="

# Start with a small set so you can iterate; add the rest once printing/scanning
# works in the shop.
# 4 aisles x 8 positions x 2 sides = 64 labels. Side A vs B is which side of
# the walkway the rack sits on. So A-01-03-A and A-01-03-B are the same
# position number, opposite sides of aisle 01.
BINS: list[str] = [
    f"A-{aisle:02d}-{pos:02d}-{side}"
    for aisle in range(1, 5)
    for pos in range(1, 9)
    for side in ("A", "B")
]

OUT_DIR = Path(__file__).resolve().parent.parent / "labels"
LABEL_PX = 48   # caption strip height
QR_BOX = 12     # qrcode box size — bigger = larger printed QR


def make_label(bin_id: str) -> Image.Image:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=QR_BOX,
        border=2,
    )
    qr.add_data(BASE_URL + bin_id)
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="black", back_color="white").convert("RGB")

    w, h = qr_img.size
    out = Image.new("RGB", (w, h + LABEL_PX), "white")
    out.paste(qr_img, (0, 0))

    draw = ImageDraw.Draw(out)
    try:
        font = ImageFont.truetype("arial.ttf", 28)
    except OSError:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), bin_id, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    draw.text(((w - tw) / 2, h + (LABEL_PX - th) / 2 - 4), bin_id, fill="black", font=font)
    return out


def main() -> None:
    OUT_DIR.mkdir(exist_ok=True)
    for bin_id in BINS:
        img = make_label(bin_id)
        path = OUT_DIR / f"qr_{bin_id}.png"
        img.save(path)
        print(f"wrote {path}")
    print(f"\nDone. {len(BINS)} labels in {OUT_DIR}")


if __name__ == "__main__":
    main()
