"""Round 13: Greek joins. The middle stem of omega, the feet of Omega, the joins of Sigma and the iota under eta, at every weight.
Raster tests at 1000 px per em, as test_r11_shapes: all families, upright and italic; families not built are skipped."""

import itertools
import os
import unittest

import numpy as np
from scipy import ndimage as ndi

from test_r11_shapes import ALL, SIZES, ink, runs, width
from test_r12_cyrgreek import upright

WEIGHTS = (100, 400, 700, 900)


def bite(edge):
    """How far an edge that runs out to one point and back turns round before or after it."""
    edge = np.asarray(edge)
    peak = int(edge.argmax())
    out, back = edge[:peak + 1], edge[peak:][::-1]
    return max(int((np.maximum.accumulate(e) - e).max()) for e in (out, back))


def parts(m):
    """The glyph's separate pieces of ink as (left, right, top, bottom), from the top down."""
    labels, _ = ndi.label(m)
    return sorted(((s[1].start, s[1].stop, s[0].start, s[0].stop) for s in ndi.find_objects(labels)), key=lambda b: b[2])


class Greek(unittest.TestCase):
    def each(self):
        built = {k: p for k, p in ALL.items() if os.path.exists(p)}
        if not built:
            self.skipTest('fonts not built')
        for kind, path in built.items():
            for wght in WEIGHTS:
                for opsz in SIZES:
                    yield kind, path, wght, opsz

    def test_omega_stem_stands_on_its_bowls(self):
        # The bowls thin to 0.6 where they meet and the stem did not: a ledge of 16 units a side at 400, 38 at 900
        for kind, path, wght, opsz in self.each():
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = upright(ink(path, 'ω', wght, opsz), path)
                mid = [width(r[1]) for r in map(runs, m[:round(m.shape[0] * 0.85)]) if len(r) == 3]  # above the bowls' floors
                self.assertGreater(len(mid), 40)
                self.assertLessEqual(max(np.maximum.accumulate(mid) - mid), 2, 'the stem narrows on its way down')

    def test_capital_omega_arch_runs_into_its_feet(self):
        # The arch ended on a square cut above the legs: a nick of 20 units at 400, a step of 107 into the counter at 900
        for (kind, path, wght, opsz), ch in itertools.product(self.each(), 'ΩΏ'):  # Mono sets Ώ on its own and once drew its own legs
            with self.subTest(font=kind, wght=wght, opsz=opsz, ch=ch):
                m = upright(ink(path, ch, wght, opsz), path)
                white = []
                for line in m[::-1][20:round(m.shape[0] * 0.45)]:  # up to the arch's sides, clear of Thin Serif's serifs, which dip under the baseline
                    r = runs(line)
                    if len(r) == 1:
                        break
                    white.append(max(b[0] - a[1] for a, b in zip(r, r[1:])))
                white = np.array(white)
                self.assertGreater(len(white), 200)
                self.assertGreaterEqual(np.diff(white).min(), -4, 'the counter closes on its way up')
                self.assertLessEqual(np.diff(white).max(), 6, 'a step in the counter')

    def test_sigma_joins_are_clean(self):
        # Outside, a bite where two square ends met, 36 units deep at 400; inside, Serif's thick stroke stood 76 out over the thin one at 900
        for kind, path, wght, opsz in self.each():
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = upright(ink(path, 'Σ', wght, opsz), path)
                h = m.shape[0]
                rows = m[round(h * 0.3):round(h * 0.7)]
                self.assertLessEqual(bite([np.flatnonzero(y)[-1] for y in rows]), 3, 'the outer corner')
                self.assertLessEqual(bite([np.flatnonzero(y)[0] for y in rows]), 3, 'the inner corner')
                self.assertLessEqual(np.abs(np.diff([int(np.flatnonzero(y)[0]) for y in rows])).max(), 5, 'a ledge in the inner corner')
                left = ink(path, 'Σ', wght, opsz)[round(h * 0.75):].argmax(axis=1)  # as set: the bar's end is cut upright in the italic too
                left = left[left < h / 4]  # not the rows under the baseline, which hold only Thin Serif's right serif
                self.assertGreaterEqual(int(left.min()), int(left[-6]) - 2, 'the lower diagonal sticks out past its bar')

    def test_iota_subscript_clears_eta(self):
        # It ran 10 units into the long leg at 900, and as wide as a dot below it read as one
        for kind, path, wght, opsz in self.each():
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = upright(ink(path, 'ῃ', wght, opsz), path)
                found = parts(m)
                self.assertEqual(len(found), 2, found)
                iota = found[1]
                leg = runs(m[iota[2] + 10])[-1]
                self.assertGreaterEqual(leg[0] - iota[1], 24)
                if wght >= 700:
                    dot = parts(upright(ink(path, 'ạ', wght, opsz), path))[-1]
                    self.assertLessEqual((iota[1] - iota[0]) / (dot[1] - dot[0]), 0.75)


if __name__ == '__main__':
    unittest.main()
