"""Round 24 gates: Cascivo Condensed Italic, on its own and beside the upright."""
import os
import sys
import unittest

import numpy as np
import uharfbuzz
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')
UPRIGHT = os.path.join(FONTS, 'CascivoCondensed[opsz,wght].ttf')
ITALIC = os.path.join(FONTS, 'CascivoCondensed-Italic[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

from test_font import shaped_gaps  # noqa: E402
from test_r11_shapes import holes, ink  # noqa: E402

TEXT = 'Quarterly revenue grew by billing upgrades. Reviewers can approve, reject or request changes; every decision is logged.'


def width(path, text, wght, opsz):
    font = uharfbuzz.Font(uharfbuzz.Face(uharfbuzz.Blob.from_file_path(path)))
    font.set_variations({'wght': wght, 'opsz': opsz})
    buf = uharfbuzz.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    uharfbuzz.shape(font, buf)
    return sum(p.x_advance for p in buf.glyph_positions)


class CondensedItalic(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.up, cls.it = TTFont(UPRIGHT), TTFont(ITALIC)

    def white(self, text, wght, opsz):
        """The least white between any two neighbours of the string."""
        return min(shaped_gaps(uharfbuzz, ITALIC, text, wght, opsz)[0])

    def test_is_the_uprights_italic(self):
        self.assertEqual(self.it['post'].italicAngle, -10)
        self.assertTrue(self.it['OS/2'].fsSelection & 1)
        self.assertTrue(self.it['head'].macStyle & 2)
        self.assertEqual(self.it['name'].getDebugName(1), self.up['name'].getDebugName(1))
        self.assertEqual((self.up['name'].getDebugName(2), self.it['name'].getDebugName(2)), ('Regular', 'Italic'))
        self.assertEqual([(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in self.it['fvar'].axes],
                         [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in self.up['fvar'].axes])

    def test_same_characters_and_line_box(self):
        self.assertEqual(set(self.it.getBestCmap()), set(self.up.getBestCmap()))
        for table, fields in (('hhea', ('ascent', 'descent', 'lineGap')),
                              ('OS/2', ('sTypoAscender', 'sTypoDescender', 'sTypoLineGap', 'usWinAscent', 'usWinDescent', 'sxHeight', 'sCapHeight'))):
            for f in fields:
                self.assertEqual(getattr(self.it[table], f), getattr(self.up[table], f), f)

    def test_drawn_not_slanted(self):
        # the italic's own letters: the f and the ß go below the line, the a has one storey
        for ch in 'fß':
            f = instantiateVariableFont(TTFont(ITALIC), {'wght': 400, 'opsz': 14})
            gs = f.getGlyphSet()
            pen = BoundsPen(gs)
            gs[f.getBestCmap()[ord(ch)]].draw(pen)
            self.assertLess(pen.bounds[1], -150, ch)

    def test_a_line_keeps_its_length(self):
        # an italic word in upright text moves nothing: within 2% at the text weights
        for wght in (400, 700):
            for opsz in (8, 14, 48):
                r = width(ITALIC, TEXT, wght, opsz) / width(UPRIGHT, TEXT, wght, opsz)
                self.assertLess(abs(r - 1), 0.02, (wght, opsz))

    def test_black_letters_stand_apart(self):
        # with the upright's sidebearings: ro 4, rd 6, ra rc rg rq 8, iT jT 8, EX 4, EA 6, XI 8 units at opsz 48
        for pair in ('ro', 'rd', 'ra', 'rc', 'rg', 'rq', 're', 'iT', 'jT', 'Ti', 'to', 'fs', 'fd', 'EX', 'EA', 'tA', 'tX', 'VI', 'WI'):
            for opsz in (14, 48):
                self.assertGreaterEqual(self.white(pair, 900, opsz), 10, (pair, opsz))

    def test_signs_stand_clear(self):
        # /T -4, &f -2, X\ 2 at 900 / opsz 48; &– -8, \_ -4, _f 0 at opsz 14; f\ -30 at opsz 8
        for pair in ('/T', '/W', '/Y', 'X\\', 'V\\', 'W\\', 'Y\\', '\\f', '_f', '*f', '&f', '\\_', '&–', '&—', 'f\\', 'f}', 'f?', '~-', '&-'):
            for wght, opsz in ((700, 14), (700, 48), (900, 8), (900, 14), (900, 48)):
                self.assertGreaterEqual(self.white(pair, wght, opsz), 7, (pair, wght, opsz))

    def test_accents_clear_the_next_letter(self):
        for pair in ('íl', 'lì', 'Τᾶ', 'Γᾶ', 'ďa', 'ľa', 'ľk', 'ťa', 'ťu', 'ři', 'řa', 'čí', 'її', 'їй', 'їх', 'fi', 'fü', 'Tü', 'άλ', 'ίλ', 'ϊό', 'ąc', 'ęt'):
            for wght, opsz in ((400, 14), (700, 14), (700, 48), (900, 14), (900, 48)):
                self.assertGreaterEqual(self.white(pair, wght, opsz), 7, (pair, wght, opsz))

    def test_counters_stay_open_at_black(self):
        for opsz in (8, 14, 48):
            for ch in 'aeogbdpq690&ABDPRQðþæœ' + 'абвдеорфюяъыь' + 'ΑΒΔΘΟΡΦαβδθορσφ':
                self.assertGreaterEqual(len(holes(ink(ITALIC, ch, 900, opsz))), 1, (ch, opsz))

    def test_bars_level_with_the_stems(self):
        # the slanted pen drew them thicker: at Bold and Black they stood 2 units over the stems and under the baseline (ẞ 3)
        for wght in (400, 700, 900):
            for opsz in (14, 48):
                f = instantiateVariableFont(TTFont(ITALIC), {'wght': wght, 'opsz': opsz})
                gs = f.getGlyphSet()
                for ch in 'BDEFLPRTZ\u1e9e':
                    pen = BoundsPen(gs)
                    gs[f.getBestCmap()[ord(ch)]].draw(pen)
                    self.assertGreaterEqual(pen.bounds[1], -1, (ch, wght, opsz))
                    self.assertLessEqual(pen.bounds[3], 701, (ch, wght, opsz))

    def test_capital_sharp_s_has_no_spur(self):
        # the diagonal's end stood up to 5 units out past the bar it hangs from
        for wght in (100, 400, 700, 900):
            f = instantiateVariableFont(TTFont(ITALIC), {'wght': wght, 'opsz': 14})
            xy, ends, _ = f['glyf'][f.getBestCmap()[0x1E9E]].getCoordinates(f['glyf'])
            bar, diagonal = xy[:ends[0] + 1], xy[ends[0] + 1:ends[1] + 1]
            self.assertLessEqual(max(x for x, _ in diagonal), max(x for x, _ in bar) + 1, wght)

    def test_backslash_leans_back(self):
        # the slant undid its lean: Regular's stood almost upright, a second |, and Black's leaned 25 units forward
        for wght in (400, 700, 900):
            m = ink(ITALIC, '\\', wght)
            top, foot = (np.nonzero(m[y])[0].mean() for y in (5, -6))
            self.assertGreaterEqual(foot - top, 45, wght)

    def test_woff2_budget(self):
        self.assertLess(os.path.getsize(ITALIC.replace('.ttf', '.woff2')), 110_000)
        self.assertLess(os.path.getsize(os.path.join(FONTS, 'CascivoCondensed-Italic-Latin[opsz,wght].woff2')), 45_000)


if __name__ == '__main__':
    unittest.main()
