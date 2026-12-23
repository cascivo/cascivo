"""Round 13 gates, Condensed: Thin and Black close the open pairs Sans closes, RT keeps clear, the 6 and 9 have no ledge in the bowl."""
import os
import sys
import unittest

import numpy as np
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
TTF = os.path.join(HERE, '..', 'fonts', 'CascivoCondensed[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))


class Round13(unittest.TestCase):
    def setUp(self):
        try:
            import uharfbuzz
        except ImportError:
            self.skipTest('pip install uharfbuzz')
        self.hb = uharfbuzz

    def test_open_pairs_close_at_every_weight(self):
        # they were fitted to Inter's white at Inter's width, so the narrow letters were pushed apart: LY +96 at Thin, F. +106 at Black
        from test_font import pair_kerning

        for wght in (100, 200, 400, 700, 800, 900):
            for pair in ('LY', 'LT', 'LV', 'AY', 'AV', 'AT', 'TA', 'Ty', 'To', 'T-', 'Vo', 'We', 'Yo', 'F.', 'P,', 'y.', 'r.', '7.'):
                with self.subTest(wght=wght, pair=pair):
                    self.assertLess(pair_kerning(self.hb, TTF, pair, wght), 0)

    def test_rt_is_not_kerned_shut(self):
        from test_font import pair_kerning, shaped_gaps

        for wght in (700, 800, 900):
            with self.subTest(wght=wght):
                self.assertGreaterEqual(pair_kerning(self.hb, TTF, 'RT', wght), 0)
                self.assertGreaterEqual(shaped_gaps(self.hb, TTF, 'RT', wght)[0][0], 36)  # 27-28 before

    def test_six_and_nine_bowls_have_no_ledge(self):
        # the hook's stem was wider than the bowl's side it runs into: the inner edge jumped 11 units at 700, 18 at 900
        import quality

        cmap = TTFont(TTF).getBestCmap()
        for ch in '69':
            for wght in (600, 700, 800, 900):
                for opsz in (8, 14, 48):
                    a = np.asarray(quality.raster(TTF, cmap[ord(ch)], wght, opsz)) > 0
                    ys, xs = np.flatnonzero(a.any(1)), np.flatnonzero(a.any(0))
                    a = a[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
                    if ch == '6':
                        a = a[::-1]  # rows from the bowl's foot up, for the 9 from its top down
                    else:
                        a = a[:, ::-1]
                    first = [int(np.argmax(row)) for row in a[170:290]]
                    side = [x + int(np.argmin(row[x:])) for x, row in zip(first, a[170:290])]  # the hook side's inner edge
                    with self.subTest(ch=ch, wght=wght, opsz=opsz):
                        self.assertLessEqual(max(abs(p - q) for p, q in zip(side, side[1:])), 3)


if __name__ == '__main__':
    unittest.main()
