"""Round 14 gates, Serif: the 4's crossbar shows past its stem and foot; X's and Y's thick arm keeps a real inner serif."""
import unittest

import numpy as np
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

from test_r12 import FACES, ink, runs
from test_r13 import cases, ends

ALL = (100, 200, 300, 400, 500, 600, 700, 800, 900)


def four(path, wght, opsz, ch='4'):
    """(bar past the stem, bar past the foot slab, stem width, counter width over the bar, counter height), in units."""
    a = ink(path, ch, wght, opsz)
    n = len(a)
    left = np.array([ends(r)[0] for r in a])
    bar = np.flatnonzero(left <= left.min() + 3)  # the bar's rows (the diagonal's foot stands within gvar's 2-unit tolerance of it)
    bar = bar[bar > n // 2]
    row = a[(bar[0] + bar[-1]) // 2]
    r = runs(a[bar[0] - 12])
    start, stem = r[-1]
    x = np.array([(q[-1][0] - q[-2][0] - q[-2][1]) if len(q := runs(l)) > 1 else 0 for l in a[:bar[0]]])
    return ends(row)[1] + 1 - start - stem, ends(row)[1] - ends(a[-4])[1], stem, x.max(), (x > 0).sum()


def inner_serifs(path, ch, wght, opsz):
    """(slab depth, ledge) of the two top slabs' inner ends, thick arm first. The ledge is what the slab shows past the arm's wall at the
    slab's lower edge: measured on the cap line, a wall leaning out under the slab hides most of it."""
    a = ink(path, ch, wght, opsz)
    out = []
    for half in (a, a[:, ::-1]):
        edge = np.array([sum(runs(r)[0]) for r in half[:int(len(a) * 0.25)]], float)  # the arm's inner edge, by row
        deep = np.flatnonzero(abs(edge - edge[4]) > 3)
        deep = deep[0] if len(deep) else 0  # no ledge at all: the wall runs on
        y = np.arange(int(len(a) * 0.18), len(edge))  # clear of the bracket, above the crotch
        out.append((deep, edge[4] - np.polyval(np.polyfit(y, edge[y], 1), deep)))
    return out


class Round14(unittest.TestCase):
    def test_four_bar_passes_the_stem(self):
        # the stub was 0.6 / 0.2 / 0.14 of the stem at 400 / 700 / 900, the italic's ended inside the foot slab
        for face, path, wght, opsz in cases(ALL):
            stub, past, stem, wide, high = four(path, wght, opsz)
            least = np.interp(wght, (100, 400, 500, 700, 900), (1.0, 0.98, 0.74, 0.5, 0.45))
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertGreaterEqual(stub / stem, least)
                self.assertGreater(past, 8)

    def test_four_advance_and_counter(self):
        # the stub is not paid for with the advance or the white inside
        for face, path in FACES:
            font = TTFont(path)
            for wght, adv, white in ((400, (542, 537), 175), (900, (650, 643), 150)):
                hmtx = instantiateVariableFont(TTFont(path), {'wght': wght, 'opsz': 14})['hmtx']
                name = font.getBestCmap()[ord('4')]
                with self.subTest(face=face, wght=wght):
                    self.assertAlmostEqual(hmtx[name][0], adv[face == 'italic'], delta=0 if wght == 400 else 3)
                    self.assertGreaterEqual(four(path, wght, 14)[3], white)

    def test_X_Y_inner_serifs(self):
        # Black's thick arm showed 7-18 units of slab past its wall, a nick (V 33-39); Source Serif 4 66-78
        for face, path, wght, opsz in cases((400, 700, 900)):
            for ch in 'XYVХΧΥ':
                thick, thin = inner_serifs(path, ch, wght, opsz)
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertGreater(thick[1], 30)
                    self.assertGreater(thin[1], 28)


if __name__ == '__main__':
    unittest.main()
