"""Round 19: the signs cascivo's own components print (✕ ▲ ▼, and ↕ in the sibling families) are in every variable font and in the
slice a site serves, and two pairs that ran together: Condensed's đi (Vietnamese) and Serif's ¿j. Every family that is built."""

import glob
import os
import unittest

import numpy as np

import family
from test_font import shaped_gaps
from test_r13_marks import hb
from test_r14_characters import WEIGHTS, TTFont
from test_r17_shapes import raster
from test_r18_engine import built

UI = '✕▲▼'
SIBLING = '↔↕↗↵⌘▾⚠'
PAIR_CLEAR = 10  # units of white, as test_r18_engine.YI_CLEAR
PAIRS = {'Condensed': ('đi', 'đị', 'đì', 'đí'), 'Serif': ('¿j', '¡j'), 'Serif Italic': ('¿j', '¡j')}


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Signs(unittest.TestCase):
    def test_every_web_file_has_them(self):
        for kind, path in built().items():
            want = UI if kind.startswith('Sans') else UI + SIBLING
            stem = path.replace('[opsz,wght].ttf', '')
            slices = glob.glob(glob.escape(stem) + '-Latin[[]*.woff2')
            if kind == 'Sans Italic':  # no bytes for them in its slices (build.LATIN_ITALIC)
                slices = []
            files = [path] + glob.glob(glob.escape(stem) + '[[]*.woff2') + slices
            self.assertGreaterEqual(len(files), 2, kind)
            for f in files:
                with self.subTest(file=os.path.basename(f)):
                    cmap = TTFont(f).getBestCmap()
                    self.assertEqual([c for c in want if ord(c) not in cmap], [])

    def test_triangles_are_one_shape_turned_over(self):
        for kind, path in built().items():
            for wght in WEIGHTS:
                with self.subTest(font=kind, wght=wght):
                    (up, top, _), (down, dtop, _) = (raster(path, c, wght, 14) for c in '▲▼')
                    self.assertAlmostEqual(up.shape[0], down.shape[0], delta=3)
                    self.assertAlmostEqual(top - up.shape[0] / 2, dtop - down.shape[0] / 2, delta=3)  # side by side in a row of Stats
                    width = lambda m: [int(np.count_nonzero(r)) for r in m]  # noqa: E731
                    self.assertLess(width(up)[2], width(up)[-3])
                    self.assertGreater(width(down)[2], width(down)[-3])

    def test_close_sign_is_square(self):
        for kind, path in built().items():
            with self.subTest(font=kind):
                m, _, _ = raster(path, '✕', 400, 14)
                self.assertAlmostEqual(m.shape[0] / m.shape[1], 1, delta=0.25 if 'Italic' in kind else 0.1)


@unittest.skipIf(hb is None or not built(), 'fonts not built, or pip install uharfbuzz freetype-py')
@unittest.skipUnless(family.NAME in ('serif', 'condensed'), 'Serif and Condensed kern these')
class Pairs(unittest.TestCase):
    def test_pairs_keep_clear(self):
        for kind, path in built().items():
            for text in PAIRS.get(kind, ()):
                for wght in (400, 700, 900):
                    with self.subTest(font=kind, pair=text, wght=wght):
                        self.assertGreaterEqual(min(shaped_gaps(hb, path, text, wght)[0]), PAIR_CLEAR)


if __name__ == '__main__':
    unittest.main()
