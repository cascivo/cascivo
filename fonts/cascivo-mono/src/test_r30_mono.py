"""Round 30 gates, Mono: the signs terminal tools print are in the font, crosses are no letters, and arrows stay beside their word."""

import os
import sys
import unittest

import uharfbuzz as hb
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
FONTS = os.path.join(HERE, '..', 'fonts')
PATHS = [os.path.join(FONTS, f'CascivoMono{i}[opsz,wght].ttf') for i in ('', '-Italic')]
SIGNS = 'ℹ\ufffd⇡⇣⇕≡◎◌◐◑◒◓✦⬢⬡♥⚡␣↲▪▫◢◣◤◥▰▱⧉☰'
WEIGHTS = (100, 400, 700, 900)


class Round30(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not all(map(os.path.exists, PATHS)):
            raise unittest.SkipTest('fonts not built')
        cls.fonts = {('italic' if 'Italic' in p else 'upright'): TTFont(p) for p in PATHS}
        cls.faces = {style: hb.Face(hb.Blob.from_file_path(p)) for style, p in zip(cls.fonts, PATHS)}

    def each(self, weights=WEIGHTS, sizes=(14,)):
        """(where, style, glyph set, character map, axes) of both fonts at each weight and size."""
        return [(f'{style} {w}/{o}', style, font.getGlyphSet(location={'wght': w, 'opsz': o}), font.getBestCmap(), {'wght': w, 'opsz': o})
                for style, font in self.fonts.items() for w in weights for o in sizes]

    def shaped(self, style, axes, text, **features):
        """Glyph names of the shaped text."""
        font = hb.Font(self.faces[style])
        font.set_variations(axes)
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(font, buf, features)
        return [self.fonts[style].getGlyphOrder()[i.codepoint] for i in buf.glyph_infos]

    def box(self, gs, name):
        pen = BoundsPen(gs)
        gs[name].draw(pen)
        return pen.bounds

    def points(self, gs, name):
        pen = DecomposingRecordingPen(gs)
        gs[name].draw(pen)
        return [q for _, args in pen.value for q in args if q]

    def ink(self, gs, name):
        pen = AreaPen(gs)
        gs[name].draw(pen)
        return abs(pen.value)

    def test_signs_are_there_and_stay_in_their_cell(self):
        for style, font in self.fonts.items():
            self.assertEqual([c for c in SIGNS if ord(c) not in font.getBestCmap()], [], style)
        for where, _, gs, cmap, _ in self.each(sizes=(8, 14, 48)):
            for c in SIGNS:
                x0, y0, x1, y1 = self.box(gs, cmap[ord(c)])
                self.assertEqual(gs[cmap[ord(c)]].width, 600, c)
                self.assertTrue(0 <= x0 and x1 <= 600, f'{c} {where} {x0} {x1}')
                self.assertTrue(-300 <= y0 and y1 <= 1000, f'{c} {where}')

    def test_signs_are_one_drawing_in_both_styles(self):
        for w in WEIGHTS:
            up, it = (f.getGlyphSet(location={'wght': w, 'opsz': 14}) for f in self.fonts.values())
            maps = [f.getBestCmap() for f in self.fonts.values()]
            for c in sorted(set(SIGNS + '✗✘✖✔❯⇒⇥') - set('↲')):  # ↲ is ↵, the engine's
                for a, b in zip(self.box(up, maps[0][ord(c)]), self.box(it, maps[1][ord(c)])):
                    self.assertAlmostEqual(a, b, delta=1, msg=f'{c} {w}')

    def test_turned_signs_are_twins(self):
        for where, _, gs, cmap, _ in self.each():
            for a, b in ('◐◑', '◢◣', '◤◥'):
                (x0, y0, x1, y1), (u0, v0, u1, v1) = (self.box(gs, cmap[ord(c)]) for c in (a, b))
                for v, w in ((x0, 600 - u1), (x1, 600 - u0), (y0, v0), (y1, v1)):
                    self.assertAlmostEqual(v, w, delta=3, msg=f'{a}{b} {where}')

    def test_crosses_are_square_and_ranked(self):
        # ✗ was 400 x 624 with a letter's flat ends, X is 480 x 700: "✖ fail" read as "x fail"
        for where, _, gs, cmap, axes in self.each():
            for c in '✗✘✖':
                x0, y0, x1, y1 = self.box(gs, cmap[ord(c)])
                self.assertAlmostEqual((x1 - x0) / (y1 - y0), 1, delta=0.06, msg=f'{c} {where}')
                self.assertGreater(y0, 40, f'{c} {where}')  # off the baseline, where a letter stands
            if 400 <= axes['wght'] <= 700:
                self.assertGreater(self.ink(gs, cmap[ord('✖')]), self.ink(gs, cmap[ord('✗')]) * 1.25, where)

    def test_calt_keeps_the_hyphen_beside_the_word(self):
        # `ptr ->next`: the hyphen slid 104 units off the r
        for where, style, gs, cmap, axes in self.each():
            plain = self.box(gs, cmap[ord('-')])
            for text, i, far, near in (('->', 0, 0, 2), ('<-', 1, 2, 0)):
                b = self.box(gs, self.shaped(style, axes, text)[i])
                self.assertAlmostEqual(b[far], plain[far], delta=2, msg=f'{text} {where}')
                self.assertAlmostEqual(b[near], 575 if near else 25, delta=3, msg=f'{text} {where}')

    def test_joined_double_arrow_has_no_step(self):
        for where, style, gs, _, axes in self.each(sizes=(8, 14, 48)):
            _, bars, head = self.shaped(style, axes, '<=>', ss03=True)
            # the level ends that run under the neighbour's cell
            at = lambda n: sorted({round(y) for x, y in self.points(gs, n) if x < 0})  # noqa: E731
            self.assertEqual(len(at(bars)), 4, where)
            self.assertEqual(len(at(head)), 4, where)
            for a, b in zip(at(bars), at(head)):
                self.assertAlmostEqual(a, b, delta=1, msg=where)

    def test_i_dot_stands_clear_at_text_sizes(self):
        def gap(gs, cmap):  # from the stem's top to the lowest point over it
            top = self.box(gs, cmap[0x131])[3]
            return min(y for _, y in self.points(gs, cmap[ord('i')]) if y > top + 5) - top
        for where, _, gs, cmap, _ in self.each((400,), (8, 13, 14)):
            self.assertGreaterEqual(gap(gs, cmap), 90, where)  # 68 at opsz 14 before, 75 at 13
        for where, _, gs, cmap, _ in self.each((400,), (48,)):
            self.assertLess(gap(gs, cmap), 90, where)

    def test_warning_is_a_filled_triangle(self):
        for where, _, gs, cmap, _ in self.each():
            x0, y0, x1, y1 = self.box(gs, cmap[0x26A0])
            self.assertGreater(self.ink(gs, cmap[0x26A0]), 0.7 * (x1 - x0) * (y1 - y0) / 2, where)
            inner = [x for x, y in self.points(gs, cmap[0x26A0]) if y0 + 20 < y < y1 - 20]
            self.assertGreater(max(inner) - min(inner), 60, where)  # the cut-out ! is a pixel wide at 16 px


if __name__ == '__main__':
    unittest.main()
