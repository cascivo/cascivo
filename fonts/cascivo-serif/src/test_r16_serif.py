"""Round 16 gates, Serif: Ŋ is as open as N and its hook stem has no foot, & stands on a clear foot and its bowl's end stays buried."""
import unittest

import numpy as np

from test_r12 import ink, runs
from test_r13 import cases, contours, inside

# The steps between the named weights too: a fix that is clean at the masters can leave a spike between them
ALL, SIZES = range(100, 901, 50), (8, 14, 48)


def eng_and_n(path, wght, opsz):
    """Both letters from the cap line down, a row a unit, and N's height."""
    n = ink(path, 'N', wght, opsz)
    return ink(path, 'Ŋ', wght, opsz), n, len(n)


def leg_of(cs):
    """&'s leg: its only four-cornered contour, as the two ends of its left edge (top, foot)."""
    leg = next(c for c in cs if len(c) == 4)
    leg = leg[np.argsort(leg[:, 1])]
    return min(leg[2:], key=lambda q: q[0]), min(leg[:2], key=lambda q: q[0])


class Round16(unittest.TestCase):
    def test_eng_is_as_open_as_n(self):
        # at 900 its stems were 190 against N's 121 and its white 7 and 17 against 83 and 94
        for face, path, wght, opsz in cases(ALL, SIZES):
            eng, n, cap = eng_and_n(path, wght, opsz)
            for at in (0.4, 0.5, 0.6):
                a, b = runs(eng[int(cap * at)]), runs(n[int(cap * at)])
                with self.subTest(face=face, wght=wght, opsz=opsz, at=at):
                    self.assertEqual(len(a), 3)
                    white = lambda r: [r[i + 1][0] - r[i][0] - r[i][1] for i in (0, 1)]  # noqa: E731
                    self.assertGreaterEqual(min(p - q for p, q in zip(white(a), white(b))), 0)  # Ŋ is a little wider, as it was
                    self.assertLessEqual(max(abs(p[1] - q[1]) for p, q in zip(a, b)), 4)

    def test_eng_hook_stem_has_no_foot(self):
        # a slab crossed the stem where it runs on into the hook
        for face, path, wght, opsz in cases(ALL, SIZES):
            eng, _, cap = eng_and_n(path, wght, opsz)
            stem = runs(eng[int(cap * 0.6)])[-1]
            foot = runs(eng[cap - 4])[-1]
            below = runs(eng[cap + 6])[-1]
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertLessEqual(sum(foot), sum(stem) + 4)
                self.assertLessEqual(sum(below), sum(stem) + 4)

    def test_ampersand_stands_on_a_clear_foot(self):
        # the leg's left edge showed for 16-20 units above the line at Black: a nick, not a foot
        for face, path, wght, opsz in cases(ALL, SIZES):
            cs = contours(path, '&', wght, opsz)
            tl, fl = leg_of(cs)
            bowl = cs[-1]
            shown = next(y for y in range(1, 200) if inside(fl + (tl - fl) * ((y - fl[1]) / (tl[1] - fl[1])), bowl)) - 1
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertGreaterEqual(shown, 30)

    def test_ampersand_bowl_ends_under_the_leg(self):
        # its square end made a ledge under the loop at 100-650
        for face, path, wght, opsz in cases(ALL, SIZES):
            cs = contours(path, '&', wght, opsz)
            loop, bowl = cs[0], cs[-1]
            leg = next(c for c in cs if len(c) == 4)
            with self.subTest(face=face, wght=wght, opsz=opsz):
                for corner in (bowl[0], bowl[-1]):
                    self.assertTrue(inside(corner, leg) or inside(corner, loop))


if __name__ == '__main__':
    unittest.main()
