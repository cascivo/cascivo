"""Round 17 (shapes): ß's stem and foot stay apart, and ð's ascender runs to its end without a knot. Every family that is built."""

import functools
import math
import unittest

import numpy as np
from fontTools.ttLib import TTFont

from test_r11_shapes import SIZES, runs
from test_r13_marks import face, freetype, hb
from test_r14_characters import WEIGHTS, built

GAP = 30  # units of white between ß's stem and its foot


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


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Shapes(unittest.TestCase):
    def each(self, chars, sizes=SIZES, wghts=WEIGHTS):
        for kind, path in built().items():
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


if __name__ == '__main__':
    unittest.main()
