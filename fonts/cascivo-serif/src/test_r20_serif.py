"""Round 20 gates, Serif: € as heavy as the figures, ( ) with thin ends, light rings, Œ without slivers, ҹ's bar clear of the foot."""
import unittest

import numpy as np
from scipy import ndimage

from test_r12 import ink, runs
from test_r13 import cases
from test_r17_details import stem, thick

WEIGHTS, SIZES = (100, 250, 400, 550, 700, 800, 900), (8, 14, 48)


def holes(a):
    """The areas of the white enclosed by the ink."""
    lab, _ = ndimage.label(~np.pad(a, 1))
    return np.bincount(lab.ravel())[2:]  # 0 is the ink, 1 the white around it


class Round20(unittest.TestCase):
    def test_euro_is_as_heavy_as_the_figures(self):
        # its ink over the 5's: 0.80 / 0.74 at 700 / 900, roman
        for face, path, wght, opsz in cases((400, 550, 700, 800, 900), SIZES):
            with self.subTest(face=face, wght=wght, opsz=opsz):
                k = ink(path, '€', wght, opsz).sum() / ink(path, '5', wght, opsz).sum()
                self.assertGreaterEqual(k, 0.9)
                self.assertLessEqual(k, 1.2)

    def test_euro_is_open(self):
        # neither a pinhole where the beaks join nor a counter shut by the bars
        for face, path, wght, opsz in cases(WEIGHTS, SIZES):
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertEqual(list(holes(ink(path, '€', wght, opsz))), [])

    def test_parentheses_thin_toward_their_ends(self):
        # one width from end to end; bold, they were slabs a stem wide
        for face, path, wght, opsz in cases((400, 550, 700, 800, 900), SIZES):
            for ch in '()':
                a = ink(path, ch, wght, opsz)
                middle = a[len(a) // 2].sum()
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(a[6].sum(), 0.55 * middle)
                    self.assertLessEqual(a[-7].sum(), 0.55 * middle)
                    self.assertGreaterEqual(middle, 0.78 * stem(path, wght, opsz))

    def test_parentheses_mirror(self):
        for face, path, wght, opsz in cases((400, 550, 700, 800, 900), SIZES):
            if face == 'roman':
                with self.subTest(wght=wght, opsz=opsz):
                    a, b = (ink(path, ch, wght, opsz) for ch in '()')
                    self.assertLessEqual(abs(a.shape[1] - b.shape[1]), 2)
                    self.assertLessEqual(abs(int(a.sum()) - int(b.sum())), 0.02 * a.sum())

    def test_rings_gain_little_weight(self):
        # over the stem at 900: © 0.57, ® 0.50, ° 0.39 (Source Serif 0.35 / 0.27 / 0.32)
        for face, path, wght, opsz in cases((700, 800, 900), SIZES):
            s = stem(path, wght, opsz)
            for ch, most in (('©', 0.47), ('®', 0.37), ('°', 0.37)):
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(thick(path, ch, wght, opsz), s * most)

    def test_registered_is_a_small_mark(self):
        # 0.68 of ©; Source Serif's 0.58
        for face, path, wght, opsz in cases(WEIGHTS, SIZES):
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertLessEqual(len(ink(path, '®', wght, opsz)), 0.6 * len(ink(path, '©', wght, opsz)))

    def test_oe_has_no_slivers(self):
        # the E's left serifs shut slivers of white against the O: five holes at 400. A pixel or two (units here) in the notch is no sliver
        for face, path, wght, opsz in cases(WEIGHTS, SIZES):
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertEqual(sum(holes(ink(path, 'Œ', wght, opsz)) > 4), 1)

    def test_che_bar_stands_clear_of_the_foot(self):
        # from 550 up 14-20 units from the foot serif, one block with it at text sizes; the bar's own width is 60-100
        for face, path, wght, opsz in cases(WEIGHTS, SIZES):
            a = ink(path, 'ҹ', wght, opsz)
            pairs = [r for r in map(runs, a[-int(len(a) * 0.2):]) if len(r) == 2]
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertGreaterEqual(min(r[1][0] - sum(r[0]) for r in pairs), 40)


if __name__ == '__main__':
    unittest.main()
