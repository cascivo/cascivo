"""Round 18 gates, Serif: the italic S s have a clean inner edge at their beaks, a's arm ends inside its ball."""
import unittest

import numpy as np

from test_r12 import ink, runs
from test_r13 import cases

ALL, SIZES = (100, 250, 400, 550, 700, 800, 900), (8, 14, 48)


def dent(x):
    """How deep the edge x (one value a row) falls behind its own hull: 0 where it only bends one way."""
    hull = []
    for q in enumerate(x):
        while len(hull) > 1 and (hull[-1][0] - hull[-2][0]) * (q[1] - hull[-2][1]) >= (hull[-1][1] - hull[-2][1]) * (q[0] - hull[-2][0]):
            hull.pop()
        hull.append(q)
    return (np.interp(np.arange(len(x)), *zip(*hull)) - x).max()


def beak_edge(a):
    """The inner edge of the top beak, row by row from its tip up into the arch."""
    head = a[: int(len(a) * 0.3)]
    col = np.flatnonzero(head.any(0))[-1] - 6  # inside the beak, whose outer side is upright
    start, length = runs(a[: len(a) // 2, col])[0]
    tip = start + length
    edge = []
    for y in range(tip - 3, int(tip * 0.45), -1):
        x = next((s for s, n in runs(a[y]) if s <= col < s + n), None)
        if x is None:
            break
        edge.append(x)
    return np.array(edge)


def ball(a):
    """(diameter, ink width at the ball's middle) of a's ball, the diameter read off the arc at its foot."""
    top = a[: int(len(a) * 0.62), : int(a.shape[1] * 0.3)]
    foot = max(sum(runs(c)[0]) for c in top.T if c.any() and sum(runs(c)[0]) < len(top))  # not the columns that run into the bowl
    h = 12
    r = (runs(a[foot - h])[0][1] ** 2 / 4 + h * h) / (2 * h)
    return 2 * r, runs(a[foot - round(r)])[0][1]


def room(a):
    """The white between the lowest point of a's ball and the bowl under it (a ball that touches it: test_r11's test_letters_whole)."""
    first = [runs(c)[:2] for c in a[: int(len(a) * 0.8), : int(a.shape[1] * 0.3)].T]
    ball, bowl = max((r for r in first if len(r) > 1 and sum(r[0]) < len(a) * 0.55), key=lambda r: sum(r[0]))
    return bowl[0] - sum(ball)


class Round18(unittest.TestCase):
    def test_italic_s_beaks_bend_one_way(self):
        # the inner edge ran out beside the stroke's end and came back to the tip: up to 15 units deep
        for face, path, wght, opsz in cases(ALL, SIZES):
            if face == 'roman':
                continue
            for ch in 'SsЅѕ':
                a = ink(path, ch, wght, opsz)
                for end, b in (('top', a), ('foot', a[::-1, ::-1])):
                    with self.subTest(ch=ch, wght=wght, opsz=opsz, end=end):
                        edge = beak_edge(b)
                        self.assertGreater(len(edge), 40)
                        self.assertLessEqual(dent(edge), 3)

    def test_a_ends_inside_its_ball(self):
        # the arm's square end was wider than the ball from 500 up: 1.3 of it at 900
        for face, path, wght, opsz in cases(ALL, SIZES):
            if face == 'italic':
                continue
            for ch in 'aа':
                across, wide = ball(ink(path, ch, wght, opsz))
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(wide / across, 1.12)

    def test_a_keeps_white_under_its_ball(self):
        # Black's bowl rises to the ball: 900 at 48 has the least room
        for face, path, wght, opsz in cases((700, 800, 900), SIZES):
            if face == 'italic':
                continue
            a = ink(path, 'a', wght, opsz)
            with self.subTest(wght=wght, opsz=opsz):
                self.assertGreaterEqual(room(a), 10)


if __name__ == '__main__':
    unittest.main()
