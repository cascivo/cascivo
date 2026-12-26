"""Round 21 (scripts): з ε ξ, and Sans's м, weigh at 700-900 what the figures beside them do; they had 0.66-0.92 of the ink Inter and
JetBrains Mono give them. Every family that is built."""

import unittest

from test_r11_shapes import ink, stem
from test_r12_cyrgreek import pocket_edges, upright
from test_r18_engine import built

HEAVY = (700, 800, 900)
# The least ink of a letter, as a share of the figure 5's (the reference at 900: з 0.64, ε 0.67, ξ 0.90, м 1.22; Mono's 0.78, 0.78, 1.02)
LEAST = {
    'Sans': {'з': 0.58, 'ε': 0.58, 'ξ': 0.84, 'м': 1.15},
    'Mono': {'з': 0.64, 'ε': 0.64, 'ξ': 0.85},
    'Serif': {'з': 0.51, 'ε': 0.54, 'ξ': 0.79},  # its contrast is higher: thin flats and a thinner pen in small bowls
    'Condensed': {'з': 0.62, 'ε': 0.62, 'ξ': 0.87},
}
POCKET = 0.25  # of a stem: the least height of the white between two bars of з


@unittest.skipUnless(built(), 'fonts not built')
class Scripts(unittest.TestCase):
    def each(self):
        for kind, path in built().items():
            for wght in HEAVY:
                yield kind, path, wght

    def test_letters_keep_up_with_the_figures(self):
        for kind, path, wght in self.each():
            five = ink(path, '5', wght).sum()
            for ch, least in LEAST[kind.split()[0]].items():
                with self.subTest(font=kind, wght=wght, ch=ch):
                    self.assertGreaterEqual(ink(path, ch, wght).sum() / five, least)

    def test_ze_stays_open(self):
        # The weight must not come out of the white: both pockets of з stay apart
        for kind, path, wght in self.each():
            with self.subTest(font=kind, wght=wght):
                m = upright(ink(path, 'з', wght), path)
                pockets = [len(e) / 0.8 for e in pocket_edges(m, round(m.shape[1] * 0.42))]  # it reads the middle 80%
                self.assertEqual(len(pockets), 2)
                self.assertGreaterEqual(min(pockets) / stem(path, wght), POCKET)


if __name__ == '__main__':
    unittest.main()
