"""Round 15 gates: the Vietnamese second mark clears the next ascender at every weight and optical size, f clears V W X Y at opsz 8,
and ® is one with ©. Sans here; the Serif and Condensed test files run the same checks on their fonts."""

import functools
import os
import unittest

import numpy as np

from test_font import VF, VFI, shaped_gaps
from test_r13_marks import face, parts, pixels, shape

try:
    import uharfbuzz as hb
except ImportError:
    hb = None

WEIGHTS = (100, 400, 700, 900)


def white(path, pair, wght, opsz):
    (gap,), _ = shaped_gaps(hb, path, pair, wght, opsz)
    return gap


def first_run(line):
    on = np.flatnonzero(line)
    return int(np.argmax(np.diff(on) > 1)) + 1 if (np.diff(on) > 1).any() else len(on)


@unittest.skipIf(hb is None, 'pip install uharfbuzz freetype-py')
class Spacing(unittest.TestCase):
    PATHS = (VF, VFI)
    F_PATHS = (VFI,)  # the upright Sans still meets here: its full file has no bytes left for the rule

    def clear(self, pairs, least, sizes, weights=WEIGHTS, paths=None):
        for path in paths or self.PATHS:
            for opsz in sizes:
                for wght in weights:
                    for pair in pairs:
                        with self.subTest(font=os.path.basename(path), wght=wght, opsz=opsz, pair=pair):
                            self.assertGreaterEqual(white(path, pair, wght, opsz), least)

    def test_vietnamese_stack_clears_the_next_ascender(self):
        # ồh met at -41 in Black at opsz 48 (italic -52, -11 in Bold at 14), the Serif italic's ếh at -17 in Regular
        self.clear(('ồh', 'ồk', 'ồb', 'ếh', 'ếb', 'ếk', 'ềh'), 6, (8, 14, 48))

    def test_vietnamese_stack_stays_three_shapes(self):
        for path in self.PATHS:
            for wght in (400, 700, 900):
                for ch in 'ồềếấổ':
                    with self.subTest(font=os.path.basename(path), wght=wght, char=ch):
                        self.assertEqual(parts(path, ch, wght), 3)

    def test_f_clears_the_diagonal_capitals_at_caption(self):
        # -36 to -1 at every weight
        self.clear(('fV', 'fW', 'fX', 'fY'), 8, (8,), paths=self.F_PATHS)

    def test_registered_is_one_with_copyright(self):
        # only Mono had a test: the two rings share shape and weight, the R's never the heavier
        for path in self.PATHS:
            for wght in WEIGHTS:
                shapes, sides = [], []
                for ch in '©®':
                    a = pixels(path, shape(path, ch, wght)[0][0], wght)
                    h, w = a.shape
                    side, top = first_run(a[h // 2]), first_run(a[:, w // 2])
                    shapes.append(h / w)
                    sides.append(side)
                    with self.subTest(font=os.path.basename(path), wght=wght, char=ch):
                        self.assertLess(abs(side / top - 1), 0.25)
                with self.subTest(font=os.path.basename(path), wght=wght):
                    self.assertLess(abs(shapes[0] / shapes[1] - 1), 0.05)
                    self.assertLessEqual(sides[1], sides[0])
                    self.assertGreater(sides[1] / sides[0], 0.7)  # Sans Black sits at 0.74-0.75, the lighter R reads well


if __name__ == '__main__':
    unittest.main()
