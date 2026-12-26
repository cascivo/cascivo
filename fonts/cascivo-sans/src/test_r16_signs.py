"""Round 16: ₱ ₦ √ ₪ ∑, in every family that is built, upright and italic. Sans has them only while glyphs.R16_SANS is on."""

import unittest

import numpy as np
from scipy import ndimage as ndi

import glyphs
import symbols
from fontTools.ttLib import TTFont
from test_r11_shapes import SIZES, ink, runs
from test_r13_marks import face, freetype, hb
from test_r14_characters import WEIGHTS, built

NAMES = {'₱': 'uni20B1', '₦': 'uni20A6', '√': 'uni221A', '₪': 'uni20AA', '∑': 'uni2211'}
# whites closed in by the strokes that must stay open: ₱'s bowl over, between and under the bars, ₦'s each side of the diagonal between the
# bars (the tips of its two triangles may close)
HOLES = {'₱': 3, '₦': 2, '₪': 0, '√': 0}
HOLE = 900  # units², 30 on a side
PARTS = {'₱': 1, '₦': 1, '₪': 2, '√': 1}


def signs(kind):
    sans = kind.startswith('Sans')
    return [c for c, n in NAMES.items() if not sans or (glyphs.R16_SANS and n in symbols.SANS_SIGNS)]


def box(path, char, wght, opsz):
    """(advance, left ink edge, right ink edge)."""
    font, ft, _ = face(path, wght, opsz)
    gid = font.get_nominal_glyph(ord(char))
    ft.load_glyph(gid, freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_RENDER)
    g = ft.glyph
    return font.get_glyph_h_advance(gid), g.bitmap_left, g.bitmap_left + g.bitmap.width


def holes(m):
    """The areas of the enclosed whites, the largest first."""
    lab, n = ndi.label(~np.pad(m, 1))
    return sorted(np.bincount(lab.ravel())[1:].tolist(), reverse=True)[1:]


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Signs(unittest.TestCase):
    def each(self, chars, sizes=SIZES):
        for kind, path in built().items():
            for c in (c for c in chars if c in signs(kind)):
                for wght in WEIGHTS:
                    for opsz in sizes:
                        yield {'font': kind, 'sign': c, 'wght': wght, 'opsz': opsz}, kind, path, c, wght, opsz

    def test_mapped(self):
        for kind, path in built().items():
            with self.subTest(font=kind):
                self.assertEqual([c for c in signs(kind) if ord(c) not in TTFont(path).getBestCmap()], [])

    def test_currencies_take_the_figure_advance(self):
        for case, _, path, c, wght, opsz in self.each('₱₦₪'):
            with self.subTest(**case):
                self.assertEqual(box(path, c, wght, opsz)[0], box(path, '₽', wght, opsz)[0])

    def test_ink_stays_near_the_advance(self):
        for case, kind, path, c, wght, opsz in self.each('₱₦₪√'):
            with self.subTest(**case):
                adv, left, right = box(path, c, wght, opsz)
                lean = 60 if 'Italic' in kind else 0  # an italic's head leans out over the next sign, as its figures' do
                self.assertGreaterEqual(left, 8 - lean)
                self.assertLessEqual(right, adv - 8 + lean)

    def test_counters_stay_open_and_bars_apart(self):
        for case, _, path, c, wght, opsz in self.each(HOLES):
            with self.subTest(**case):
                m = ink(path, c, wght, opsz)
                self.assertGreaterEqual(len([a for a in holes(m) if a >= HOLE]), HOLES[c], holes(m))
                self.assertEqual(ndi.label(m)[1], PARTS[c])

    def test_the_shekel_keeps_four_stems_apart(self):
        for case, _, path, c, wght, opsz in self.each('₪'):
            with self.subTest(**case):
                m = ink(path, c, wght, opsz)
                rs = runs(m[m.shape[0] // 2])
                self.assertEqual(len(rs), 4)
                self.assertGreaterEqual(min(b[0] - a[1] for a, b in zip(rs, rs[1:])), 24)

    def test_stems_match_the_ruble(self):
        for case, _, path, c, wght, opsz in self.each('₱₦₪'):
            with self.subTest(**case):
                def stem(ch):
                    m = ink(path, ch, wght, opsz)
                    a, b = runs(m[-20])[0]  # under every bar, on the left stem
                    return b - a
                self.assertGreaterEqual(stem(c), 0.45 * stem('₽'))
                self.assertLessEqual(stem(c), 1.1 * stem('₽') + 6)  # one drawing for every size: a few units over Thin's at 48

    def test_the_root(self):
        for case, kind, path, c, wght, opsz in self.each('√', (14,)):
            with self.subTest(**case):
                m = ink(path, c, wght, opsz)
                t = max(runs(m[:, -30]), key=lambda r: r[1] - r[0])
                plus = ink(path, '+', wght, opsz)
                bar = max(runs(plus[:, 10]), key=lambda r: r[1] - r[0])
                self.assertAlmostEqual((t[1] - t[0]) / (bar[1] - bar[0]), 0.92, delta=0.14)  # the vinculum against the plus
                self.assertEqual(len(runs(m[-3])), 1)
                cap = ink(path, 'H', wght, opsz).shape[0]
                self.assertAlmostEqual(m.shape[0] / cap, 1.04, delta=0.02)

    def test_the_sum_is_sigma(self):
        for case, _, path, c, wght, opsz in self.each('∑', (14,)):
            with self.subTest(**case):
                self.assertTrue(np.array_equal(ink(path, c, wght, opsz), ink(path, 'Σ', wght, opsz)))


if __name__ == '__main__':
    unittest.main()
