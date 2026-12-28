"""Joins the accept-bar renders into one mockup: before, after and the Details sheet, dark over light.

    TARO_PLAYWRIGHT=<playwright module dir> python3 -I tools/mockup-accept-bar.py <out.png>
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

out = sys.argv[1]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
scratch = tempfile.mkdtemp(prefix="accept-bar.")
columns = [("before", "Today: the card under the reply"), ("ready", "After: the bar, reply last"), ("details", "After: Details opens the card")]
rows = []
for theme in ("dark", "light"):
    images = []
    for fixture, _ in columns:
        path = os.path.join(scratch, f"{fixture}-{theme}.png")
        subprocess.run(["node", os.path.join(root, "tools/render.mjs"), "accept-bar", fixture, theme, path], check=True, capture_output=True)
        images.append(Image.open(path).convert("RGB"))
    rows.append(images)
gap, head = 24, 44
width = sum(image.width for image in rows[0]) + gap * (len(columns) + 1)
height = sum(max(image.height for image in row) + head + gap for row in rows) + gap
sheet = Image.new("RGB", (width, height), "#888888")
draw = ImageDraw.Draw(sheet)
y = gap
for row in rows:
    x = gap
    for (fixture, caption), image in zip(columns, row):
        draw.text((x, y + 10), caption, fill="#ffffff")
        sheet.paste(image, (x, y + head))
        x += image.width + gap
    y += max(image.height for image in row) + head + gap
sheet.save(out)
print(out)
