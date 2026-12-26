"""Round 17 gates, Serif: the comma below stays a comma, head serifs meet the stem without a notch, the figures' balls cover their
stroke ends, the ringed signs and ° are light, the dashes a little heavier."""
import unittest

import numpy as np
from fontTools.ttLib import TTFont

from test_r12 import ink, runs
from test_r13 import cases, contours

WEIGHTS, SIZES = range(100, 901, 100), (8, 14, 48)


def size(c):
    return c.max(0) - c.min(0)


def thick(path, ch, wght, opsz):
    """A ring's width at its left side, on the middle row."""
    a = ink(path, ch, wght, opsz)
    return runs(a[len(a) // 2])[0][1]


def stem(path, wght, opsz):
    a = ink(path, 'H', wght, opsz)
    return runs(a[len(a) // 4])[0][1]


def upright(path, ch, wght, opsz):
    """The glyph's contours, the italic's slant taken out."""
    slope = np.tan(np.radians(-TTFont(path)['post'].italicAngle))
    return [np.c_[c[:, 0] - c[:, 1] * slope, c[:, 1]] for c in contours(path, ch, wght, opsz)]


def balls(cs):
    """(centre, radius, the other contours) of every disc in a glyph."""
    for i, c in enumerate(cs):
        mid, r = (c.max(0) + c.min(0)) / 2, size(c)[0] / 2
        if np.all(np.abs(np.hypot(*(c - mid).T) - r) <= 2):
            yield mid, r, cs[:i] + cs[i + 1:]


class Round17(unittest.TestCase):
    def test_comma_below_is_not_a_dot(self):
        # its head was the full stop's disc: from SemiBold up the tail hid inside it
        for face, path, wght, opsz in cases(range(400, 901, 100), SIZES):
            mark, stop = ink(path, '\u0326', wght, opsz), ink(path, '.', wght, opsz)
            head = max(n for row in mark[:len(mark) // 2] for _, n in runs(row))
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertLessEqual(head, stop.shape[1] * (0.75 if wght == 900 else 0.94))
                self.assertGreaterEqual(len(mark), head * 1.55)

    def test_head_serif_meets_the_stem_without_a_notch(self):
        # the slope ran on to the stem's far edge, so the stem's own square top stood over it: a 20-40 unit step
        for face, path, wght, opsz in cases(WEIGHTS, SIZES):
            for ch in 'l\u0131r':
                a = ink(path, ch, wght, opsz)
                top = np.argmax(a[:, :a.shape[1] // 2], axis=0)
                top = top[np.argmax(top < len(a) // 5) + 3:]  # from the head serif's tip: the foot reaches further left
                top = top[:np.argmin(top) + 1]  # up to where the stem top is reached
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(np.abs(np.diff(top)).max(), 4)

    def test_figure_balls_cover_their_stroke_ends(self):
        # narrower than the end, the ball left the face's inner corner standing out beside it
        for face, path, wght, opsz in cases(range(300, 901, 100), SIZES):
            s = stem(path, wght, opsz)  # a flat end face is about a stem long: longer than a step of a flattened curve
            for ch in '23569':
                found = 0
                for mid, r, rest in balls(upright(path, ch, wght, opsz)):
                    for c in rest:
                        for a, b in zip(c, np.roll(c, -1, 0)):
                            near, far = sorted(np.hypot(*(q - mid)) for q in (a, b))
                            if s * 0.6 < np.hypot(*(b - a)) < s * 1.3 and near <= r + 6:
                                found += 1
                                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                                    self.assertLessEqual(far, r * 1.06 + 3)
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertGreaterEqual(found, 1)

    def test_ringed_signs_and_degree_are_light(self):
        # © ® rings were 0.9 of H's stem around 0.55 letters, ° 0.72
        for face, path, wght, opsz in cases(range(400, 901, 100), SIZES):
            s = stem(path, wght, opsz)
            for ch, most in (('©', 0.68), ('®', 0.68), ('°', 0.62)):
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(thick(path, ch, wght, opsz), s * most)

    def test_dashes_match_and_are_not_light(self):
        # 55 units at Regular, Source Serif's 73
        for face, path, wght, opsz in cases(WEIGHTS, SIZES):
            h = [len(ink(path, ch, wght, opsz)) for ch in '-–—']
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertLessEqual(max(h) - min(h), 1)
                if (wght, opsz) == (400, 14):
                    self.assertTrue(61 <= h[0] <= 70, h)


if __name__ == '__main__':
    unittest.main()
