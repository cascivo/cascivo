"""Round 20 (engine): the ogonek grows out of its letter in one curve, ! ¡ keep white over the dot, and $ € § and the slash of ø weigh
what the figures and letters beside them do. Every family that is built; Sans while glyphs.SANS_ROUND_20 is on. Mono draws its own ! $ €
and Serif its own €, and their ø was right."""

import functools
import math
import unittest

import numpy as np
import pathops
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

import glyphs as GL
from test_r11_shapes import SIZES, runs
from test_r13_marks import freetype, hb
from test_r14_characters import WEIGHTS
from test_r17_shapes import PINHOLE, raster
from test_r18_engine import built

OGONEK = {'ą': 'a', 'ę': 'e', 'į': 'i', 'ų': 'u', 'Ą': 'A', 'Ę': 'E', 'Į': 'I', 'Ų': 'U'}
FLAT_FOOT = 'ąųĄ'  # end in a straight stem or leg on the right, whose side the ogonek carries on (Mono's and Serif's į has a foot)
EXCLAM = {'Serif': 30}  # units of white over the dot from Bold up; its dot is round and reads apart sooner
EXCLAM_CLEAR = 38


def fonts(*leave):
    """The built families that have round 20's shapes, but for those whose name starts with one of `leave`."""
    return {k: p for k, p in built().items() if not k.startswith(leave) and (GL.SANS_ROUND_20 or not k.startswith('Sans'))}


@functools.lru_cache(maxsize=None)
def slim(path):
    """(the family's file with only the ogonek letters, tan of its slant): instancing the whole font at every setting takes minutes."""
    font = TTFont(path)
    slant = math.tan(math.radians(-font['post'].italicAngle))
    options = subset.Options(layout_features=[], hinting=False)
    s = subset.Subsetter(options)
    s.populate(text=''.join(OGONEK) + ''.join(OGONEK.values()))
    s.subset(font)
    return font, slant


@functools.lru_cache(maxsize=None)
def glyphset(path, wght, opsz):
    font = instantiateVariableFont(slim(path)[0], {'wght': wght, 'opsz': opsz})
    return font.getGlyphSet(), font.getBestCmap()


def pinholes(path, char, wght, opsz):
    """The areas of the glyph's tiny inner contours, its overlapping strokes joined."""
    glyphs, cmap = glyphset(path, wght, opsz)
    shape = pathops.Path()
    glyphs[cmap[ord(char)]].draw(shape.getPen(glyphSet=glyphs))
    shape.simplify()
    return [round(abs(c.area)) for c in shape.contours if PINHOLE[0] < abs(c.area) < PINHOLE[1]]


def parts(m):
    from scipy import ndimage as ndi

    return ndi.label(np.pad(m, 1), np.ones((3, 3)))[1]


def counters(m):
    from scipy import ndimage as ndi

    n = ndi.label(~np.pad(m, 1))[0]
    return int((np.bincount(n.ravel())[1:] > 200).sum()) - 1  # all but the outside, and slivers


