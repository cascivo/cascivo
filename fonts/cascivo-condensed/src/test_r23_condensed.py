"""Round 23 gates, Condensed: the dots of … and •, and the raised signs ™ ª º, stay lighter than the text they follow."""
import os
import sys
import unittest

from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
TTF = os.path.join(HERE, '..', 'fonts', 'CascivoCondensed[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

from test_r11_shapes import ink, runs  # noqa: E402

WEIGHTS = (100, 250, 400, 550, 700, 800, 900)
SIZES = (8, 14, 48)


def box(m):
    """Width and height of the ink."""
    return int(m.any(0).sum()), int(m.any(1).sum())


class Round23(unittest.TestCase):
    def each(self, weights=WEIGHTS):
        for wght in weights:
            for opsz in SIZES:
                yield f'{wght} opsz {opsz}', lambda ch, w=wght, o=opsz: ink(TTF, ch, w, o)

    def test_ellipsis_dots_are_no_larger_than_the_full_stop(self):
        # 124 units against the full stop's 114 at Regular, and 0.29 of a dot between them at Black
        for at, of in self.each():
            dots = runs(of('\u2026').any(0))
            self.assertEqual(len(dots), 3, at)
            size = dots[0][1] - dots[0][0]
            self.assertLessEqual(size, box(of('.'))[0] + 1, at)
            self.assertGreaterEqual(dots[1][0] - dots[0][1], size * 0.34, at)

    def test_bullet_is_capped(self):
        # 278, 332 and 372 units at Regular, Bold and Black; Roboto Condensed's 200, 230 and 247
        for at, of in self.each((400, 550, 700, 800, 900)):
            self.assertLessEqual(box(of('\u2022'))[0], 305, at)
        for at, of in self.each():  # and still a bullet, not a middle dot
            self.assertGreaterEqual(box(of('\u2022'))[0], box(of('\u00b7'))[0] * 1.6, at)

    def test_raised_signs_are_light_when_heavy(self):
        # their ink against the figure 5's; Roboto Condensed's at 700 and 900: 0.39, and 0.39 to 0.34
        for at, of in self.each((700, 800, 900)):
            five = of('5').sum()
            self.assertLessEqual(of('\u2122').sum() / five, 0.48, at)
            for ch in '\u00aa\u00ba':
                self.assertLessEqual(of(ch).sum() / five, 0.43 if at.endswith(' 8') else 0.41, at)  # Caption is heavier at 700

    def test_trademark_is_a_small_sign(self):
        # half the capitals' height at every weight; Roboto Condensed's is 0.37
        for at, of in self.each():
            self.assertLessEqual(box(of('\u2122'))[1], box(of('H'))[1] * 0.44, at)

    def test_raised_signs_keep_their_advance_at_bold(self):
        # Bold's master is composed a second time, and took the engine's advance for \u2122 back: 625 units between 536 and 535
        from fontTools.varLib.instancer import instantiateVariableFont

        adv = {}
        for wght in (400, 700, 900):
            f = instantiateVariableFont(TTFont(TTF), {'wght': wght, 'opsz': 14})
            adv[wght] = [f['hmtx'][f.getBestCmap()[ord(ch)]][0] for ch in '\u2122\u00aa\u00ba']
        for reg, bold, black in zip(adv[400], adv[700], adv[900]):
            self.assertLessEqual(min(reg, black) - 2, bold)
            self.assertLessEqual(bold, max(reg, black) + 2)


if __name__ == '__main__':
    unittest.main()
