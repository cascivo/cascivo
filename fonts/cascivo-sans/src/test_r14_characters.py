"""Round 14 (characters): spaces, cmap aliases, arrows, ▾ ★ ⌘ ⚠, ₸, ―. ₱ ₦ ₪ √ ∑ were dropped for the size budgets. Every family that is built, upright and italic.
Families not built are skipped."""

import os
import unittest

import numpy as np
from fontTools.ttLib import TTFont

import build
from test_font import DIST
from test_r11_shapes import ALL, ink, runs
from test_r13_marks import edges, hb, pixels, shape

SPACES = {0x2002: 500, 0x2003: 1000, 0x2009: 200, 0x200A: 100, 0x200B: 0, 0x202F: 200}
ALIASES = {0x2010: 0x2D, 0x2015: 0x2014}
APOSTROPHES = {0x02BC: 0x2019, 0x02BB: 0x2018}  # the quotes' shapes, under their own glyph names
ARROWS = '↗↔↵'
TABULAR = ARROWS + '▾₸'
SIGNS = TABULAR + '★⌘⚠'
WEIGHTS = (100, 400, 700, 900)


def built():
    return {k: p for k, p in ALL.items() if os.path.exists(p)}


def holes(path, char, wght):
    from scipy import ndimage as ndi

    lab, n = ndi.label(~np.pad(pixels(path, shape(path, char, wght)[0][0], wght), 1))
    return n - 1  # all but the outside


def parts(path, char, wght):
    from scipy import ndimage as ndi

    return ndi.label(pixels(path, shape(path, char, wght)[0][0], wght), np.ones((3, 3)))[1]


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Characters(unittest.TestCase):
    def test_every_character_is_mapped_in_every_family(self):
        want = {ord(c) for c in SIGNS} | set(SPACES) | set(ALIASES) | set(APOSTROPHES) | {0x2007}
        for kind, path in built().items():
            with self.subTest(font=kind):
                self.assertEqual(sorted(map(hex, want - set(TTFont(path).getBestCmap()))), [])

    def test_aliases_share_the_glyph(self):
        for kind, path in built().items():
            cmap = TTFont(path).getBestCmap()
            for alias, of in ALIASES.items():
                with self.subTest(font=kind, cp=hex(alias)):
                    self.assertEqual(cmap.get(alias), cmap[of])

    def test_apostrophe_letters_are_the_quotes(self):
        for kind, path in built().items():
            for cp, of in APOSTROPHES.items():
                with self.subTest(font=kind, cp=hex(cp)):
                    self.assertEqual(shape(path, chr(cp), 400)[0][1], shape(path, chr(of), 400)[0][1])
                    self.assertEqual(ink(path, chr(cp), 400).tolist(), ink(path, chr(of), 400).tolist())

    def test_space_widths(self):
        for kind, path in built().items():
            for wght in WEIGHTS:
                adv = lambda c, **f: shape(path, c, wght, **f)[0][1]  # noqa: B023,E731
                for cp, want in SPACES.items():
                    with self.subTest(font=kind, wght=wght, cp=hex(cp)):
                        self.assertEqual(adv(chr(cp)), 600 if kind == 'Mono' and want else want)
                with self.subTest(font=kind, wght=wght, cp='U+2007'):
                    self.assertEqual(adv('\u2007'), adv('0', tnum=True))

    def test_tabular_signs_take_the_figure_advance_and_stay_inside(self):
        for kind, path in built().items():
            for wght in WEIGHTS:
                figure = shape(path, '0', wght, tnum=True)[0][1]
                for c in TABULAR:
                    with self.subTest(font=kind, wght=wght, sign=c):
                        (name, adv), = shape(path, c, wght)
                        self.assertEqual(adv, figure)
                        least = 5 if c in ARROWS else 0
                        if c in ARROWS or 'Italic' not in kind:  # the italic's cap-height signs lean out as its figures do
                            left, right = edges(path, name, wght)
                            self.assertGreaterEqual(left.min(), least)
                            self.assertLessEqual(right.max(), adv - least)

    def test_counters_stay_open(self):
        for kind, path in built().items():
            warn = (1, 2) if kind == 'Mono' else (3, 1)  # ⚠ in parts and holes: Mono's is filled, its ! cut out
            for wght in WEIGHTS:
                for c, least in (('⌘', 5), ('⚠', warn[1])):
                    with self.subTest(font=kind, wght=wght, sign=c):
                        self.assertGreaterEqual(holes(path, c, wght), least)
                for c, n in (('★', 1), ('▾', 1), ('⚠', warn[0]), ('⌘', 1)):
                    with self.subTest(font=kind, wght=wght, sign=c, parts=n):
                        self.assertEqual(parts(path, c, wght), n)

    def test_arrows_match_the_right_arrow(self):
        for kind, path in built().items():
            if 'Italic' in kind:
                continue
            for wght in WEIGHTS:
                right = ink(path, '→', wght)
                stem = lambda col: min(b - a for a, b in runs(col))  # noqa: E731
                t, head = stem(right[:, right.shape[1] // 4]), right.shape[0]
                with self.subTest(font=kind, wght=wght, sign='↔'):
                    both = ink(path, '↔', wght)
                    self.assertAlmostEqual(both.shape[0], head, delta=3)
                    self.assertAlmostEqual(stem(both[:, both.shape[1] // 2]), t, delta=3)
                with self.subTest(font=kind, wght=wght, sign='↵'):
                    ret = ink(path, '↵', wght)
                    rows = np.flatnonzero(ret[:, :ret.shape[1] // 2].any(axis=1))  # the left half is the head alone: no hook there
                    self.assertAlmostEqual(rows[-1] - rows[0] + 1, head, delta=5)
                    self.assertAlmostEqual(stem(ret[:, ret.shape[1] * 3 // 5]), t, delta=3)
                with self.subTest(font=kind, wght=wght, sign='↗'):
                    up = ink(path, '↗', wght)
                    # across the shaft, on the other diagonal
                    d = np.diagonal(up)
                    a, b = max(runs(d), key=lambda r: -abs((r[0] + r[1]) / 2 - len(d) / 2))
                    self.assertAlmostEqual((b - a) * 2 ** 0.5, t, delta=5)

    def test_latin_slices(self):
        names = [f'CascivoSans{s}-Latin[{a}].woff2' for s in ('', '-Italic') for a in ('wght', 'opsz,wght')]
        in_range = {cp for cp in (0x2011, 0x2044) if f'U+{cp:04X}' in build.LATIN}
        self.assertIn(len(in_range), (0, 2))
        for name in names:
            path = os.path.join(DIST, name)
            with self.subTest(file=name):
                self.assertEqual({0x2011, 0x2044} & set(TTFont(path).getBestCmap()), in_range)


if __name__ == '__main__':
    unittest.main()