@unittest.skipIf(hb is None or not fonts(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Engine(unittest.TestCase):
    def each(self, chars, *leave, wghts=WEIGHTS, sizes=SIZES):
        for kind, path in fonts(*leave).items():
            for wght in wghts:
                for opsz in sizes:
                    for c in chars:
                        yield {'font': kind, 'char': c, 'wght': wght, 'opsz': opsz}, path, c, wght, opsz

    def test_ogonek_stays_on_its_letter(self):
        # at Thin it hung beside į Ą Ų
        for sub, path, c, wght, opsz in self.each(OGONEK):
            with self.subTest(**sub):
                self.assertEqual(parts(raster(path, c, wght, opsz)[0]), parts(raster(path, OGONEK[c], wght, opsz)[0]))
                self.assertEqual(pinholes(path, c, wght, opsz), pinholes(path, OGONEK[c], wght, opsz))

    def test_ogonek_carries_on_the_stem(self):
        # it started left of the stem's right side and stood out on the left: a step under the foot
        for sub, path, c, wght, opsz in self.each(FLAT_FOOT, 'Serif'):
            with self.subTest(**sub):
                m, top, _ = raster(path, c, wght, opsz)
                foot, below = (runs(m[top - y]) for y in (6, -6))
                self.assertLess(min(abs(foot[-1][1] - r[1]) for r in below), 20)  # the bowl of a and u overshoots the line too

    def test_ogonek_inner_edge_is_smooth(self):
        # a pen wider than its curve folded the inner edge into teeth from Bold up
        for sub, path, c, wght, opsz in self.each('ąęįųĄ'):
            with self.subTest(**sub):
                m, top, _ = raster(path, c, wght, opsz)
                slant = slim(path)[1]
                below = [runs(r) for r in m[top + 26:]]  # clear of the rounds' overshoot
                self.assertLessEqual(max(map(len, below)), 2)  # the neck, and the tail's tip
                inner = [r[0][1] + y * slant for y, r in enumerate(below)]
                split = next((i for i, r in enumerate(below) if len(r) == 2), None)
                stop = split if split is not None else int(np.argmin(inner[: len(inner) * 2 // 3]))
                self.assertLess(max((b - a for a, b in zip(inner[:stop], inner[1:stop])), default=0), 3)

    def test_exclam_keeps_white_over_its_dot(self):
        for sub, path, c, wght, opsz in self.each('!¡', 'Mono', wghts=(700, 800, 900)):
            with self.subTest(**sub):
                white = int((~raster(path, c, wght, opsz)[0].any(1)).sum())
                self.assertGreaterEqual(white, EXCLAM.get(sub['font'].split()[0], EXCLAM_CLEAR))

    def ink(self, path, c, wght, opsz):
        return raster(path, c, wght, opsz)[0].sum()

    def test_signs_weigh_as_the_figures(self):
        # Mono holds its own three in test_r20_mono.py: a § this heavy shuts its hooks in the cell
        # ink against the 5's; Inter's $ 1.23 and 1.16, € 1.00 and 0.90, § 1.06 and 1.02 at 700 and 900
        for c, least, leave in (('$', {700: 1.03, 900: 0.97}, ('Mono', 'Serif')), ('€', {700: 0.95, 900: 0.88}, ('Mono', 'Serif')), ('§', {400: 0.92, 700: 0.93, 900: 0.92}, ('Mono',))):
            for wght, share in least.items():
                for sub, path, _, _, opsz in self.each(c, *leave, wghts=(wght,)):
                    with self.subTest(**sub):
                        self.assertGreaterEqual(self.ink(path, c, wght, opsz) / self.ink(path, '5', wght, opsz), share)

    def test_heavier_signs_keep_their_counters(self):
        for sub, path, c, wght, opsz in self.each('$€§', 'Mono', wghts=(700, 800, 900)):
            with self.subTest(**sub):
                self.assertEqual(counters(raster(path, c, wght, opsz)[0]), counters(raster(path, c, 400, 14)[0]))

    def test_slash_is_lighter_than_its_heavy_letter(self):
        # ø's ink against o's: Inter's 1.17 and 1.11 at 700 and 900
        for wght, most in ((700, 1.30), (900, 1.25)):
            for sub, path, c, _, opsz in self.each('øØ', 'Mono', 'Serif', wghts=(wght,)):
                with self.subTest(**sub):
                    self.assertLessEqual(self.ink(path, c, wght, opsz) / self.ink(path, {'ø': 'o', 'Ø': 'O'}[c], wght, opsz), most)

    def test_t_caron_stands_clear_of_the_crossbar(self):
        for sub, path, c, wght, opsz in self.each('ť', 'Mono'):
            with self.subTest(**sub):
                self.assertEqual(parts(raster(path, c, wght, opsz)[0]), 2)


if __name__ == '__main__':
    unittest.main()
