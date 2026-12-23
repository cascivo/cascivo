"""Round 11 gates, Mono: whole letters, level quotes."""
import os
import string
import sys
import unittest
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')
TTF = os.path.join(FONTS, 'CascivoMono[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

LETTERS = string.ascii_letters + 'яł'
COUNTERS = {**dict.fromkeys('ADOPQRabdeopqя', 1), 'B': 2, 'g': 1}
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
        # the bar of ł stood beside its stem at 100-200
        with ProcessPoolExecutor() as ex:
            bad = [b for r in ex.map(broken, [(TTF, w, o) for w in WEIGHTS for o in SIZES]) for b in r]
        self.assertEqual(bad, [])

    def test_quotes_level(self):
        # the opening quotes hung at the x-height: 489 units at Thin against 700
        font = TTFont(TTF)
        for wght in WEIGHTS:
            for opsz in SIZES:
                gs = font.getGlyphSet(location={'wght': wght, 'opsz': opsz})
                top = {}
                for n in ('quoteleft', 'quoteright', 'quotedblleft', 'quotedblright'):
                    pen = BoundsPen(gs)
                    gs[n].draw(pen)
                    top[n] = pen.bounds[3]
                with self.subTest(wght=wght, opsz=opsz):
                    self.assertLessEqual(max(top.values()) - min(top.values()), 6)

    def test_lslash_crosses_its_stem(self):
        # its bar reaches out both sides of the stem, about evenly
        import quality

        g = TTFont(TTF).getBestCmap()[ord('ł')]
        for wght in WEIGHTS:
            ink = np.asarray(quality.raster(TTF, g, wght, 14))
            ys = np.flatnonzero(ink.any(1))
            top, h = ys[0], len(ys)
            stem = np.flatnonzero(ink[top + h // 4])
            band = np.flatnonzero(ink[top + int(h * 0.35):top + int(h * 0.8)].any(0))
            with self.subTest(wght=wght):
                left, right = stem.min() - band.min(), band.max() - stem.max()
                self.assertGreater(min(left, right), 20)
                self.assertLess(abs(left - right), 12)


if __name__ == '__main__':
    unittest.main()
