"""Round 16 (symbols): the tips of ≤ ≥, the V of ✓, the lean of the italic backslash, the white in > < and the end of &'s bowl. The
family is CASCIVO_FAMILY's, upright and italic where it has one; the fonts are read as built."""

import os
import unittest

import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from scipy import ndimage as ndi

import family
import glyphs as GL
from test_r11_shapes import ALL, dip, ink, row

NAME = family.NAME.title()
FACES = {k: ALL[k] for k in (NAME, f'{NAME} Italic') if k in ALL and os.path.exists(ALL[k])}
UPRIGHT = {k: p for k, p in FACES.items() if 'Italic' not in k}


class Flat(BasePen):
    """Every contour as points along it."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.contours = []

    def _moveTo(self, pt):
        self.contours.append([pt])

    def _lineTo(self, pt):
        self.contours[-1].append(pt)

    def _qCurveToOne(self, b, c):
        a = np.array(self._getCurrentPoint())
        for t in np.linspace(0, 1, 9)[1:]:
            self.contours[-1].append(tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * np.array(b) + t * t * np.array(c)))


def draw(path, ch, wght, opsz, pen_type):
    font = TTFont(path)
    glyphs = font.getGlyphSet(location={'wght': wght, 'opsz': opsz})
    name = font.getBestCmap()[ord(ch)]
    pen = pen_type(glyphs)
    glyphs[name].draw(pen)
    return pen, glyphs[name].width


def topmost(m):
    """The piece of ink that reaches the top: a relation's chevron without its bar."""
    labels, _ = ndi.label(m, np.ones((3, 3)))
    n = labels[0][labels[0] > 0][0]
    box = ndi.find_objects(labels)[n - 1]
    return labels[box] == n


@unittest.skipUnless(FACES, 'fonts not built')
@unittest.skipUnless(GL.R16, "round 16's shapes are off in Sans")
class Symbols(unittest.TestCase):
    @unittest.skipIf(family.NAME == 'mono', 'Mono draws its own')
    def test_relation_tips_are_flat(self):
        for face, path in FACES.items():
            for wght in (100, 400, 700, 900):
                for ch, turn in (('≤', 1), ('≥', -1)):
                    with self.subTest(face=face, ch=ch, wght=wght):
                        # the left profile of ≤, the right one of ≥
                        self.assertLessEqual(dip(topmost(ink(path, ch, wght))[:, ::turn].T), 3)

    def test_check_stays_open(self):
        for face, path in FACES.items():
            for wght, least in ((400, 200), (700, 110), (900, 90)):
                with self.subTest(face=face, wght=wght):
                    self.assertGreaterEqual(dip(ink(path, '✓', wght)), least)

    def test_italic_backslash_leans_back(self):
        for face, path in FACES.items():
            if 'Italic' not in face:
                continue
            for wght in (400, 700, 900):
                m = ink(path, '\\', wght)
                top = draw(path, '\\', wght, 14, BoundsPen)[0].bounds[3]
                high, low = (np.mean(row(m, 1 - (top - y) / m.shape[0])[0]) for y in (650, 50))
                with self.subTest(face=face, wght=wght):
                    self.assertLessEqual(high - low, -50)

    def test_greater_less_do_not_close_to_an_x(self):
        for face, path in UPRIGHT.items():
            for opsz, least in ((14, 25), (48, 15)):
                gt, advance = draw(path, '>', 900, opsz, BoundsPen)
                lt = draw(path, '<', 900, opsz, BoundsPen)[0]
                with self.subTest(face=face, opsz=opsz):
                    self.assertGreaterEqual(advance - gt.bounds[2] + lt.bounds[0], least)

    @unittest.skipIf(family.NAME == 'serif', 'Serif tucks its own (test_r15)')
    def test_ampersand_bowl_ends_in_the_loop(self):
        for face, path in FACES.items():
            for wght in (100, 200, 300, 400):
                for opsz in (8, 14, 48):
                    cs = [np.array(c) for c in draw(path, '&', wght, opsz, Flat)[0].contours]
                    loop, bowl = cs[0], cs[-1]
                    slant = 0.17633 if 'Italic' in face else 0.0
                    up = lambda c: c[:, 0] - c[:, 1] * slant  # noqa: E731
                    end = up(bowl)[bowl[:, 1] > loop[:, 1].min() - 30].max()
                    with self.subTest(face=face, wght=wght, opsz=opsz):
                        self.assertLessEqual(end, up(loop).max() + 1)


if __name__ == '__main__':
    unittest.main()
