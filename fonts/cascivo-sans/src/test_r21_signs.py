"""Round 21 (signs): ₩ and ₺ stay open when heavy, the arms of ¤ grow into its ring, and → ← ↑ ↓ are nearer the size and weight of the
figures beside them. Every family that is built; Sans while glyphs.SANS_ROUND_21 is on."""

import unittest

import glyphs as GL
from test_r11_shapes import SIZES, ink, runs
from test_r13_marks import freetype, hb
from test_r14_characters import WEIGHTS
from test_r16_signs import box, holes
from test_r18_engine import built

WON_HOLE = 80  # units²: Condensed's smallest, at 900 and opsz 8; one unit of white closed it at 700 before
WON_HOLES = 400  # and its two others
ARROW_INK = 0.44  # Regular's against the 5's (0.38-0.45 before in Serif and Condensed); Black's is held by ↔, whose two heads would meet


def fonts():
    return {k: p for k, p in built().items() if GL.SANS_ROUND_21 or not k.startswith('Sans')}


@unittest.skipIf(hb is None or not fonts(), 'fonts not built, or pip install uharfbuzz freetype-py')
class Signs(unittest.TestCase):
    def each(self, chars, wghts=WEIGHTS):
        for kind, path in fonts().items():
            for wght in wghts:
                for opsz in SIZES:
                    for c in chars:
                        yield {'font': kind, 'sign': c, 'wght': wght, 'opsz': opsz}, path, c, wght, opsz

    def test_won_keeps_its_three_whites(self):
        for case, path, c, wght, opsz in self.each('₩'):
            with self.subTest(**case):
                whites = [a for a in holes(ink(path, c, wght, opsz)) if a >= WON_HOLE]
                self.assertEqual(len(whites), 3)
                self.assertGreaterEqual(whites[1], WON_HOLES)

    def test_lira_bar_stands_clear_of_its_bowl(self):
        # Black's lower bar ran into the tip of the bowl and closed it
        for case, path, c, wght, opsz in self.each('₺'):
            with self.subTest(**case):
                self.assertEqual(holes(ink(path, c, wght, opsz)), [])

    def test_currency_arms_grow_out_of_the_ring(self):
        # their square ends left slivers against the round
        for case, path, c, wght, opsz in self.each('¤'):
            with self.subTest(**case):
                self.assertEqual(len(holes(ink(path, c, wght, opsz))), 1)

    def test_arrows_weigh_more(self):
        for case, path, c, wght, opsz in self.each('→←↑↓', (400,)):
            with self.subTest(**case):
                self.assertGreaterEqual(ink(path, c, wght, opsz).sum() / ink(path, '5', wght, opsz).sum(), ARROW_INK)

    def test_double_arrow_shows_its_shaft(self):
        # larger heads must leave white over and under the middle of ↔
        for case, path, c, wght, opsz in self.each('↔', (400, 700, 900)):
            if 'Italic' in case['font']:
                continue  # slanted, its middle column crosses an arm
            with self.subTest(**case):
                m = ink(path, c, wght, opsz)
                mid = m[:, m.shape[1] // 2]
                self.assertEqual(len(runs(mid)), 1)
                self.assertLess(mid.sum(), m.shape[0] * 0.4)

    def test_arrow_heads_stay_open(self):
        # a heavier pen must not close the head on the shaft: the white between an arm and the shaft, where it is widest
        for case, path, c, wght, opsz in self.each('→'):
            with self.subTest(**case):
                cols = [r for r in map(runs, ink(path, c, wght, opsz).T) if len(r) == 3]
                self.assertGreaterEqual(max((r[1][0] - r[0][1] for r in cols), default=0), 60)

    def test_signs_stay_in_their_advance(self):
        for case, path, c, wght, opsz in self.each('₩₺¤→←'):
            with self.subTest(**case):
                adv, left, right = box(path, c, wght, opsz)
                lean = 80 if 'Italic' in case['font'] else 0  # its head leans out, as the figures' do
                self.assertGreaterEqual(left, -lean)
                self.assertLessEqual(right, adv + lean)


if __name__ == '__main__':
    unittest.main()
