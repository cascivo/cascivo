"""Round 16 kerning gates: ї, the ogonek and Condensed's dieresis clear their neighbours; accented Greek kerns as its letter.

Run for a sibling with CASCIVO_FAMILY=serif|condensed (Mono has no kerning). In Sans each part runs once kern.SANS_ROUND_16 takes it."""
import glob
import os
import unittest

import kern
from test_font import shaped_gaps

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = os.environ.get('CASCIVO_FAMILY', 'sans')
PATHS = sorted(glob.glob(os.path.join(glob.escape(os.path.join(HERE, '..', '..', f'cascivo-{NAME}', 'fonts')), '*[[]opsz,wght].ttf')))
WEIGHTS = (400, 700, 900)


def takes(part):
    return unittest.skipUnless(NAME != 'sans' or part in kern.SANS_ROUND_16, f'Sans waits for bytes: {part}')


@unittest.skipIf(NAME == 'mono', 'Mono has no kerning')
class Round16Kern(unittest.TestCase):
    def setUp(self):
        try:
            import uharfbuzz
        except ImportError:
            self.skipTest('pip install uharfbuzz')
        self.hb = uharfbuzz
        self.assertTrue(PATHS)

    def gap(self, path, text, wght, opsz=14):
        return shaped_gaps(self.hb, path, text, wght, opsz)[0][0]

    def clear(self, pairs, least=12, weights=WEIGHTS, sizes=(8, 14, 48), only=''):
        for path in PATHS:
            if only not in os.path.basename(path):
                continue
            for wght in weights:
                for opsz in sizes:
                    for pair in pairs:
                        with self.subTest(font=os.path.basename(path), wght=wght, opsz=opsz, pair=pair):
                            self.assertGreaterEqual(self.gap(path, pair, wght, opsz), least)

    @takes('yi')
    def test_yi_clears_its_neighbours(self):
        # Ukrainian "їй", "їб", "її?", "Дї": їй sat at -71 in Condensed's Black, їб at -54 in Sans's
        self.clear(('їй', 'їб', 'ї?', 'ї)', 'ї”', 'Дї', 'ґї', '“ї', '(ї', 'ЇЇ'))

    @unittest.skipIf(NAME == 'sans', 'left as it is for bytes')
    def test_latin_dieresis_i_and_the_rest_of_yi(self):
        self.clear(('їћ', 'ї]', 'ї!', 'ї’', 'ї“', 'ѓї', 'ï?', 'ï)', 'ï”', '“ï', 'ÏÏ', 'Цї', 'йї'))

    @takes('yi')
    def test_plain_yi_pairs_keep_their_spacing(self):
        # the opening is for the pairs that meet: їй opens to no hole (the Serif italic's й has no stem at the top left: 77, never kerned)
        for path in PATHS:
            with self.subTest(font=os.path.basename(path)):
                self.assertLess(self.gap(path, 'їй', 900), 80)

    @takes('ogonek')
    def test_ogonek_clears_what_descends_beside_it(self):
        self.clear(('Ą)', 'Ą]', 'Ąj', 'Ą,', 'ę)'))  # Ą) was -10 to -22 in every family

    @unittest.skipIf(NAME == 'sans', 'left as it is for bytes')
    def test_lithuanian_ogonek_clears_j(self):
        self.clear(('įj', 'ęj'))  # "įjungti"

    @takes('ogonek')
    def test_ogonek_clears_the_italic_f(self):
        self.clear(('Ąf', 'ąf', 'ęf', 'įf', 'ųf'), only='Italic')  # Ąf was -73 in Sans Italic Black

    @unittest.skipUnless(NAME == 'condensed', 'Condensed only')
    def test_condensed_dieresis_clears_f_and_the_capitals(self):
        self.clear(('fä', 'fö', 'fü', 'Tä', 'Tö', 'Tü', 'Yü', 'Fä', 'Pä', 'Τᾶ', 'Υϋ', 'Ύϋ'))  # fä was -63 at 900/8, Tü -24 at 900/14

    @takes('greek')
    def test_accented_greek_kerns_as_its_letter(self):
        for path in PATHS:
            for wght in WEIGHTS:
                for marked, plain in (('Ύα', 'Υα'), ('Ύο', 'Υο'), ('Ά”', 'Α”'), ('ΆΥ', 'ΑΥ')):
                    with self.subTest(font=os.path.basename(path), wght=wght, pair=marked):
                        self.assertAlmostEqual(self.gap(path, marked, wght), self.gap(path, plain, wght), delta=17)  # one correction step (kern._strong_fix) may part them
                with self.subTest(font=os.path.basename(path), wght=wght, pair='”ά'):
                    # the tonos may come nearer than α does, but the class's closing is there
                    self.assertLess(self.gap(path, '”ά', wght), self.gap(path, '”α', wght) + 30)

    @takes('greek')
    def test_accented_greek_does_not_collide(self):
        self.clear(('Τά', 'Τέ', 'Τή', 'Τί', 'Τό', 'Τύ', 'Τώ', 'Υά', 'Υό', 'Ύά', 'Γά', 'Γό', '’ά', '’έ', '’ή', 'Ύψ', 'Ύφ'))

    @takes('iota')
    def test_iota_with_dialytika_and_tonos_clears_an_ascender(self):
        self.clear(('ΐθ', 'ΐβ', 'ΐλ'))  # -64 in Serif's Black once ΐ's dots hang out of its advance

    @unittest.skipIf(NAME == 'sans', 'left as it is for bytes')
    def test_iota_with_dialytika_clears_its_neighbours(self):
        self.clear(('ϊθ', 'ϊβ', 'ϊλ', 'ϊ)', 'ϊ?', 'ϊ”', 'ΐ)', 'ΐ?', 'ΐ”', 'Τϊ', 'Τΐ', 'Γϊ', 'Γΐ', '(ϊ', '“ΐ'))

    @takes('f8')
    def test_f_clears_diagonal_capitals_at_caption_size(self):
        self.clear(('fV', 'fW', 'fX', 'fY'), least=6, weights=(400, 900), sizes=(8,))


if __name__ == '__main__':
    unittest.main()
