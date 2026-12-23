"""Round 12 gates, Mono: Y's join, the rings of (C) and (R), Black's &."""
import os
import sys
import unittest

import numpy as np
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')
TTF = os.path.join(FONTS, 'CascivoMono[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

WEIGHTS, SIZES = range(100, 1000, 100), (8, 14, 24, 48)


def ink(ch, wght, opsz):
    """The letter's ink, cropped to its box, a pixel a unit."""
    import quality

    a = np.asarray(quality.raster(TTF, TTFont(TTF).getBestCmap()[ord(ch)], wght, opsz))
    ys, xs = np.flatnonzero(a.any(1)), np.flatnonzero(a.any(0))
    return a[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]


def first_run(line):
    """Length of the first run of ink on a line of pixels."""
    on = np.flatnonzero(line)
    return int(np.argmax(np.diff(on) > 1)) + 1 if (np.diff(on) > 1).any() else len(on)


class Round12(unittest.TestCase):
    def test_y_join_clean(self):
        # two spikes stood out at the join of arms and stem, 40 units each side at 900 / 48: going up, Y's silhouette only widens
        for wght in WEIGHTS:
            for opsz in SIZES:
                rows = ink('Y', wght, opsz)[::-1]
                right = np.array([np.flatnonzero(r).max() for r in rows])
                left = np.array([np.flatnonzero(r).min() for r in rows])
                with self.subTest(wght=wght, opsz=opsz):
                    self.assertLessEqual((np.maximum.accumulate(right) - right).max(), 1)
                    self.assertLessEqual((left - np.minimum.accumulate(left)).max(), 1)

    def test_rings_are_one_family(self):
        # (C)'s ring was squeezed into the cell (1.49 high over wide, sides 0.67 of its top), (R)'s was a round one half as heavy again
        for wght in WEIGHTS:
            shape, sides = {}, {}
            for ch in '©®':
                a = ink(ch, wght, 14)
                h, w = a.shape
                side, top = first_run(a[h // 2]), first_run(a[:, w // 2])
                shape[ch], sides[ch] = h / w, side
                with self.subTest(ch=ch, wght=wght):
                    self.assertLess(abs(side / top - 1), 0.1)
            with self.subTest(wght=wght):
                self.assertLess(abs(shape['©'] / shape['®'] - 1), 0.05)
                self.assertLessEqual(sides['®'], sides['©'])
                self.assertGreater(sides['®'] / sides['©'], 0.75)

    def test_black_ampersand_weight(self):
        # its loop's sides stood 0.49 of H's stem, a third under every letter's
        for opsz in SIZES:
            stem = first_run(ink('H', 900, opsz)[100])
            a = ink('&', 900, opsz)
            h = len(a)
            with self.subTest(opsz=opsz):
                self.assertGreater(first_run(a[int(h * 0.26)]) / stem, 0.58)
                self.assertGreater(first_run(a[int(h * 0.72)]) / stem, 0.85)


if __name__ == '__main__':
    unittest.main()
