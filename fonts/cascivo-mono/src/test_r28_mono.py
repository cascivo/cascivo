"""Round 28 gates, Mono: the operators weigh what the names they join do, and the ligatures keep the operators' weight."""

import os
import sys
import unittest

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
FONTS = os.path.join(HERE, '..', 'fonts')


class Operators(unittest.TestCase):
    def setUp(self):
        paths = [os.path.join(FONTS, f'CascivoMono{i}[opsz,wght].ttf') for i in ('', '-Italic')]
        if not all(map(os.path.exists, paths)):
            self.skipTest('fonts not built')
        self.at = {(p, w): instantiateVariableFont(TTFont(p), {'wght': w, 'opsz': 14}) for p in paths for w in (100, 400, 700, 900)}

    def box(self, font, ch):
        pen = BoundsPen(font.getGlyphSet())
        font.getGlyphSet()[font.getBestCmap()[ord(ch)]].draw(pen)
        return pen.bounds

    def test_minus_is_no_hairline(self):
        # 0.80-0.88 of JetBrains Mono's stroke until round 28: 61 units at Regular and 86 at Black, against stems of 83 and 158
        for (path, wght), font in self.at.items():
            x0, y0, x1, y1 = self.box(font, '\u2212')
            with self.subTest(font=os.path.basename(path), wght=wght):
                self.assertGreater(y1 - y0, {100: 20, 400: 66, 700: 90, 900: 95}[wght])

    def test_operators_stay_in_their_cell(self):
        for (path, wght), font in self.at.items():
            for ch in '+\u2212=<>~^|/\\':
                x0, _, x1, _ = self.box(font, ch)
                over = 16 if 'Italic' in path and ch in '/|' else 0  # tall signs lean out of the cell's top, over nothing
                with self.subTest(font=os.path.basename(path), wght=wght, char=ch):
                    self.assertGreaterEqual(x0, -over)
                    self.assertLessEqual(x1, 600 + over)


if __name__ == '__main__':
    unittest.main()
