"""Round 16 gates, Condensed: the dieresis and tilde are narrowed to the letters (as wide as Sans's, ï inked 478 units on a 231 advance)."""
import os
import sys
import unittest

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
TTF = os.path.join(HERE, '..', 'fonts', 'CascivoCondensed[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

LOCATIONS = [(w, o) for w in (100, 400, 700, 900) for o in (8, 14, 48)]


class Round16(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.font = TTFont(TTF)

    def boxes(self, ch, wght, opsz):
        """The glyph's contours as (x0, x1) boxes, left to right."""
        gs = self.font.getGlyphSet(location={'wght': wght, 'opsz': opsz}, normalized=False)
        pen = DecomposingRecordingPen(gs)
        gs[self.font.getBestCmap()[ord(ch)]].draw(pen)
        cs = []
        for op, pts in pen.value:
            if op == 'moveTo':
                cs.append([])
            cs[-1].extend(x for x, _ in pts)
        return sorted((min(c), max(c)) for c in cs)

    def test_dieresis_is_narrower_than_sans(self):
        # Sans's ink: 298 at 400, 460 at 900
        for wght, most in ((400, 285), (700, 345), (900, 395)):
            with self.subTest(wght=wght):
                (a0, _), (_, b1) = self.boxes('\u00a8', wght, 14)
                self.assertLessEqual(b1 - a0, most)

    def test_dots_stay_apart(self):
        for wght, opsz in LOCATIONS:
            with self.subTest(wght=wght, opsz=opsz):
                (_, a1), (b0, _) = self.boxes('\u00a8', wght, opsz)
                self.assertGreaterEqual(b0 - a1, 50)

    def test_dots_are_not_weaker_than_the_i_dot(self):
        for opsz in (8, 14, 48):
            with self.subTest(opsz=opsz):
                (a0, a1), _ = self.boxes('\u00a8', 400, opsz)
                i0, i1 = self.boxes('\u02d9', 400, opsz)[0]
                self.assertGreaterEqual(a1 - a0, 0.9 * (i1 - i0))

    def test_tilde_is_narrower_than_sans(self):
        # Sans's ink: 337 at 400, 406 at 900
        for wght, most in ((400, 315), (900, 375)):
            with self.subTest(wght=wght):
                box = self.boxes('\u02dc', wght, 14)
                self.assertLessEqual(box[-1][1] - box[0][0], most)

    def test_neighbours_clear_at_black(self):
        # they touched with the wide dots (-12, -24, -34 units)
        try:
            import uharfbuzz
        except ImportError:
            self.skipTest('pip install uharfbuzz')
        from test_font import shaped_gaps

        for pair in ('f\u00e4', 'T\u00fc', '\u0457\u201d'):
            with self.subTest(pair=pair):
                self.assertGreater(shaped_gaps(uharfbuzz, TTF, pair, 900)[0][0], 0)

    def test_bold_stays_on_the_regular_black_line(self):
        width = {w: self.boxes('\u00a8', w, 14) for w in (400, 700, 900)}
        ink = {w: b[-1][1] - b[0][0] for w, b in width.items()}
        step = (ink[900] - ink[400]) / 5
        self.assertLessEqual(abs(ink[700] - ink[400] - 3 * step), 12)


if __name__ == '__main__':
    unittest.main()
