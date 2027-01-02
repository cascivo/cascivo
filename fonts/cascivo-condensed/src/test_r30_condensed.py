"""Round 30 gates, Condensed: the curly quotes are narrow and no heavier than the letters, text closes around them, and the i keeps its dot apart."""
import io
import os
import sys
import unittest

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')
STYLES = {'upright': os.path.join(FONTS, 'CascivoCondensed[opsz,wght].ttf'), 'italic': os.path.join(FONTS, 'CascivoCondensed-Italic[opsz,wght].ttf')}
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

from test_r11_shapes import ink, runs  # noqa: E402

_CACHE = {}


class Face:
    def __init__(self, style, wght, opsz=14):
        import uharfbuzz as hb

        self.hb = hb
        f = instantiateVariableFont(TTFont(STYLES[style]), {'wght': wght, 'opsz': opsz})
        b = io.BytesIO()
        f.save(b)
        self.font, self.gs, self.order = hb.Font(hb.Face(b.getvalue())), f.getGlyphSet(), f.getGlyphOrder()

    def shape(self, text):
        """([(x0, y0, x1, y1) of each glyph's ink], advance)."""
        buf = self.hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        self.hb.shape(self.font, buf, {'liga': False})
        x, out = 0, []
        for i, at in zip(buf.glyph_infos, buf.glyph_positions):
            pen = BoundsPen(self.gs)
            self.gs[self.order[i.codepoint]].draw(pen)
            x0, y0, x1, y1 = pen.bounds or (0, 0, 0, 0)
            out.append((x + x0, y0, x + x1, y1))
            x += at.x_advance
        return out, x

    def advance(self, text):
        return self.shape(text)[1]

    def white(self, pair):
        (a, b), _ = self.shape(pair)
        return b[0] - a[2]

    def kern(self, pair):
        return self.advance(pair) - sum(self.advance(c) for c in pair)


def face(*at):
    if at not in _CACHE:
        _CACHE[at] = Face(*at)
    return _CACHE[at]


class Round30(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            import uharfbuzz  # noqa: F401
        except ImportError:
            raise unittest.SkipTest('pip install uharfbuzz')

    def test_apostrophe_is_narrow(self):
        # 250, 284 and 308 units; Roboto Condensed's 194, 224 and 237
        for wght, most in ((400, 205), (700, 235), (900, 255)):
            for style in STYLES:
                self.assertLessEqual(face(style, wght).advance('\u2019'), most, (style, wght))

    def test_double_quotes_are_narrow(self):
        # 551 units at Black, Roboto Condensed's 407; each pair keeps white between its marks
        for wght, most in ((400, 355), (700, 410), (900, 450)):
            for ch in '\u201c\u201d\u201e':
                for style in STYLES:
                    self.assertLessEqual(face(style, wght).advance(ch), most, (style, wght, ch))
                    for opsz in (8, 14, 48):  # row by row, as the italic's marks lean over each other's columns
                        rows = [runs(r) for r in ink(STYLES[style], ch, wght, opsz)]
                        white = [r[1][0] - r[0][1] for r in rows if len(r) == 2]
                        self.assertGreater(len(white), len(rows) * 0.9, (style, wght, opsz, ch))
                        self.assertGreaterEqual(min(white), 20, (style, wght, opsz, ch))

    def test_quotes_are_no_heavier_than_the_stem(self):
        # the apostrophe's head over the l's stem: 1.13 at Bold, 1.10 at Black (Roboto Condensed's 0.79 and 0.73)
        for wght in (700, 900):
            head, stem = (min(int(r.sum()) for r in m[m.any(1)][20:60]) for m in (ink(STYLES['upright'], c, wght, 14) for c in '\u2019h'))
            self.assertLessEqual(head / stem, 1.0, wght)

    def test_parentheses_are_lighter_than_the_stem_at_black(self):
        # the ( halfway up over the h's stem: 0.94 at Black (Roboto Condensed's 0.79)
        paren, stem = ink(STYLES['upright'], '(', 900, 14), ink(STYLES['upright'], 'h', 900, 14)
        self.assertLessEqual(int(paren[len(paren) // 2].sum()) / int(stem[40].sum()), 0.84)

    def test_closing_quotes_sit_over_points(self):
        for style in STYLES:
            for wght in (100, 400, 700, 900):
                for a in ',.\u2026':
                    for b in '\u2019\u201d\'"':
                        self.assertLessEqual(face(style, wght).kern(a + b), -50, (style, wght, a + b))

    def test_apostrophes_close_up_and_keep_clear(self):
        # \u2019s stood 80 units apart at Regular (Roboto Condensed's 36), \u2019a 8 (73)
        for wght, lo, hi in ((400, 20, 62), (700, 18, 60), (900, 12, 60)):
            for b in 'sadceo':
                self.assertTrue(lo <= face('upright', wght).white('\u2019' + b) <= hi, (wght, b, face('upright', wght).white('\u2019' + b)))
            for a in 'nmh':
                self.assertLessEqual(face('upright', wght).white(a + '\u2019'), 70, (wght, a))

    def test_its_is_no_wider_than_its_letters_ask(self):
        # "it\u2019s" over "its": 250 to 308 units more, now the apostrophe and its kerning
        for style in STYLES:
            for wght, most in ((400, 185), (900, 225)):
                f = face(style, wght)
                self.assertLessEqual(f.advance('it\u2019s') - f.advance('its'), most, (style, wght))

    def test_italic_quotes_stand_where_the_upright_ones_do(self):
        # a turned quote takes the slant of its new place once (the engine's apply_slant): with it twice, “ leaned back over the letter before
        for wght in (400, 900):
            f = face('italic', wght)
            (o, c), adv = f.shape('\u2018')[0] + f.shape('\u2019')[0], f.advance('\u2019')
            self.assertLessEqual(abs(o[0] + o[2] - c[0] - c[2]) / 2, adv * 0.06, wght)

    def test_i_dot_stands_off_the_stem(self):
        # 68 units of white at Regular, Roboto Condensed's 89; below 16 px it closed
        for style in STYLES:
            for opsz in (8, 14, 48):
                for ch in 'ij':
                    a, b = runs(ink(STYLES[style], ch, 400, opsz).any(1))[:2]
                    self.assertGreaterEqual(b[0] - a[1], 84, (style, opsz, ch))
                    self.assertLessEqual(b[0] - a[1], 125, (style, opsz, ch))  # once: the italic's, composed after the upright's, rose further


if __name__ == '__main__':
    unittest.main()
