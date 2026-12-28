"""Round 22 (engine): ✓ reads as a check and not as √, (R)'s pen is no bolder than the text beside it, and the superior, inferior and
fraction figures are drawn for their size. Every family that is built; Mono draws its own ✓ and (R), Serif its own (R)."""

import functools
import unittest

import numpy as np

from test_r11_shapes import runs
from test_r13_marks import hb, pixels, shape
from test_r18_engine import built

FIGURES = '0123456789'
SUPERS = '⁰¹²³⁴⁵⁶⁷⁸⁹'
INFERIORS = '₀₁₂₃₄₅₆₇₈₉'
# ink of the ten raised figures over the full ones': scaled to 0.6 they had 0.36 at every weight
LEAST = {'Mono': 0.395, 'Mono Italic': 0.395}
WEIGHTS = (100, 400, 700, 900)


@functools.lru_cache(maxsize=None)
def ink(path, char, wght):
    return pixels(path, shape(path, char, wght)[0][0], wght)


def fonts(*leave):
    return {k: p for k, p in built().items() if not k.startswith(leave)}


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Round22(unittest.TestCase):
    def test_check_is_wider_than_tall(self):
        # 0.8-0.9 before, as √'s; at Bold its V closed
        for kind, path in fonts('Mono').items():
            for wght in WEIGHTS:
                with self.subTest(font=kind, wght=wght):
                    h, w = ink(path, '✓', wght).shape
                    self.assertGreaterEqual(w / h, 1.1)

    def test_registered_is_no_bolder_than_its_text(self):
        # its ring was 0.94 of H's stem, on a sign two thirds of (C)'s size
        for kind, path in fonts('Mono', 'Serif').items():
            m = ink(path, '®', 400)
            ring = runs(m[len(m) // 2])[0]
            stem = runs(ink(path, 'H', 400)[60])[0]
            with self.subTest(font=kind):
                self.assertLessEqual((ring[1] - ring[0]) / (stem[1] - stem[0]), 0.8)

    def test_small_figures_have_their_own_pen(self):
        for kind, path in built().items():
            for wght in WEIGHTS:
                share = sum(ink(path, c, wght).sum() for c in SUPERS) / sum(ink(path, c, wght).sum() for c in FIGURES)
                with self.subTest(font=kind, wght=wght):
                    if wght > 100:
                        self.assertLess(share, 0.55)
                    if wght == 400:
                        self.assertGreaterEqual(share, LEAST.get(kind, 0.45))

    def test_small_figures_are_one_size(self):
        for kind, path in built().items():
            for wght in WEIGHTS:
                for up, down in zip(SUPERS, INFERIORS):
                    with self.subTest(font=kind, wght=wght, char=up):
                        a, b = ink(path, up, wght), ink(path, down, wght)
                        self.assertLessEqual(np.abs(np.subtract(a.shape, b.shape)).max(), 1)


if __name__ == '__main__':
    unittest.main()
