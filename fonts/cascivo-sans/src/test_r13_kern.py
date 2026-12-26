"""Round 13 kerning gates: an acute, grave or dieresis on i keeps clear of the tall letter beside it.

Run for a sibling with CASCIVO_FAMILY=serif|condensed (Mono has no kerning)."""
import glob
import os
import unittest

from test_font import shaped_gaps

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = os.environ.get('CASCIVO_FAMILY', 'sans')
PATHS = sorted(glob.glob(os.path.join(glob.escape(os.path.join(HERE, '..', '..', f'cascivo-{NAME}', 'fonts')), '*[[]opsz,wght].ttf')))
WEIGHTS = (400, 700, 900)


@unittest.skipIf(NAME == 'mono', 'Mono has no kerning')
class Round13Kern(unittest.TestCase):
    def setUp(self):
        try:
            import uharfbuzz
        except ImportError:
            self.skipTest('pip install uharfbuzz')
        self.hb = uharfbuzz
        self.assertTrue(PATHS)

    def clear(self, pairs, least, weights=WEIGHTS, sizes=(14, 48)):
        for path in PATHS:
            for wght in weights:
                for opsz in sizes:
                    for pair in pairs:
                        with self.subTest(font=os.path.basename(path), wght=wght, opsz=opsz, pair=pair):
                            (gap,), _ = shaped_gaps(self.hb, path, pair, wght, opsz)
                            self.assertGreaterEqual(gap, least)

    def test_acute_i_clears_the_next_ascender(self):
        # Czech "díl", "bílý": íl sat at -4 in Sans Black, -16 in its italic, -37 in Condensed's
        self.clear(('íl', 'íb', 'íh', 'ík', 'íř', 'íš', 'íž', 'í)', 'í]'), 12)

    @unittest.skipIf(NAME == 'sans', 'left as it is for bytes (kern.acute_fix)')
    def test_grave_i_clears_the_ascender_before_it(self):
        self.clear(('dì', 'lì'), 12)  # Italian "lì", "lunedì"

    def test_dieresis_i_clears_a_cyrillic_capital(self):
        self.clear(('Уї', 'Ўї', 'Гї', 'Ґї'), 12)  # Уї was -87 in Sans Black, -121 in Condensed's

    def test_acute_i_leaves_no_hole_at_black(self):
        # the opening follows the letters that need it, not one far-reaching neighbour (ł, ř): íl once opened to 81 of white
        for path in PATHS:
            with self.subTest(font=os.path.basename(path)):
                (il,), _ = shaped_gaps(self.hb, path, 'íl', 900)
                self.assertLess(il, 60)

    def test_regular_spacing_of_acute_i_is_kept(self):
        # the opening is for the heavy weights: at Regular íl may not read as a hole
        for path in PATHS:
            (il,), _ = shaped_gaps(self.hb, path, 'íl', 400)
            (nn,), _ = shaped_gaps(self.hb, path, 'nn', 400)
            self.assertLess(il, nn)


if __name__ == '__main__':
    unittest.main()
