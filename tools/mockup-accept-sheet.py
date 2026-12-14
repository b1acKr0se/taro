"""Joins the delivery-sheet renders into one mockup: before over after, desktop then phone, dark.

    TARO_PLAYWRIGHT=<playwright module dir> python3 -I tools/mockup-accept-sheet.py <out.png>
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

out = sys.argv[1]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
scratch = tempfile.mkdtemp(prefix="accept-sheet.")
columns = [
    ("before-desktop", "Today, desktop: narrow, buttons at the end of the scroll"),
    ("after-desktop", "After, desktop: wider, buttons pinned"),
    ("before-phone", "Today, phone"),
    ("after-phone", "After, phone: buttons pinned"),
]
images = []
for fixture, _ in columns:
    path = os.path.join(scratch, f"{fixture}.png")
    subprocess.run(["node", os.path.join(root, "tools/render.mjs"), "accept-sheet", fixture, "dark", path], check=True, capture_output=True)
    images.append(Image.open(path).convert("RGB"))
gap, head = 24, 44
rows = [images[0:2], images[2:4]]
names = [columns[0:2], columns[2:4]]
width = max(sum(image.width for image in row) + gap * (len(row) + 1) for row in rows)
height = sum(max(image.height for image in row) + head + gap for row in rows) + gap
sheet = Image.new("RGB", (width, height), "#888888")
draw = ImageDraw.Draw(sheet)
y = gap
for row, labels in zip(rows, names):
    x = gap
    for (fixture, caption), image in zip(labels, row):
        draw.text((x, y + 10), caption, fill="#ffffff")
        sheet.paste(image, (x, y + head))
        x += image.width + gap
    y += max(image.height for image in row) + head + gap
sheet.save(out)
print(out)
