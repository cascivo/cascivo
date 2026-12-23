"""Round 12 gates, Serif: open joins, a plain eta, Black's &, terminals without spikes."""
import os
import sys
import unittest

import numpy as np
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')
TTF = os.path.join(FONTS, 'CascivoSerif[opsz,wght].ttf')
TTF_IT = os.path.join(FONTS, 'CascivoSerif-Italic[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

FACES, WEIGHTS, SIZES = (('roman', TTF), ('italic', TTF_IT)), range(100, 1000, 100), (8, 14, 48)


def ink(path, ch, wght, opsz):
    """The letter's ink, cropped to its box, a pixel a unit; an italic's slant taken out."""
    import quality

    font = TTFont(path)
    a = np.asarray(quality.raster(path, font.getBestCmap()[ord(ch)], wght, opsz))
    slope = np.tan(np.radians(-font['post'].italicAngle))
    if slope:
        a = np.pad(a, ((0, 0), (len(a) // 2, len(a) // 2)))
        a = np.array([np.roll(r, round((y - len(a) / 2) * slope)) for y, r in enumerate(a)])
    ys, xs = np.flatnonzero(a.any(1)), np.flatnonzero(a.any(0))
    return a[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]


def disc(a):
    """Diameter of the largest disc inside the ink: a letter's darkest spot."""
    from scipy import ndimage

    return 2 * ndimage.distance_transform_edt(np.pad(a, 2)).max()


def runs(line):
    """(start, length) of every run of ink on a line of pixels."""
    d = np.diff(np.concatenate(([0], line.astype(int), [0])))
    return list(zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1) - np.flatnonzero(d == 1)))


class Round12(unittest.TestCase):
    def test_heavy_joins_open(self):
        # diagonal and stem ran together at the top left and bottom right of N, M: a disc 1.36 and 1.40 of H's fitted in (K 1.06-1.10)
        for face, path in FACES:
            for wght in (700, 900):
                for opsz in SIZES:
                    h = disc(ink(path, 'H', wght, opsz))
                    for ch, most in (('N', 1.2), ('Ñ', 1.2), ('M', 1.25), ('М', 1.25), ('K', 1.04), ('U', 1.04)):
                        with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                            self.assertLess(disc(ink(path, ch, wght, opsz)) / h, most)

    def test_eta_leg_plain(self):
        # the right leg took a slab at the baseline and a second, bracketed one at the descender
        for face, path in FACES:
            for wght in WEIGHTS:
                for ch in 'ηή':
                    a = ink(path, ch, wght, 14)
                    leg = [runs(r)[-1][1] for r in a[-300:-2]]  # from above the baseline to the leg's end
                    with self.subTest(face=face, ch=ch, wght=wght):
                        self.assertLessEqual(max(leg) - min(leg), 4)
                        rows = [runs(r) for r in a[-280:-150]]  # its left foot stands clear of the leg
                        self.assertGreater(min(r[-1][0] - r[-2][0] - r[-2][1] for r in rows if len(r) > 1), 15)

    def test_black_ampersand_weight(self):
        # 0.49 of its box was ink, E's 0.58 and R's 0.63; its heaviest spot 0.85 of H's
        for face, path in FACES:
            for opsz in SIZES:
                a, h = ink(path, '&', 900, opsz), ink(path, 'H', 900, opsz)
                with self.subTest(face=face, opsz=opsz):
                    self.assertGreater(a.mean() / ink(path, 'E', 900, opsz).mean(), 0.88)
                    self.assertGreater(disc(a) / disc(h), 0.88)

    def test_s_beaks_leave_the_stroke(self):
        # the italic S and s: the beaks stood 8-12 units out past the stroke they end. Down the right of the top beak and up the left of
        # the lower one the silhouette moves without a step (a jump of 60 is the beak's own end).
        for wght in WEIGHTS:
            for ch in 'Ss':
                a = ink(TTF_IT, ch, wght, 14)
                n = len(a)
                right = np.array([np.flatnonzero(r).max() for r in a[int(n * 0.12):int(n * 0.3)]])
                left = np.array([np.flatnonzero(r).min() for r in a[int(n * 0.72):int(n * 0.88)]])
                with self.subTest(ch=ch, wght=wght):
                    self.assertLessEqual(max(np.abs(np.diff(e)[np.abs(np.diff(e)) < 60]).max() for e in (right, left)), 4)

    def test_six_nine_counter_smooth(self):
        # the hook's stem was wider than the bowl's pen: its end stood 15 units out in the counter at 900, half way up
        for face, path in FACES:
            for wght in (700, 800, 900):
                for ch in '69':
                    a = ink(path, ch, wght, 14)
                    a = a[::-1, ::-1] if ch == '9' else a
                    n = len(a)
                    wall = np.array([runs(r)[0][1] + runs(r)[0][0] for r in a[int(n * 0.6):int(n * 0.85)]])
                    with self.subTest(face=face, ch=ch, wght=wght):
                        self.assertLessEqual(np.abs(np.diff(wall)).max(), 3)


if __name__ == '__main__':
    unittest.main()
