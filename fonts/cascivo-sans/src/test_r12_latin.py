"""Round 12 (Latin leftovers): the double acute's gap, the cent's counter, the weight of the hryvnia, rupee and won, the reach of the bar of
Đ, the joins of Œ œ æ, ﬁ ﬂ ƒ, the counter of the Black Italic R, the dots of the division sign and the width of the italic < and >. Raster
tests in the manner of test_r11_shapes.py (1 px is 1 unit), upright and italic, every family that is built."""

import functools
import os
import unittest

import numpy as np
from PIL import Image, ImageDraw, ImageFont, features
from fontTools.ttLib import TTFont
from scipy import ndimage as ndi

from test_r11_shapes import ALL, SIZES, holes, ink, runs, width

HEAVY = (700, 800, 900)
SLANT = 0.17633  # tan 10 degrees: the italics' slant
X0 = 300  # the pen's origin in cell()


@functools.lru_cache(maxsize=None)
def cell(path, text, wght, opsz=14):
    """The text's pixels with its origin at x = X0 and its baseline at row 1100, and its advance."""
    f = ImageFont.truetype(path, 1000, layout_engine=ImageFont.Layout.RAQM if features.check('raqm') else ImageFont.Layout.BASIC)
    f.set_variation_by_axes([wght, opsz])
    im = Image.new('L', (2400, 1600), 0)
    ImageDraw.Draw(im).text((X0, 1100), text, font=f, fill=255, anchor='ls')
    return np.asarray(im) >= 128, f.getlength(text)


def upright(m, path):
    """The ink with the italic's slant taken out, so that a stem is a column again."""
    if 'Italic' not in path:
        return m
    h = m.shape[0]
    pad = np.pad(m, ((0, 0), (0, round(h * SLANT) + 1)))
    return np.stack([np.roll(r, round(y * SLANT)) for y, r in enumerate(pad)])


def corner_loss(hole, r):
    """The share of a white region that no disc of radius r reaches: its sharp corners."""
    pad = np.pad(hole, r + 1)
    core = ndi.distance_transform_edt(pad) >= r
    return 1 - float(((ndi.distance_transform_edt(~core) < r) & pad).sum()) / pad.sum()


