"""Round 18 gate, Condensed: no tooth in the ampersand's upper loop."""
import math
import os
import sys
import unittest

import numpy as np
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
TTF = os.path.join(HERE, '..', 'fonts', 'CascivoCondensed[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))


class Round18(unittest.TestCase):
    def test_ampersand_loop_is_a_clean_oval(self):
        # a corner of the leg's end stood in the counter, 5.5 units at 100, 3.8 at 400, 1.5-2.4 at 700-900
        import quality
        from scipy import ndimage

        gid = TTFont(TTF).getBestCmap()[ord('&')]
        for wght in (100, 250, 400, 550, 700, 800, 900):
            for opsz in (8, 14, 48):
                white, n = ndimage.label(~np.pad(np.asarray(quality.raster(TTF, gid, wght, opsz)).astype(bool), 2))
                holes = [white == i for i in range(1, n + 1) if i != white[0, 0]]
                eye = min(holes, key=lambda h: np.flatnonzero(h.any(1))[0])  # the upper counter
                ys, xs = np.nonzero(eye)
                # its outline is convex: along any direction the pixels fill it without a bite
                bite = max(self.bite(xs, ys), self.bite(ys, xs))
                with self.subTest(wght=wght, opsz=opsz):
                    self.assertGreater(len(ys), 400)
                    self.assertLessEqual(bite, 1.2)

    @staticmethod
    def bite(u, v):
        """The deepest the shape's edge falls inside its convex hull, over the lines of constant v."""
        lines = np.unique(v)
        worst = 0.0
        for edge in ([(int(w), int(u[v == w].max())) for w in lines], [(int(w), -int(u[v == w].min())) for w in lines]):
            hull = []
            for q in edge:
                while len(hull) > 1 and (hull[-1][0] - hull[-2][0]) * (q[1] - hull[-2][1]) >= (hull[-1][1] - hull[-2][1]) * (q[0] - hull[-2][0]):
                    hull.pop()
                hull.append(q)
            for (x0, y0), (x1, y1) in zip(hull, hull[1:]):
                run = math.hypot(x1 - x0, y1 - y0)
                worst = max([worst] + [((y0 - y) * (x1 - x0) + (y1 - y0) * (x - x0)) / run for x, y in edge if x0 < x < x1])
        return worst


if __name__ == '__main__':
    unittest.main()
