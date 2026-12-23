"""Round 12: heavy Cyrillic and Greek. The bowls of ь ъ ы љ њ в and β, the inside of м, the notched insides of з ε ξ, the counters
of д and л and the join of Σ at 700-900. Raster tests at 1000 px per em, as test_r11_shapes: all families, upright and italic; families not built are skipped."""

import os
import unittest

import numpy as np
from scipy import ndimage as ndi

from test_r11_shapes import ALL, SIZES, holes, ink, runs, stem

HEAVY = (800, 900)


def widest(found):
    """The thickness of the largest counter, 0 when the ink encloses none."""
    return found[0][1] if found else 0


def upright(m, path):
    """The raster with the italic's slant taken out, so an edge can be read row by row."""
    if 'Italic' not in path:
        return m
    h = m.shape[0]
    pad = round(h * 0.17633) + 2
    out = np.zeros((h, m.shape[1] + pad), bool)
    for y in range(h):
        x = pad - round((h - 1 - y) * 0.17633)
        out[y, x:x + m.shape[1]] = m[y]
    cols = np.flatnonzero(out.any(0))
    return out[:, cols[0]:cols[-1] + 1]


def wiggle(edge):
    """How far a counter's far edge, read down the rows, turns back on itself: 0 for a clean bowl, which runs out once and back once."""
    edge = np.asarray(edge, float)
    peak = int(edge.argmax())
    down, up = np.diff(edge[:peak + 1]), np.diff(edge[peak:])
    return float(max(-down[down < 0].sum(), up[up > 0].sum()))


def hole_edges(m):
    """The far (right) edge of each counter the ink encloses, row by row (its middle 80%)."""
    labels, n = ndi.label(~np.pad(m, 1))
    out = []
    for i in range(1, n + 1):
        rows = np.flatnonzero((labels == i).any(axis=1))
        if i == labels[0, 0] or len(rows) < 20:
            continue
        lap = round(len(rows) * 0.1)
        out.append([np.flatnonzero(labels[y] == i)[-1] for y in rows[lap:-lap]])
    return out


def pocket_edges(m, x):
    """The same for the open pockets (з) that column x crosses between two inks."""
    out = []
    for a, b in runs(~m[:, x]):
        if a == 0 or b == m.shape[0] or b - a < 20:
            continue
        lap = round((b - a) * 0.1)
        out.append([x + int(m[y, x:].argmax()) for y in range(a + lap, b - lap)])
    return out


