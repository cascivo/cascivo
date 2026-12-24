"""Round 18: Greek δ has its own shape (it was ∂, the Serbian б), the apostrophe clears ї, and in the sibling families αλ, the Bold
desktop files' dots below, and the second names ∂ ∆ ∏ ∕ ∙. Every family that is built."""

import glob
import math
import os
import unittest

import numpy as np

from test_font import shaped_gaps
from test_r11_shapes import SIZES, runs
from test_r13_marks import face, freetype, hb, shape
from test_r14_characters import WEIGHTS
from test_r14_characters import built as upright_and_italic
from test_r17_shapes import instance, raster

MONO_ITALIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cascivo-mono', 'fonts', 'CascivoMono-Italic[opsz,wght].ttf')
YI_CLEAR = 10  # units of white an apostrophe keeps from ї's dots
COUNTER_STEP = 3  # units an edge of δ's counter may jump between two rows, over what o's does
DESKTOP = [p for d in ('sans', 'mono') for p in sorted(glob.glob(os.path.join(os.path.dirname(__file__), '..', '..', f'cascivo-{d}', 'fonts', '*-Bold*.ttf')))]
NAMES = {'∂': 'б', '∆': 'Δ', '∏': 'Π', '∕': '⁄', '∙': '·'}  # a sign and the character whose glyph it is


def built():
    return upright_and_italic() | ({'Mono Italic': MONO_ITALIC} if os.path.exists(MONO_ITALIC) else {})


def edge_step(m, side):
    """The largest jump between rows of the first counter's left (0) or right (1) edge through its middle half."""
    rows = [r for r in map(runs, m) if len(r) == 2]
    white = [(r[0][1], r[1][0])[side] for r in rows[len(rows) // 4:3 * len(rows) // 4]]
    return max(abs(a - b) for a, b in zip(white, white[1:]))


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Delta(unittest.TestCase):
    def each(self):
        for kind, path in built().items():
            slant = math.tan(math.radians(-instance(path, 400, 14)['post'].italicAngle))
            for wght in WEIGHTS:
                for opsz in SIZES:
                    yield {'font': kind, 'wght': wght, 'opsz': opsz}, path, wght, opsz, slant

    def test_neck_leaves_from_the_left(self):
        # ∂ climbs on the right and curls left; δ's neck crosses over the bowl from the right to a flag that starts on the left
        for sub, path, wght, opsz, slant in self.each():
            with self.subTest(**sub):
                m, top, left = raster(path, 'δ', wght, opsz)
                o, otop, oleft = raster(path, 'o', wght, opsz)
                y = round((top + otop) / 2)  # half way from the bowl to the top
                x = np.flatnonzero(m[top - y]) + left - slant * (y - otop / 2)
                self.assertLess(x.min(), oleft + 0.4 * o.shape[1])

    def test_sits_on_the_line_like_o(self):
        for sub, path, wght, opsz, _ in self.each():
            with self.subTest(**sub):
                font, _, _ = face(path, wght, opsz)
                d, o = (font.get_glyph_h_advance(font.get_nominal_glyph(ord(c))) for c in 'δo')
                self.assertEqual(d, o)

    def test_counter_has_no_step(self):
        for sub, path, wght, opsz, _ in self.each():
            with self.subTest(**sub):
                d, o = (raster(path, c, wght, opsz) for c in 'δo')
                bowl = d[0][d[1] - o[1]:]  # δ's rows from o's top down
                for side in (0, 1):
                    self.assertLessEqual(edge_step(bowl, side), edge_step(o[0], side) + COUNTER_STEP)


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Kerning(unittest.TestCase):
    def clear(self, pairs, least, fonts):
        for kind, path in fonts.items():
            for pair in pairs:
                for wght in (100, 400, 500, 700, 800, 900):
                    for opsz in SIZES:
                        with self.subTest(font=kind, pair=pair, wght=wght, opsz=opsz):
                            self.assertGreaterEqual(shaped_gaps(hb, path, pair, wght, opsz)[0][0], least)

    def test_apostrophe_clears_yi(self):
        self.clear(('’ї', 'ʼї', "'ї"), YI_CLEAR, {k: p for k, p in built().items() if not k.startswith('Mono')})  # з’їзд, об’їхати: -56

    def test_dialytika_clears_delta(self):
        self.clear(('ϊδ',), YI_CLEAR, built())  # παϊδάκια: the new δ's flag starts on the left, under ϊ's dot (4 in the italic)

    def test_alpha_lambda_do_not_fuse(self):
        self.clear(('αλ', 'άλ'), 12, {k: p for k, p in built().items() if k.startswith('Serif')})  # καλά, άλλο


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Siblings(unittest.TestCase):
    def test_second_names_are_the_same_glyph(self):
        for kind, path in built().items():
            if kind.startswith('Sans'):
                continue  # 108 and 136 bytes there
            font = instance(path, 400, 14)
            cmap = font.getBestCmap()
            for sign, char in NAMES.items():
                with self.subTest(font=kind, sign=sign):
                    self.assertIn(ord(sign), cmap)
                    parts = font['glyf'][cmap[ord(sign)]].components
                    base = shape(path, 'б', 400, lang='sr')[0][0] if sign == '∂' else cmap[ord(char)]
                    if char == 'Π':  # itself П
                        base = cmap[ord('П')]
                    self.assertEqual([(c.glyphName, c.x, c.y) for c in parts], [(base, 0, 0)])

    @unittest.skipUnless(DESKTOP, 'no family with Bold desktop files is built')
    def test_dot_below_stands_off_its_letter_at_text_sizes(self):
        # ttfautohint rounds the dot's offset by itself: at 13-14 px it lay against the bowl (no row under 128 between them)
        for path in DESKTOP:
            f = freetype.Face(path)
            for ch in 'ạẹịọụḥṣṭ':
                if not f.get_char_index(ch):
                    continue
                for px in range(11, 25):
                    f.set_pixel_sizes(0, px)
                    f.load_char(ch, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_AUTOHINT)
                    b, top = f.glyph.bitmap, f.glyph.bitmap_top
                    rows = [max(b.buffer[y * b.pitch:y * b.pitch + b.width]) for y in range(b.rows) if top - y <= 0]
                    with self.subTest(file=os.path.basename(path), ch=ch, px=px):
                        self.assertLess(min(rows[:-1]), 128)


if __name__ == '__main__':
    unittest.main()