class Latin(unittest.TestCase):
    def each(self, weights, sizes=(14,), only=''):
        built = {k: p for k, p in ALL.items() if os.path.exists(p) and only in k}
        if not built:
            self.skipTest('fonts not built')
        return [(kind, path, wght, opsz) for kind, path in built.items() for wght in weights for opsz in sizes]

    def test_double_acute_keeps_two_strokes(self):
        # At 800-900 the two strokes met, and Ő Ű read as Ō Ū
        for kind, path, wght, opsz in self.each((400,) + HEAVY, SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, '\u02dd', wght, opsz)
                rows = [runs(r) for r in m]
                self.assertTrue(all(len(r) == 2 for r in rows), 'the strokes touch')
                self.assertGreaterEqual(min(r[1][0] - r[0][1] for r in rows), 28)

    def test_cent_counter_is_open(self):
        # The bar ran through the c and filled its counter: a blob in Condensed and Serif at 900
        for kind, path, wght, opsz in self.each((400,) + HEAVY, SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, '\u00a2', wght, opsz)
                mid = runs(m[m.shape[0] // 2])
                self.assertEqual(len(mid), 1, 'something stands in the counter')
                self.assertGreaterEqual(m.shape[1] - mid[0][1], m.shape[1] * 0.4)
                # still a cent: a bar over the c and one under it, narrower than the c's stroke is long
                for row in (m[25], m[-25]):
                    self.assertEqual(len(runs(row)), 1)
                    self.assertLess(width(runs(row)[0]), m.shape[1] * 0.35)

    def test_currencies_are_as_dark_as_the_euro(self):
        for kind, path, wght, opsz in self.each((700, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                euro = ink(path, '\u20ac', wght, opsz)
                bar = max(map(width, runs(euro[:, round(euro.shape[1] * 0.04)])))
                for ch in '\u20b4\u20b9\u20a9':
                    m = ink(path, ch, wght, opsz)
                    self.assertGreaterEqual(m.sum() / euro.sum(), 0.92, f'{ch}: ink')
                    x = m.shape[1] - round(m.shape[1] * 0.04) if ch == '\u20b9' else round(m.shape[1] * 0.04)
                    self.assertGreaterEqual(max(map(width, runs(m[:, x]))), bar * 0.95, f'{ch}: bar')

    def test_currencies_stay_open(self):
        for kind, path, wght, opsz in self.each((700, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, '\u20b4', wght, opsz)  # white between the two bars
                bars = runs(m[:, m.shape[1] // 2])
                self.assertEqual(len(bars), 4, bars)
                self.assertGreaterEqual(bars[2][0] - bars[1][1], 45)
                m = ink(path, '\u20b9', wght, opsz)  # and under the rupee's top bar
                self.assertGreaterEqual(m.shape[0], 600)
                top = runs(m[:, round(m.shape[1] * 0.12)])
                self.assertGreaterEqual(top[1][0] - top[0][1], 36, top)

    def test_barred_d_stays_in_its_cell(self):
        # The bar began 79 units left of the origin at Regular (153 at Black) and ran into the letter before: ÞÐ touched
        for kind, path, wght, opsz in self.each((100, 400, 700, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                for ch in '\u00d0\u0110':
                    m, _ = cell(path, ch, wght, opsz)
                    up = upright(m[:1100], path)
                    col = np.nonzero(m.any(axis=0))[0][0] - X0
                    left = min(np.nonzero(r)[0][0] for r in m[700:800]) - X0
                    self.assertGreaterEqual(left, 10, f'{ch}: the bar')
                    if 'Italic' not in path:
                        self.assertGreaterEqual(col, 10, ch)
                    bar = np.nonzero(up[715:757].any(axis=0))[0][0]
                    stem = np.nonzero(up[1100 - 200])[0][0]
                    self.assertGreaterEqual(stem - bar, 22, f'{ch}: no bar left of the stem')

    def test_oe_has_a_straight_stem(self):
        # The O's right side stood 13 units out of the E's stem between the arms at Regular, 28 at Black
        for kind, path, wght, opsz in self.each((100, 400, 700, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = upright(ink(path, '\u0152', wght, opsz), path)
                h = m.shape[0]
                right = []
                for share in (0.34, 0.355, 0.37, 0.62, 0.64, 0.66):  # clear of the arms (round 31's are heavier: 0.38 and 0.6 met Caption Black's) and Serif's spurs
                    right.append(runs(m[round(h * share)])[-1][1])
                self.assertLessEqual(max(right) - min(right), 3, right)

    def test_oe_keeps_the_o_open(self):
        # The e's left side bit into the o: its counter was 0.84 of the o's own at Black, 0.73 in Condensed (Mono squeezes the pair into a cell)
        for kind, path, wght, opsz in self.each((700, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                if 'Mono' not in path:
                    own, joined = holes(ink(path, 'o', wght, opsz))[0][0], holes(ink(path, '\u0153', wght, opsz))[0][0]
                    self.assertGreaterEqual(joined / own, 0.92)

    def test_italic_ae_has_no_square_corners(self):
        # The stem's head and foot stood out of the join between a and e: the notch there was 19-46 units deep at 700-900
        for kind, path, wght, opsz in self.each((700, 900), SIZES, 'Italic'):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = upright(ink(path, '\u00e6', wght, opsz), path)
                mid = slice(round(m.shape[1] * 0.33), round(m.shape[1] * 0.62))
                top = m[:, mid].argmax(axis=0)
                foot = m[::-1, mid].argmax(axis=0)
                for edge, name in ((top, 'head'), (foot, 'foot')):
                    self.assertGreaterEqual(edge.max(), 65, f'no notch between a and e: the {name}')

    def test_ligature_codepoints_are_the_two_letters(self):
        for kind, path, wght, opsz in self.each((100, 400, 700, 900)):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                for lig, pair in (('\ufb01', 'fi'), ('\ufb02', 'fl')):
                    self.assertIn(ord(lig), TTFont(path).getBestCmap())
                    m, adv = cell(path, lig, wght, opsz)
                    if 'Mono' in path:  # one cell, as every character
                        self.assertEqual(round(adv), 600)
                        x = np.nonzero(m.any(axis=0))[0] - X0
                        self.assertGreaterEqual(x[0], 0)
                        self.assertLess(x[-1], 600)
                        self.assertEqual(len(runs(m[1000])), 2, 'two stems')
                        continue
                    two, adv2 = cell(path, pair, wght, opsz)
                    self.assertEqual(adv, adv2)
                    self.assertTrue((m == two).all())

    def test_florin(self):
        for kind, path, wght, opsz in self.each((100, 400, 900)):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                self.assertIn(0x192, TTFont(path).getBestCmap())
                m, adv = cell(path, '\u0192', wght, opsz)
                f, fadv = cell(path, 'f', wght, opsz)
                y = np.nonzero(m.any(axis=1))[0]
                self.assertLess(y[0], 1100 - 650)  # as tall as an f
                self.assertGreater(y[-1], 1100 + 100)  # and hooked under the line
                self.assertEqual(ndi.label(m)[1], 1)
                self.assertEqual(adv, fadv)

    def test_black_italic_r_counter_has_no_beak(self):
        # The bowl's inner edge turned in a fifth of a stem and the slanted pen cut it to a point: 0.0043 of the counter
        for kind, path, wght, opsz in self.each((800, 900), SIZES, 'Italic'):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                white = ~np.pad(ink(path, 'R', wght, opsz), 1)
                labels, n = ndi.label(white)
                counter = max((labels == i for i in range(1, n + 1) if i != labels[0, 0]), key=np.sum)
                self.assertLessEqual(corner_loss(counter, 14), 0.0036)

    def test_division_dots_outweigh_the_bar(self):
        for kind, path, wght, opsz in self.each((400,) + HEAVY, SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, '\u00f7', wght, opsz)
                up, bar, low = map(width, runs(m[:, m.shape[1] // 2]))
                self.assertGreaterEqual(min(up, low) / bar, 1.1)

    def test_italic_angles_fit_their_advance(self):
        # Slanted, Black's < reached 46 units past its advance, > 36 before it
        for kind, path, wght, opsz in self.each((100, 400, 700, 900), SIZES, 'Italic'):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                for ch in '<>\u2264\u2265':
                    m, adv = cell(path, ch, wght, opsz)
                    x = np.nonzero(m.any(axis=0))[0] - X0
                    self.assertGreaterEqual(x[0], -4, ch)
                    self.assertLessEqual(x[-1] + 1, adv + 4, ch)


if __name__ == '__main__':
    unittest.main()
