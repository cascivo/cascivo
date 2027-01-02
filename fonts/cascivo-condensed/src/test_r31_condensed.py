"""Round 31 gates, Condensed: the small figures, $ and ₩ carry the weight of the text, and ½ ¼ ¾ are no wider than a condensed face's."""
import functools
import io
import unittest

import pathops
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.perimeterPen import PerimeterPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

from test_r30_condensed import STYLES, face

SUPERS, FRACTIONS = '⁰¹²³⁴⁵⁶⁷⁸⁹', '½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚'


@functools.lru_cache(maxsize=None)
def at(style, wght, opsz):
    b = io.BytesIO()
    instantiateVariableFont(TTFont(STYLES[style]), {'wght': wght, 'opsz': opsz}).save(b)
    return TTFont(b)


def outline(ch, *where):
    font = at(*where)
    gs, path = font.getGlyphSet(), pathops.Path()
    gs[font.getBestCmap()[ord(ch)]].draw(path.getPen(glyphSet=gs))
    path.simplify()
    return path


@functools.lru_cache(maxsize=None)
def stroke(ch, *where):
    """The mean stroke: the outline's area over half its perimeter."""
    path, area, perimeter = outline(ch, *where), AreaPen(), PerimeterPen()
    path.draw(area)
    path.draw(perimeter)
    return abs(area.value) / (perimeter.value / 2)


class Round31(unittest.TestCase):
    def test_small_figures_carry_the_texts_weight(self):
        # the 2's and 3's stroke over the n's: 0.70, 0.60 and 0.57 before; Roboto Condensed's 0.78, 0.66 and 0.62
        for style in STYLES:
            for wght, least in ((400, 0.76), (700, 0.63), (900, 0.59)):
                for ch in '²³₂₃':
                    with self.subTest(style=style, wght=wght, char=ch):
                        self.assertGreaterEqual(stroke(ch, style, wght, 14) / stroke('n', style, wght, 14), least)

    def test_fractions_are_condensed(self):
        # ½ was 813, 893 and 951 units wide; Roboto Condensed's 678, 663 and 652
        for style in STYLES:
            for wght, most in ((400, 650), (700, 670), (900, 680)):
                for ch in '½¼':
                    with self.subTest(style=style, wght=wght, char=ch):
                        self.assertLessEqual(face(style, wght).advance(ch), most)

    def test_fractions_keep_figures_and_slash_apart(self):
        for style in STYLES:
            for wght in (100, 400, 700, 900):
                for opsz in (8, 14, 48):
                    for ch in FRACTIONS:
                        with self.subTest(style=style, wght=wght, opsz=opsz, char=ch):
                            outer = [c for c in outline(ch, style, wght, opsz).contours if c.clockwise == outline('1', style, wght, opsz).clockwise]
                            self.assertEqual(len(outer), 3)

    def test_raised_figures_keep_apart(self):
        for wght, least in ((400, 18), (700, 25), (900, 25)):
            for a in SUPERS:
                for b in SUPERS:
                    with self.subTest(wght=wght, pair=a + b):
                        self.assertGreaterEqual(face('upright', wght).white(a + b), least)

    def test_raised_one_has_no_empty_cell_around_it(self):
        # ¹²: 73 units of white at Regular, ²³ 18
        for wght in (400, 700, 900):
            self.assertLessEqual(face('upright', wght).white('¹²'), 62, wght)

    def test_money_carries_the_figures_weight(self):
        # over the 5's stroke at 700 and 900: $ 0.89 and 0.88, ₩ 0.69 and 0.61
        for style in STYLES:
            for ch, wght, least in (('$', 700, 0.89), ('$', 900, 0.89), ('₩', 700, 0.75), ('₩', 900, 0.69)):
                with self.subTest(style=style, wght=wght, char=ch):
                    self.assertGreaterEqual(stroke(ch, style, wght, 14) / stroke('5', style, wght, 14), least)

    def test_dollar_stays_open(self):
        for style in STYLES:
            for wght in (700, 900):
                for opsz in (8, 14, 48):
                    with self.subTest(style=style, wght=wght, opsz=opsz):
                        holes = [abs(c.area) for c in outline('$', style, wght, opsz).contours if 30 < abs(c.area) < 40_000]
                        self.assertEqual(len(holes), 2)
                        self.assertGreaterEqual(min(holes), 1_400)


if __name__ == '__main__':
    unittest.main()
