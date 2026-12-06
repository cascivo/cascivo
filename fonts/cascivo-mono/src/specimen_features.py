"""Render fonts/cascivo-mono/specimens/features.png (cv01-cv04 and calt, each off then on, at 100/400/900):
python3 -I fonts/cascivo-mono/src/specimen_features.py"""
import os

from PIL import Image, ImageDraw, ImageFont, features

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
VF = os.path.join(ROOT, 'fonts', 'CascivoMono[opsz,wght].ttf')
assert features.check('raqm'), 'needs Pillow with libraqm (OpenType features)'


def face(size, wght=400):
    f = ImageFont.truetype(VF, size, layout_engine=ImageFont.Layout.RAQM)
    f.set_variation_by_axes([14, wght] if f.get_variation_axes()[0]['name'] in (b'Optical size', 'Optical size') else [wght, 14])
    return f


CODE = 'a == b && c != d || x -> y => z <= w >= v :: p // q |> f <=> ==='
rows = []
for w in (100, 400, 900):
    rows.append((face(15), f'{w}: plain (calt off), then calt on; cells marked under each line', None, False))
    rows.append((face(34, w), CODE, ['-calt'], True))
    rows.append((face(34, w), CODE, None, True))
rows.append((face(15), 'runs left alone: ==== --> /// :::  ·  cv01-cv04 off, then on', None, False))
rows.append((face(34), '==== --> /// ::: 0 a f l á ľ  af1l0 file', None, False))
rows.append((face(34), '==== --> /// ::: 0 a f l á ľ  af1l0 file', ['cv01', 'cv02', 'cv03', 'cv04'], False))
rows.append((face(34, 900), '0 a f l á ľ  af1l0 file', None, False))
rows.append((face(34, 900), '0 a f l á ľ  af1l0 file', ['cv01', 'cv02', 'cv03', 'cv04'], False))
img = Image.new('L', (1440, 40 + 56 * len(rows)), 255)
d = ImageDraw.Draw(img)
y = 20
for f, s, feats, grid in rows:
    d.text((30, y), s, font=f, fill=0, features=feats)
    if grid:  # one tick per cell: a calt output never moves the cell boundaries
        cw = f.getlength('0')
        for i in range(len(s) + 1):
            d.line((30 + i * cw, y + 46, 30 + i * cw, y + 50), fill=150)
    y += 56
out = os.path.join(ROOT, 'specimens', 'features.png')
img.save(out)
print(out)
