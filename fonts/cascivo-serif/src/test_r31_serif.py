"""Round 31 gates, Serif: N M U have a thin stroke, the italic 1 a foot, ? a ball, and heavy capitals set narrower."""
import unittest

import numpy as np

from test_family import contours
from test_r12 import FACES, disc, ink, runs
from test_r22_serif import cut

MOST = {'roman': (770, 772), 'italic': (742, 750)}  # mean advance of HAMBURGEN at 700, 900; before 786, 807 and 757, 782


def strokes(path, ch, wght, at):
    """Widths of the strokes crossed at a share of the letter's height, from the top."""
    a = ink(path, ch, wght, 14)
    return [n for _, n in runs(a[int(len(a) * at)])]


class Round31(unittest.TestCase):
    def test_capitals_have_thin_strokes(self):
        # N's stems, M's left one and U's right arm over H's stem: 1.0 at Regular, 0.68 (U 1.0) at Bold before; Source Serif 4 0.58, 0.40
        for face, path in FACES:
            for wght, most in ((400, 0.72), (500, 0.68), (700, 0.55), (900, 0.5)):
                stem = strokes(path, 'H', wght, 0.3)[0]
                n, m, u = strokes(path, 'N', wght, 0.5), strokes(path, 'M', wght, 0.4), strokes(path, 'U', wght, 0.3)
                with self.subTest(face=face, wght=wght):
                    for thin in (n[0], n[-1], m[0], u[-1]):
                        self.assertLess(thin / stem, most)
                        self.assertGreater(thin / stem, 0.36)  # not a hairline: text sizes lose it
                    self.assertGreater(u[0] / stem, 0.95)

    def test_thin_keeps_one_hairline(self):
        for face, path in FACES:
            for ch, at in (('N', 0.5), ('U', 0.3)):
                with self.subTest(face=face, ch=ch):
                    self.assertLessEqual(max(w := strokes(path, ch, 100, at)) - min(w), 3)

    def test_no_dark_spots(self):
        # the largest disc in the ink over H's
        for face, path in FACES:
            for wght in (400, 700, 900):
                h = disc(ink(path, 'H', wght, 14))
                for ch in 'NMU':
                    with self.subTest(face=face, wght=wght, ch=ch):
                        self.assertLess(disc(ink(path, ch, wght, 14)) / h, 1.16)

    def test_bowl_of_u_has_no_step(self):
        for face, path in FACES:
            for wght in (400, 700, 900):
                with self.subTest(face=face, wght=wght):  # a stem's half and an arm's half met 4 to 6 units apart in a first drawing
                    a = ink(path, 'U', wght, 14)
                    mid = a[:, a.shape[1] // 3:a.shape[1] * 2 // 3]
                    low = len(a) - mid[::-1].argmax(0)
                    self.assertLessEqual(abs(np.diff(low)).max(), 2)

    def test_italic_one_has_a_foot(self):
        # its foot over its stem: 135 / 85 units at Regular before (an exit flick), the roman's 216 / 91
        for wght in (100, 400, 700, 900):
            feet = []
            for _, path in FACES:
                feet.append(strokes(path, '1', wght, 0.99)[0] - strokes(path, '1', wght, 0.5)[0])
            with self.subTest(wght=wght):
                self.assertGreater(feet[1] / feet[0], 0.9)

    def test_question_has_a_ball(self):
        # the hook's start was cut flat: two contours, the hook and the dot
        for face, path in FACES:
            for wght in (100, 400, 700, 900):
                with self.subTest(face=face, wght=wght):
                    hook, *balls = sorted(contours(path, 'question', wght), key=lambda c: -np.ptp(c[:, 1]))
                    self.assertEqual(len(balls), 2)
                    ball = max(balls, key=lambda c: c[:, 1].min())
                    self.assertGreater(ball[:, 1].min(), 300)
                    self.assertLess(ball[:, 0].max(), (hook[:, 0].min() + hook[:, 0].max()) / 2 + 20)  # clear of the hook's far side

    def test_heavy_capitals_narrower(self):
        # 1.05 / 1.08 of Source Serif 4 before, 1.02 now
        for face, path in FACES:
            for wght, most in ((700, MOST[face][0]), (900, MOST[face][1])):
                with self.subTest(face=face, wght=wght):
                    self.assertLess(sum(cut(path, wght, 14).advances('HAMBURGEN')) / 9, most)

    def test_regular_advances_stay(self):
        for (face, path), want in zip(FACES, ((811, 961, 811), (789, 930, 789))):
            with self.subTest(face=face):
                for ch, adv in zip('NMU', want):
                    self.assertAlmostEqual(cut(path, 400, 14).advances(ch)[0], adv, delta=2)


if __name__ == '__main__':
    unittest.main()
