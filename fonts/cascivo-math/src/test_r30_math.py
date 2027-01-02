"""Gates for Cascivo Math, round 30: the large operators it lacked, and arrows, inclusions, ∖ and ∞ at the size formulas have them.

Build first: CASCIVO_FAMILY=math python3 -I ../cascivo-sans/src/build.py. Run from fonts/cascivo-math: python3 -I -m unittest discover -s src
"""

import os
import unittest

import pathops
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from test_family import TTF, WOFF2, box, constant

LARGE = '⨁⨂⨀⋀⋁⨆⨄'
SUPERIORS = '⁺⁻⁼⁽⁾ⁿ₊₋₌₍₎'
SANS_WEB = os.path.join(os.path.dirname(TTF), '..', '..', 'cascivo-sans', 'fonts')
WEIGHTS = (100, 400, 700, 900)


def size(g):
    return g.xMax - g.xMin, g.yMax - g.yMin


def counters(font, name):
    """The areas of the white a glyph encloses, overlaps removed."""
    path, glyphs = pathops.Path(), font.getGlyphSet()
    glyphs[name].draw(path.getPen(glyphSet=glyphs))
    path.simplify(fix_winding=True)
    ink = max(path.contours, key=lambda c: abs(c.area))
    return [abs(c.area) for c in path.contours if c.clockwise != ink.clockwise]


class Round30Test(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.web = TTFont(WOFF2)
        cls.cmap = cls.web.getBestCmap()
        cls.at = {w: instancer.instantiateVariableFont(TTFont(WOFF2), {'wght': w, 'opsz': 14}) for w in WEIGHTS}

    def box(self, wght, ch):
        self.assertTrue(ord(ch) in self.cmap, f'{ch} is missing')
        return box(self.at[wght], ord(ch))

    def cuts(self, ch):
        v = self.web['MATH'].table.MathVariants
        made = dict(zip(v.VertGlyphCoverage.glyphs, v.VertGlyphConstruction, strict=True))
        self.assertTrue(ord(ch) in self.cmap, f'{ch} is missing')
        return made[self.cmap[ord(ch)]].MathGlyphVariantRecord

    def test_large_operators_have_a_display_cut(self):
        need = self.web['MATH'].table.MathConstants.DisplayOperatorMinHeight
        for ch in LARGE:
            with self.subTest(ch=ch):
                text, display = (r.AdvanceMeasurement for r in self.cuts(ch))
                self.assertLess(text, need)
                self.assertGreaterEqual(display, need)

    def test_large_operators_are_one_family(self):
        """As tall as ⋃ in both cuts, and centred on the axis, at every weight."""
        for ch in LARGE:
            for w in WEIGHTS:
                with self.subTest(ch=ch, wght=w):
                    axis = constant(self.web, 'AxisHeight', w, 14)
                    for ours, cup in zip(self.cuts(ch), self.cuts('⋃'), strict=True):
                        g, c = (self.at[w]['glyf'][r.VariantGlyph] for r in (ours, cup))
                        g.recalcBounds(self.at[w]['glyf'])
                        c.recalcBounds(self.at[w]['glyf'])
                        self.assertAlmostEqual(size(g)[1], size(c)[1], delta=12)
                        self.assertAlmostEqual((g.yMin + g.yMax) / 2, axis, delta=4)

    def test_black_keeps_the_circles_open(self):
        for ch in '⨁⨂':
            for r in self.cuts(ch):
                with self.subTest(glyph=r.VariantGlyph):
                    white = counters(self.at[900], r.VariantGlyph)
                    self.assertEqual(len(white), 4)
                    self.assertGreater(min(white), (r.AdvanceMeasurement * 0.18) ** 2)

    def test_mirrored_pairs_match(self):
        for pair in ('⋀⋁', '→←', '⇒⇐', '⟶⟵', '⟹⟸', '⇀⇁', '⇌⇋', '↩↪', '⊆⊇', '⊈⊉', '⊊⊋', '⊑⊒'):
            for w in WEIGHTS:
                a, b = (self.box(w, ch) for ch in pair)
                with self.subTest(pair=pair, wght=w):
                    for p, q in zip(size(a), size(b), strict=True):
                        self.assertAlmostEqual(p, q, delta=2)

    def test_arrows_are_longer_than_a_plus(self):
        """Sans's → is as wide as a figure: between two letters of a formula it read as a sign like +. The long ones stay longer."""
        for w in WEIGHTS:
            wide = {ch: size(self.box(w, ch))[0] for ch in '→←↔↦⇒⇐⇔⇌⇋⇀⇁↩↪⟶⟵⟷⟹⟸⟺'}
            for ch in '→←↔↦⇒⇐⇔⇌⇋⇀⇁↩↪':
                with self.subTest(ch=ch, wght=w):
                    self.assertTrue(760 <= wide[ch] <= 960, wide[ch])
            for short, long in ('→⟶', '←⟵', '↔⟷', '⇒⟹', '⇐⟸', '⇔⟺'):
                with self.subTest(pair=short + long, wght=w):
                    self.assertGreater(wide[long], wide[short] * 1.35)

    def test_an_arrows_head_is_sans(self):
        theirs = instancer.instantiateVariableFont(TTFont(os.path.join(SANS_WEB, 'CascivoSans[opsz,wght].ttf')), {'wght': 400, 'opsz': 14})
        for ch in '→←':
            self.assertAlmostEqual(size(self.box(400, ch))[1], size(box(theirs, ord(ch)))[1], delta=2)

    def test_inclusions_setminus_and_infinity(self):
        for w in WEIGHTS:
            axis = constant(self.web, 'AxisHeight', w, 14)
            for ch, low, high in (('⊆', 490, 760), ('⊇', 490, 760), ('⊑', 490, 760), ('⊒', 490, 760), ('⊈', 620, 860), ('∖', 740, 960), ('∞', 340, 560)):
                g = self.box(w, ch)
                with self.subTest(ch=ch, wght=w):
                    self.assertTrue(low <= size(g)[1] <= high, size(g)[1])
                    self.assertAlmostEqual((g.yMin + g.yMax) / 2, axis, delta=12)

    def test_raised_signs_come_from_sans(self):
        """Left out of the web file for their bytes: the next font in the stack has them, in the whole file and in the slices."""
        self.assertEqual([ch for ch in SUPERIORS if ord(ch) in self.cmap], [])
        self.assertEqual([ch for ch in SUPERIORS if ord(ch) not in TTFont(TTF).getBestCmap()], [])
        for names in (('CascivoSans[opsz,wght].woff2',), ('CascivoSans-Latin[opsz,wght].woff2', 'CascivoSans-Symbols[opsz,wght].woff2')):
            have = {c for name in names for c in TTFont(os.path.join(SANS_WEB, name)).getBestCmap()}
            with self.subTest(files=names):
                self.assertEqual([ch for ch in SUPERIORS if ord(ch) not in have], [])


if __name__ == '__main__':
    unittest.main()
