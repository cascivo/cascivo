"""Round 17 kerning gates: Condensed's accents and f, and Serif's ogonek before p and g, keep clear.

Run for a sibling with CASCIVO_FAMILY=serif|condensed (Sans's kerning is not part of this round)."""
import glob
import os
import unittest

from test_font import shaped_gaps

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = os.environ.get('CASCIVO_FAMILY', 'sans')
PATHS = sorted(glob.glob(os.path.join(glob.escape(os.path.join(HERE, '..', '..', f'cascivo-{NAME}', 'fonts')), '*[[]opsz,wght].ttf')))
WEIGHTS = (100, 400, 500, 700, 900)


class Round17Kern(unittest.TestCase):
    def setUp(self):
        try:
            import uharfbuzz
        except ImportError:
            self.skipTest('pip install uharfbuzz')
        self.hb = uharfbuzz
        self.assertTrue(PATHS)

    def gap(self, path, text, wght, opsz):
        return shaped_gaps(self.hb, path, text, wght, opsz)[0][0]

    def clear(self, pairs, least=10):
        for path in PATHS:
            for wght in WEIGHTS:
                for opsz in (8, 14, 48):
                    for pair in pairs:
                        with self.subTest(font=os.path.basename(path), wght=wght, opsz=opsz, pair=pair):
                            self.assertGreaterEqual(self.gap(path, pair, wght, opsz), least)

    @unittest.skipUnless(NAME == 'condensed', 'Condensed only')
    def test_condensed_accents_clear_their_neighbours(self):
        self.clear(('Tř', 'ři', 'íj', '’î', "'î"))  # Czech and French: íj was -34, Tř -47

    @unittest.skipUnless(NAME == 'condensed', 'Condensed only')
    def test_condensed_f_clears_i_and_the_closing_brackets(self):
        self.clear(('fi', 'f)', 'f]'))  # met at opsz 8: f) -17

    @unittest.skipUnless(NAME == 'serif', 'Serif only')
    def test_serif_ogonek_clears_p_and_g(self):
        self.clear(('ąp', 'ąg', 'ęp', 'ęg', 'įp', 'įg', 'ųp', 'ųg'))  # Polish "ęp", "ąg": -34 in the italic

    @unittest.skipUnless(NAME in ('serif', 'condensed'), 'the opened pairs are theirs')
    def test_opened_pairs_leave_no_hole(self):
        pairs = ('Tř', 'ři', 'íj', 'fi') if NAME == 'condensed' else ('ąp', 'ęg')
        for path in PATHS:
            for pair in pairs:
                with self.subTest(font=os.path.basename(path), pair=pair):
                    # since round 20's ogonek some of them need no opening: then the letters' own distance
                    plain = self.gap(path, pair.replace('ą', 'a').replace('ę', 'e'), 900, 14) if NAME == 'serif' else 0
                    self.assertLess(self.gap(path, pair, 900, 14), max(60, plain + 1))


if __name__ == '__main__':
    unittest.main()
