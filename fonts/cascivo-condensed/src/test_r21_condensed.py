"""Round 21 gates, Condensed: ẞ open at the foot at every weight, ₦'s four whites, and no nick where the ampersand's leg leaves its loop."""
import os
import sys
import unittest

import numpy as np
from fontTools.ttLib import TTFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
TTF = os.path.join(HERE, '..', 'fonts', 'CascivoCondensed[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

from test_r11_shapes import ink, runs  # noqa: E402

WEIGHTS = (100, 250, 400, 550, 700, 800, 900)
SIZES = (8, 14, 48)


def whites(m):
    """The areas of the enclosed whites, the largest first."""
    lab, _ = ndimage.label(~np.pad(m, 1))
    return sorted(np.bincount(lab.ravel())[1:].tolist(), reverse=True)[1:]


class Round21(unittest.TestCase):
    def each(self, char):
        for wght in WEIGHTS:
            for opsz in SIZES:
                yield {'wght': wght, 'opsz': opsz}, ink(TTF, char, wght, opsz)

    def test_capital_eszett_stays_open(self):
        # Bold's foot ran into the stem and closed it to a B, and Black's diagonal touched the stem as well
        for case, m in self.each('\u1e9e'):
            with self.subTest(**case):
                self.assertEqual(whites(m), [])
                foot = runs(m[-20])
                self.assertEqual(len(foot), 2)
                self.assertGreaterEqual(foot[1][0] - foot[0][1], 25)

    def test_naira_keeps_four_whites(self):
        # the tips over and under the bars were 88 units² at Bold and closed at Black
        for case, m in self.each('\u20a6'):
            with self.subTest(**case):
                self.assertGreaterEqual(min((whites(m) + [0] * 4)[:4]), 600)

    def test_ampersand_leg_leaves_the_loop_without_a_nick(self):
        # the leg's corner stood up to a unit out of the loop's left side at 100-800
        import quality

        gid = TTFont(TTF).getBestCmap()[ord('&')]
        for wght in WEIGHTS:
            for opsz in SIZES:
                with self.subTest(wght=wght, opsz=opsz):
                    m = np.asarray(quality.raster(TTF, gid, wght, opsz, 4.0)).astype(bool)
                    m = m[m.any(1)]
                    left = m.argmax(1)[: round(len(m) * 0.6)]
                    side = int(left[: len(m) // 3].argmin())  # the loop's leftmost point
                    waist = side + int(left[side:].argmax())
                    edge = left[side:waist]
                    self.assertLessEqual(int((np.maximum.accumulate(edge) - edge).max()), 1)  # a quarter of a unit


if __name__ == '__main__':
    unittest.main()
