"""Round 11 gates, Serif: whole letters, operator weight, one clipping extent."""
import os
import string
import sys
import unittest
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')
TTF = os.path.join(FONTS, 'CascivoSerif[opsz,wght].ttf')
TTF_IT = os.path.join(FONTS, 'CascivoSerif-Italic[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

LETTERS = string.ascii_letters + 'яł'
COUNTERS = {**dict.fromkeys('ADOPQRabdeopqя', 1), 'B': 2, 'g': 2}
WEIGHTS, SIZES = range(100, 1000, 100), (8, 14, 48)


def broken(job):
    """Letters that are not one piece (i j: two) or whose holes over 4 px are not their counters, on a 500 px em."""
    import quality
    from scipy import ndimage

    path, wght, opsz = job
    cmap, out = TTFont(path).getBestCmap(), []
    for ch in LETTERS:
        ink = np.asarray(quality.raster(path, cmap[ord(ch)], wght, opsz, 0.5))
        pieces = ndimage.label(ink, structure=np.ones((3, 3)))[1]
        white, n = ndimage.label(~ink)
        size = np.bincount(white.ravel(), minlength=n + 1)
        holes = [int(size[i]) for i in range(1, n + 1) if i != white[0, 0] and size[i] > 4]
        if pieces != (2 if ch in 'ij' else 1) or len(holes) != COUNTERS.get(ch, 0):
            out.append((os.path.basename(path), ch, wght, opsz, pieces, holes))
    return out


class Round11(unittest.TestCase):
    def test_letters_whole(self):
        # serifs and joins are separate contours over the strokes: X, Y and G shed slivers, m's and k's feet met, я's counter split
        with ProcessPoolExecutor() as ex:
            bad = [b for r in ex.map(broken, [(f, w, o) for f in (TTF, TTF_IT) for w in WEIGHTS for o in SIZES]) for b in r]
        self.assertEqual(bad, [])

    def test_brackets_meet_their_strokes(self):
        # X's right-hand bracket ended 11 units outside its stroke at 700 (Bold's lines were its own, its curves interpolated), then the
        # edge jumped back. Down the right side from slab to join, no two neighbouring rows step further than the bracket's own curve.
        import quality

        for path in (TTF, TTF_IT):
            cmap = TTFont(path).getBestCmap()
            for wght in (500, 600, 700, 800):
                for ch, lo, hi in (('X', 0.2, 0.42), ('Y', 0.2, 0.4), ('k', 0.7, 0.86)):
                    ink = np.asarray(quality.raster(path, cmap[ord(ch)], wght, 14))
                    right = np.array([np.flatnonzero(r).max() for r in ink if r.any()])
                    part = right[int(len(right) * lo):int(len(right) * hi)]
                    with self.subTest(font=os.path.basename(path), ch=ch, wght=wght):
                        self.assertLess(np.abs(np.diff(part)).max(), 5)

    def test_operators_carry_weight(self):
        # + and = were drawn with the hairline: 0.42 of H's stem at 700
        import quality

        cmap = TTFont(TTF).getBestCmap()
        h = np.asarray(quality.raster(TTF, cmap[ord('H')], 700, 14))
        ys = np.flatnonzero(h.any(1))
        row = np.flatnonzero(h[ys[0] + len(ys) // 4])
        stem = int(np.argmax(np.diff(row) > 1)) + 1
        for ch in '+=':
            a = np.asarray(quality.raster(TTF, cmap[ord(ch)], 700, 14))
            col = np.flatnonzero(a[:, np.flatnonzero(a.any(0))[0] + 20])
            bar = int(np.argmax(np.diff(col) > 1)) + 1 if (np.diff(col) > 1).any() else len(col)
            with self.subTest(ch=ch):
                self.assertGreaterEqual(bar / stem, 0.6)

    def test_one_clipping_extent(self):
        a, b = (TTFont(f)['OS/2'] for f in (TTF, TTF_IT))
        self.assertEqual((a.usWinAscent, a.usWinDescent), (b.usWinAscent, b.usWinDescent))


if __name__ == '__main__':
    unittest.main()