class CyrGreek(unittest.TestCase):
    def each(self, weights, sizes=SIZES, fonts=ALL):
        built = {k: p for k, p in fonts.items() if os.path.exists(p)}
        if not built:
            self.skipTest('fonts not built')
        for kind, path in built.items():
            for wght in weights:
                for opsz in sizes:
                    yield kind, path, wght, opsz

    def test_soft_sign_bowls_stay_open(self):
        # A bowl 0.6 of an x-height tall: 0.24x b's counter is 0.4x b's scaled to that height. Black's were 0.03-0.12x, a pinhole
        for kind, path, wght, opsz in self.each(HEAVY):
            b = holes(ink(path, 'b', wght, opsz))[0][0]
            for ch in 'ьъыљњ':
                with self.subTest(font=kind, wght=wght, opsz=opsz, ch=ch):
                    found = holes(ink(path, ch, wght, opsz))
                    self.assertEqual(len(found), 1, found)
                    self.assertGreaterEqual(found[0][0] / b, 0.24)

    def test_beta_lower_bowl_is_open(self):
        # 54 units high at 900 in Sans, under a round of 260, and split by the pen's folded edge
        for kind, path, wght, opsz in self.each(HEAVY):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                found = holes(ink(path, 'β', wght, opsz))
                self.assertEqual(len(found), 2, found)
                self.assertGreaterEqual(found[1][0] / holes(ink(path, 'b', wght, opsz))[0][0], 0.27)

    def test_em_is_no_darker_than_m(self):
        # м is M's drawing in an x-height with a capital's stems: 0.85 ink in its box at 900, M 0.72
        for kind, path, wght, opsz in self.each(HEAVY):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                em, m = (upright(ink(path, ch, wght, opsz), path).mean() for ch in 'мM')
                self.assertLessEqual(em - m, 0.07)

    def test_de_counter_is_open(self):
        for kind, path, wght, opsz in self.each(HEAVY):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                self.assertGreaterEqual(widest(holes(ink(path, 'д', wght, opsz))) / stem(path, wght, opsz), 0.3)

    def test_el_legs_stand_apart(self):
        # 30 units of white between them in Sans at 900, a hairline in Condensed
        for kind, path, wght, opsz in self.each(HEAVY):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                legs = runs(ink(path, 'л', wght, opsz)[round(ink(path, 'л', wght, opsz).shape[0] * 0.45)])
                self.assertGreaterEqual((legs[1][0] - legs[0][1] if len(legs) > 1 else 0) / stem(path, wght, opsz), 0.19)

    def test_ve_counters_are_open(self):
        # B's pen in an x-height: the two were 0.01x and 0.09x b's counter in Sans at 900
        for kind, path, wght, opsz in self.each(HEAVY):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                found = holes(ink(path, 'в', wght, opsz))
                self.assertEqual(len(found), 2, found)
                self.assertGreaterEqual(found[1][0] / holes(ink(path, 'b', wght, opsz))[0][0], 0.1)

    def test_sigma_join_has_no_notch(self):
        # Two square ends met at the join: a bite 50 units deep out of the inner corner at 900
        for kind, path, wght, opsz in self.each((900,)):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, 'Σ', wght, opsz)
                h = m.shape[0]
                edge = [np.flatnonzero(m[y])[-1] for y in range(round(h * 0.3), round(h * 0.7))]
                self.assertLessEqual(wiggle(edge), 3)

    def test_xi_has_two_open_bowls(self):
        # At 900 the upper bowl was solid: bar, bowl and waist ran down one edge, with ends of strokes sticking out of it
        for kind, path, wght, opsz in self.each(HEAVY):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = upright(ink(path, 'ξ', wght, opsz), path)
                top = m[:round(m.shape[0] * 0.52)]
                right = top.shape[1] - top[:, ::-1].argmax(axis=1)
                bar = right[:20].max()
                waist = int(right[round(len(top) * 0.35):].argmax()) + round(len(top) * 0.35)
                pocket = right[round(len(top) * 0.2):waist]
                self.assertGreaterEqual(min(bar, right[waist]) - pocket.min(), 45, 'the white between the bar and the waist')

    def test_xi_hook_ends_in_a_face(self):
        # The hook ran to a point: 0.2 of a stem a tenth of the way up its descender
        for kind, path, wght, opsz in self.each(HEAVY):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, 'ξ', wght, opsz)
                y = m.shape[0] - 40
                self.assertGreaterEqual(m[y].sum() / stem(path, wght, opsz), 0.5)

    def test_inner_edges_do_not_fold(self):
        # A pen wider than the bowl's radius folded its inner edge into spikes: з ε β and the soft signs
        # (upright: a slanted bowl's far edge turns back by itself)
        for kind, path, wght, opsz in self.each((700, 800, 900), (14,), {k: p for k, p in ALL.items() if 'Italic' not in k}):
            for ch in 'зεβьъв':
                with self.subTest(font=kind, wght=wght, opsz=opsz, ch=ch):
                    m = ink(path, ch, wght, opsz)
                    if ch in 'зε':
                        m = m if ch == 'з' else m[:, ::-1]
                        edges = pocket_edges(m, round(m.shape[1] * 0.42))
                    else:
                        edges = hole_edges(m)
                    self.assertEqual(len(edges), 1 if ch in 'ьъ' else 2)
                    for edge in edges:
                        self.assertLessEqual(wiggle(edge), 6)


if __name__ == '__main__':
    unittest.main()
