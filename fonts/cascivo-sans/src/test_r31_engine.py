"""Round 31, the engine: Sans's capitals stand as strong as its small letters.

    python3 -I -m unittest discover -s src -p test_r31_engine.py
"""

import functools
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np  # noqa: E402
from fontTools.pens.boundsPen import BoundsPen  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402

import family  # noqa: E402
from test_r30_engine import at, outline, runs  # noqa: E402
from fontTools.pens.areaPen import AreaPen  # noqa: E402

FONTS = os.path.join(family.ROOT, 'fonts') if family.SAVED else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fonts')
VF = os.path.join(FONTS, 'CascivoSans[opsz,wght].ttf')
VFI = os.path.join(FONTS, 'CascivoSans-Italic[opsz,wght].ttf')
WIDE = 'HEFLNUDPRBMOCGQSTAVWXYKZ'  # I has slabs and J a hook: their white is not a letter's
FLOORS = [(p, w, f) for p, fs in ((VF, (1.18, 1.14, 1.15)), (VFI, (1.19, 1.155, 1.165))) for w, f in zip((400, 700, 900), fs)]


@functools.lru_cache(maxsize=None)
def colour(path, wght, ch):
    """Ink per advance, in units of height."""
    font, pen = at(path, wght), AreaPen()
    outline(path, wght, ch).draw(pen)
    return abs(pen.value) / font['hmtx'][font.getBestCmap()[ord(ch)]][0]


def advance(path, wght, ch):
    font = at(path, wght)
    return font['hmtx'][font.getBestCmap()[ord(ch)]][0]


def stem(path, wght, ch):
    left, right = runs(outline(path, wght, ch), 200)[0]
    return right - left


def width(path, wght, ch):
    font = at(path, wght)
    pen = BoundsPen(font.getGlyphSet())
    font.getGlyphSet()[font.getBestCmap()[ord(ch)]].draw(pen)
    return pen.bounds[2] - pen.bounds[0]


@unittest.skipIf(family.SAVED, 'Sans only: the siblings draw their own capitals, and Math takes these from Sans')
@unittest.skipUnless(os.path.exists(VF), 'fonts not built')
class Capitals(unittest.TestCase):
    def test_capitals_are_as_dark_as_the_small_letters(self):
        # Mean ink per advance of the capitals over the n's. Inter has 1.19-1.20 at every weight; ours had 1.15, 1.11 and 1.11 at 400,
        # 700 and 900 (italic 1.16, 1.12, 1.13), now 1.20, 1.15, 1.16 (1.21, 1.17, 1.17)
        for path, wght, least in FLOORS:
            with self.subTest(font=os.path.basename(path), wght=wght):
                self.assertGreaterEqual(np.mean([colour(path, wght, c) for c in WIDE]) / colour(path, wght, 'n'), least)

    def test_capital_stems_are_heavier_than_small_ones(self):
        # one stem for H and n until round 31; Inter's H has 1.07 of its n's at 400. Thin keeps one: its capitals are as dark as Inter's
        for path in (VF, VFI):
            for wght, least in ((100, 0), (400, 3), (700, 3), (900, 3)):
                with self.subTest(font=os.path.basename(path), wght=wght):
                    self.assertGreaterEqual(round(stem(path, wght, 'H') - stem(path, wght, 'n')), least)

    def test_heavy_capitals_do_not_grow_wide(self):
        # H's advance grew from 748 at 400 to 802 at 900 (italic 740 to 788), where Inter's stays within 3%
        for path in (VF, VFI):
            with self.subTest(font=os.path.basename(path)):
                self.assertLessEqual(advance(path, 900, 'H') / advance(path, 400, 'H'), 1.03)

    def test_every_script_shares_the_capitals_stem(self):
        for path in (VF, VFI):
            for wght in (400, 900):
                want = stem(path, wght, 'H')
                for ch in 'ÉĦНПЦШΗΠΓ':
                    with self.subTest(font=os.path.basename(path), wght=wght, glyph=ch):
                        self.assertAlmostEqual(stem(path, wght, ch), want, delta=2)

    def test_small_cap_cyrillic_keeps_the_small_letters_stem(self):
        # и н п are drawn by capitals' functions, with the small letters' pen
        for wght in (400, 900):
            for ch in 'нпц':
                with self.subTest(wght=wght, glyph=ch):
                    self.assertAlmostEqual(stem(VF, wght, ch), stem(VF, wght, 'n'), delta=2)


class Files(unittest.TestCase):
    def test_left_sidebearings_are_left_to_the_decoder(self):
        # WOFF2's hmtx transform: every left sidebearing is its glyph's xMin, so the file does not store it. Nothing may be lost by it
        if family.ACTIVE or not os.path.isdir(FONTS):
            self.skipTest('a sibling packs its own files')
        files = [f for f in sorted(os.listdir(FONTS)) if f.endswith('.woff2')]
        self.assertTrue(files)
        for fn in files:
            with self.subTest(file=fn):
                font = TTFont(os.path.join(FONTS, fn))
                self.assertEqual(font.reader.tables['hmtx'].transformVersion, 1)
                glyf, hmtx = font['glyf'], font['hmtx']
                for name in font.getGlyphOrder():
                    self.assertEqual(hmtx[name][1], glyf[name].xMin if glyf[name].numberOfContours else 0, name)


if __name__ == '__main__':
    unittest.main()
