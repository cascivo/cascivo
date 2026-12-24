"""Round 17 (shapes): ß's stem and foot stay apart, ð's ascender runs to its end without a knot, and accents typed on ø æ ə ŋ, the
ogonek's join, ŧ's bar and Ossetian Ӕ ӕ. Every family that is built; Sans takes the last four only with composites.SANS_ROUND_17."""

import functools
import math
import unittest

import numpy as np
import pathops
from fontTools.ttLib import TTFont

from composites import SANS_ROUND_17
from test_r11_shapes import SIZES, runs
from test_r13_marks import face, freetype, hb
from test_r14_characters import WEIGHTS, built

GAP = 30  # units of white between ß's stem and its foot
BAR = 36  # units ŧ's bar stands out left of its stem, at least
PINHOLE = (30, 2500)  # units²: a white closed in that small is a hole at a join, not a counter


def fonts(part=None):
    """The built families that have `part` of round 17 (no part: all of them)."""
    return {k: p for k, p in built().items() if part is None or not k.startswith('Sans') or part in SANS_ROUND_17}


@functools.lru_cache(maxsize=None)
def instance(path, wght, opsz):
    from fontTools.varLib.instancer import instantiateVariableFont

    return instantiateVariableFont(TTFont(path), {'wght': wght, 'opsz': opsz})


def raster(path, char, wght, opsz=14):
    """(pixels at 1 px per unit, the row of the top one above the baseline, the left one's x)."""
    font, ft, _ = face(path, wght, opsz)
    ft.load_glyph(font.get_nominal_glyph(ord(char)), freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_RENDER)
    g, b = ft.glyph, ft.glyph.bitmap
    return np.array(b.buffer, dtype=np.uint8).reshape(b.rows, b.pitch)[:, :b.width] >= 128, g.bitmap_top, g.bitmap_left


def pinholes(path, char, wght, opsz):
    """The areas of the glyph's tiny inner contours, its overlapping strokes joined."""
    font, _, order = face(path, wght, opsz)
    shape = pathops.Path()
    instance(path, wght, opsz).getGlyphSet()[order[font.get_nominal_glyph(ord(char))]].draw(shape.getPen(glyphSet=instance(path, wght, opsz).getGlyphSet()))
    shape.simplify()
    return [round(abs(c.area)) for c in shape.contours if PINHOLE[0] < abs(c.area) < PINHOLE[1]]


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Shapes(unittest.TestCase):
    def each(self, chars, part=None, sizes=SIZES, wghts=WEIGHTS):
        for kind, path in fonts(part).items():
            for c in chars:
                for wght in wghts:
                    for opsz in sizes:
                        yield {'font': kind, 'char': c, 'wght': wght, 'opsz': opsz}, path, c, wght, opsz

    def test_eszett_foot_stands_off_the_stem(self):
        for sub, path, c, wght, opsz in self.each('ß'):
            with self.subTest(**sub):
                m, top, _ = raster(path, c, wght, opsz)
                white = []
                for y in range(6, 19):  # rows through the foot and, in Serif, the stem's foot serif
                    r = runs(m[top - y])
                    white.append(r[1][0] - r[0][1] if len(r) > 1 else 0)
                self.assertGreaterEqual(min(white), GAP)

    def test_eth_ascender_climbs_to_its_end(self):
        # an arc over the top came down again to a stub beside the bar: a knot, with a ledge under it
        for sub, path, c, wght, opsz in self.each('ð'):
            with self.subTest(**sub):
                m, top, left = raster(path, c, wght, opsz)
                slant = math.tan(math.radians(-instance(path, wght, opsz)['post'].italicAngle))
                ys, xs = np.nonzero(m)
                y, x = top - ys, left + xs - (top - ys) * slant  # upright again
                bowl = x[(y > 150) & (y < 350)]
                lo, w = bowl.min(), bowl.max() - bowl.min()
                end, middle = (y[(x >= lo + k * w) & (x < lo + (k + 0.02) * w)].max() for k in (0.27, 0.44))
                self.assertGreater(end, middle + 10)

    def test_typed_accent_sits_above_the_letter(self):
        for kind, path in fonts('anchors').items():
            for base in 'øØæÆəƏŋŊ':
                for wght in (400, 900):
                    with self.subTest(font=kind, base=base, wght=wght):
                        font, _, _ = face(path, wght)
                        if not font.get_nominal_glyph(ord(base)):
                            continue
                        buf = hb.Buffer()
                        buf.add_str(base + '\u0301')
                        buf.guess_segment_properties()
                        hb.shape(font, buf)
                        if len(buf.glyph_infos) == 1:  # a letter with that accent of its own
                            continue
                        (a, b), (_, p) = buf.glyph_infos, buf.glyph_positions
                        letter, mark = font.get_glyph_extents(a.codepoint), font.get_glyph_extents(b.codepoint)
                        x = buf.glyph_positions[0].x_advance + p.x_offset + mark.x_bearing + mark.width / 2
                        # Ø's slash tip stands a little above the O, beside the accent
                        self.assertGreater(p.y_offset + mark.y_bearing + mark.height, letter.y_bearing - 20, 'on or under the letter')
                        self.assertTrue(letter.x_bearing < x < letter.x_bearing + letter.width, 'beside the letter')

    def test_ogonek_joins_without_a_pinhole(self):
        for sub, path, c, wght, opsz in self.each('ąų', 'ogonek_join'):
            with self.subTest(**sub):
                self.assertEqual(pinholes(path, c, wght, opsz), [])

    def test_tbar_keeps_the_left_of_its_bar(self):
        for sub, path, c, wght, opsz in self.each('ŧ', 'tbar'):
            with self.subTest(**sub):
                m, top, _ = raster(path, c, wght, opsz)
                slant = math.tan(math.radians(-instance(path, wght, opsz)['post'].italicAngle))
                start = lambda y: runs(m[top - y])[0][0] - y * slant
                # the stem's side shows between the two bars, the only rows there that no bar pushes further left
                self.assertGreaterEqual(max(map(start, range(230, 400))) - min(map(start, range(150, 300))), BAR)

    def test_ossetian_ae(self):
        for kind, path in fonts('ossetian').items():
            cmap = TTFont(path).getBestCmap()
            for cp, latin in ((0x4D4, 'Æ'), (0x4D5, 'æ')):
                with self.subTest(font=kind, cp=hex(cp)):
                    self.assertIn(cp, cmap)


if __name__ == '__main__':
    unittest.main()
