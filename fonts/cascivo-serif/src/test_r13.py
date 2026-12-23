"""Round 13 gates, Serif: g's plain ear and link, capital serifs on uniXXXX capitals, Д д without a stray head serif, r's ball, з open."""
import unittest

import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

from test_r12 import FACES, ink, runs

WEIGHTS, SIZES = (100, 400, 700, 900), (14, 48)


class Flat(BasePen):
    """Every contour as a polygon."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.contours = []

    def _moveTo(self, pt):
        self.contours.append([pt])

    def _lineTo(self, pt):
        self.contours[-1].append(pt)

    def _qCurveToOne(self, b, c):
        a = self._getCurrentPoint()
        for t in np.linspace(0, 1, 9)[1:]:
            self.contours[-1].append(tuple((1 - t) ** 2 * np.array(a) + 2 * t * (1 - t) * np.array(b) + t * t * np.array(c)))


def contours(path, ch, wght, opsz):
    font = TTFont(path)
    gs = font.getGlyphSet(location={'wght': wght, 'opsz': opsz})
    pen = Flat(gs)
    gs[font.getBestCmap()[ord(ch)]].draw(pen)
    return [np.array(c) for c in pen.contours]


def inside(pt, poly):
    x, y = pt
    a, b = poly, np.roll(poly, -1, 0)
    hit = (a[:, 1] > y) != (b[:, 1] > y)
    xs = a[hit, 0] + (y - a[hit, 1]) / (b[hit, 1] - a[hit, 1]) * (b[hit, 0] - a[hit, 0])
    return (xs > x).sum() % 2 == 1


def cases(weights=WEIGHTS, sizes=SIZES):
    for face, path in FACES:
        for wght in weights:
            for opsz in sizes:
                yield face, path, wght, opsz


def ends(row):
    xs = np.flatnonzero(row)
    return xs[0], xs[-1]


class Round13(unittest.TestCase):
    def test_g_ear_has_no_serif(self):
        # an arm serif hung from the ear like a flag
        for face, path, wght, opsz in cases():
            g, o = ink(path, 'g', wght, opsz), ink(path, 'o', wght, opsz)
            hair = runs(o[:, o.shape[1] // 2])[0][1]
            tip = g[:len(g) // 2, -8]
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertLessEqual(np.ptp(np.flatnonzero(tip)) + 1, 1.7 * hair)

    def test_g_link_ends_inside_the_loop(self):
        # the link's flat end stood above the lower loop as a prong
        for face, path, wght, opsz in cases():
            cs = contours(path, 'g', wght, opsz)
            loop = min((c for c in cs), key=lambda c: (c[:, 1].min(), -np.ptp(c[:, 0])))  # the loop's outer side
            link = [c for c in cs if c[:, 1].max() > loop[:, 1].max() + 20 and c[:, 1].min() < loop[:, 1].max() and np.ptp(c[:, 1]) > 60
                    and c[:, 1].max() < 300]
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertEqual(len(link), 1)
                for axis in (0, 1):  # its leftmost and lowest points, the end's corners (5 units of slack for a tangent join)
                    q = link[0][link[0][:, axis].argmin()]
                    self.assertTrue(inside(q - (0, 5), loop), q)

    def test_uni_capitals_take_capital_serifs(self):
        # П Ш Ц ... took a lowercase's: a wedge head serif on one side and short feet
        for face, path, wght, opsz in cases():
            h = ink(path, 'H', wght, opsz)
            cap = len(h)
            head = ends(h[cap // 4])[0] - ends(h[3])[0]  # a head serif's overhang
            foot = runs(h[-4])[0][1]
            for ch in 'ПИЦШЩЫЧЮГБ':
                a = ink(path, ch, wght, opsz)
                stems = ends(a[cap // 4])
                for side, part in (('left', a[:, :int(a.shape[1] * 0.4)]), ('right', a[:, int(a.shape[1] * 0.6):])):
                    if side == 'right' and ch not in 'ПИЦШЩЫЧ':
                        continue
                    part = part[np.flatnonzero(part.any(1))[0]:]  # from this side's own top: Ю's O overshoots the cap line
                    top = ends(part[8])  # under the bar, which stands 5 units over the serifs in the heavy italic
                    over = stems[0] - top[0] if side == 'left' else top[1] + int(a.shape[1] * 0.6) - stems[1]
                    with self.subTest(face=face, ch=ch, side=side, wght=wght, opsz=opsz):
                        self.assertGreater(over, 0.75 * head)
            with self.subTest(face=face, ch='П feet', wght=wght, opsz=opsz):
                self.assertGreater(runs(ink(path, 'П', wght, opsz)[-4])[0][1], 0.93 * foot)

    def test_de_leg_runs_into_the_bar(self):
        # a head serif where Д's diagonal meets the bar: a notch outside, a hook under the bar
        for face, path, wght, opsz in cases():
            for ch in 'Дд':
                a = ink(path, ch, wght, opsz)
                n = len(a)
                first = next(y for y in range(n // 2) if len(runs(a[y])) > 1)  # the counter opens under the bar
                left = np.array([ends(r)[0] for r in a[first + 2:int(n * 0.55)]])
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(np.diff(left).max(), 2)

    def test_r_has_a_ball(self):
        for face, path, wght, opsz in cases():
            cs = contours(path, 'r', wght, opsz)
            right = max(c[:, 0].max() for c in cs)
            balls = [c for c in cs if abs(np.ptp(c[:, 0]) / np.ptp(c[:, 1]) - 1) < 0.12 and c[:, 0].max() > right - 25
                     and c[:, 1].min() > 200]
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertEqual(len(balls), 1)

    def test_heavy_ze_open(self):
        # з's counters were nearly closed: 0.62-0.68 of 3's white
        for face, path, wght, opsz in cases((700, 900)):
            white = {}
            for ch in 'з3':
                a = ink(path, ch, wght, opsz)
                n = len(a)
                for share in (0.14, 0.18):
                    r = runs(a[n - 1 - int(n * share)])
                    white[ch, share] = r[-1][0] - r[-2][0] - r[-2][1] if len(r) > 1 else 0
            for share in (0.14, 0.18):
                with self.subTest(face=face, wght=wght, opsz=opsz, share=share):
                    # italic: the 3's ball sits further out from its lower bowl (з had 0.19 of its white at 900, the upright 0.6)
                    self.assertGreater(white['з', share], (0.8 if face == 'roman' else 0.65) * white['3', share])


if __name__ == '__main__':
    unittest.main()
