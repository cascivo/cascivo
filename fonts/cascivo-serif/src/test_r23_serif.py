"""Round 23 gates, Serif: the signs' ink stands nearer the figures', « » weigh less, the dots more, and j and f keep off \\ _ and |."""
import unittest

import numpy as np

from test_r12 import FACES, ink
from test_r22_serif import cut

FLOOR = 14  # units of white; Source Serif 4 keeps 41 or more after \, 63 after _


def share(path, ch, wght, opsz=14):
    """The sign's ink over the 5's."""
    return ink(path, ch, wght, opsz).sum() / ink(path, '5', wght, opsz).sum()


class Round23(unittest.TestCase):
    def least(self, wghts, floors):
        for face, path in FACES:
            for wght in wghts:
                for ch, floor in floors.items():
                    with self.subTest(face=face, wght=wght, ch=ch):
                        self.assertGreaterEqual(share(path, ch, wght), floor)

    def test_math_signs_are_no_hairlines(self):
        # before: + .38, ± .54, × .45, ÷ .40, ^ .27; Source Serif 4 .52 .76 .59 .52 .34
        self.least((400,), {'+': .43, '±': .61, '×': .51, '÷': .43, '^': .30})

    def test_tilde_weighs_as_a_sign(self):
        # before .22 / .25 / .25, Source Serif 4 .31 / .34 / .36
        self.least((400, 700, 900), {'~': .28})

    def test_almost_equal_stays_open(self):
        # the heavier waves must not meet: two parts, and white between them wherever both are drawn
        for face, path in FACES:
            for wght in (100, 400, 700, 900):
                for opsz in (8, 14, 48):
                    a = ink(path, '≈', wght, opsz)
                    gaps = [int(np.diff(np.flatnonzero(c)).max()) - 1 for c in a.T if c.any() and c[:len(c) // 2].any() and c[len(c) // 2:].any()]
                    with self.subTest(face=face, wght=wght, opsz=opsz):
                        self.assertGreaterEqual(min(gaps), 40)

    def test_guillemets_weigh_less(self):
        # before .77-.81 at every weight, Source Serif 4 .58-.63
        for face, path in FACES:
            for wght in (400, 700, 900):
                with self.subTest(face=face, wght=wght):
                    self.assertLessEqual(share(path, '«', wght), .68)

    def test_dots_are_larger(self):
        # before … .34, · .11, full stop .10; Source Serif 4 .43 .14 .14
        self.least((400,), {'…': .39, '·': .13, '.': .11})

    def test_descenders_keep_off_the_signs(self):
        # Windows paths, snake_case, pipes: \j _j ran up to 66 units into each other, the italic's _f up to 12
        for face, path in FACES:
            for wght in (100, 200, 300, 400, 600, 700, 900):
                for opsz in (8, 14, 48):
                    c = cut(path, wght, opsz)
                    near = {p: int(w) for p in ('\\j', '_j', '|j', '\\f', '_f') if (w := c.white(*p)) < FLOOR}
                    with self.subTest(face=face, wght=wght, opsz=opsz):
                        self.assertEqual(near, {})


if __name__ == '__main__':
    unittest.main()
