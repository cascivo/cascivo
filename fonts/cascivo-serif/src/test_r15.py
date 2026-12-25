"""Round 15 gates, Serif: heavy ⌘ ⚠, level bar ends on Г Б П Т, g's ear and Д's bar without nubs, closed beaks, & tucked into its loop."""
import io
import unittest

import freetype
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from scipy import ndimage

from test_r12 import ink, runs
from test_r13 import cases, contours, inside

ALL = (100, 200, 300, 400, 500, 600, 700, 800, 900)


def holes(a, least):
    lab, n = ndimage.label(~np.pad(a, 2))
    return sum((lab == k).sum() >= least for k in range(2, n + 1))


def slit(path, ch, wght, opsz):
    """Enclosed white of a letter as FreeType draws it at 1000 px/em, in pixels (quality.raster does not see these slivers)."""
    font = instantiateVariableFont(TTFont(path), {'wght': wght, 'opsz': opsz})
    data = io.BytesIO()
    font.save(data)
    face = freetype.Face(io.BytesIO(data.getvalue()))
    face.set_pixel_sizes(0, 1000)
    face.load_char(ch, freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_RENDER)
    b = face.glyph.bitmap
    a = np.frombuffer(bytes(b.buffer), np.uint8).reshape(b.rows, b.pitch)[:, :b.width]
    lab, n = ndimage.label(np.pad(a, 2) <= 127)
    return sum(int((lab == k).sum()) for k in range(2, n + 1))


def quads(path, ch, wght, opsz):
    return [c for c in contours(path, ch, wght, opsz) if len(c) == 4]


def xat(quad, y):
    """Leftmost x of a polygon on the line y."""
    a, b = quad, np.roll(quad, -1, 0)
    hit = (a[:, 1] - y) * (b[:, 1] - y) < 0
    return (a[hit, 0] + (y - a[hit, 1]) / (b[hit, 1] - a[hit, 1]) * (b[hit, 0] - a[hit, 0])).min()


class Round15(unittest.TestCase):
    def test_signs_carry_the_weight(self):
        # ⌘ and ⚠ took the thinned hairline: 0.29 of H's stem at Black
        for face, path, wght, opsz in cases((700, 900)):
            stem = runs(ink(path, 'H', wght, 14)[100])[0][1]
            cmd, warn = ink(path, '⌘', wght, opsz), ink(path, '⚠', wght, opsz)
            floor = runs(warn[:, int(warn.shape[1] * 0.3)])[-1][1]
            wall = min(n for _, n in runs(cmd[len(cmd) // 2]))
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertGreater(wall / stem, 0.42)
                self.assertGreater(floor / stem, 0.42)
                self.assertEqual(holes(cmd, 500), 5)  # four loops and the middle stay open
                self.assertGreater(holes(warn, 500), 0)

    def test_nothing_stands_past_the_bar_line(self):
        # Thin's arm serifs rose 16 units past their bars; the heavy italic's Cyrillic bars 5 past their serifs
        for face, path, wght, opsz in cases(ALL, (8, 14, 48)):
            top = lambda ch: max(c[:, 1].max() for c in contours(path, ch, wght, opsz))  # noqa: E731
            flat = top('I')
            for ch in 'ГБПТEF':
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(top(ch) - flat, 2)

    def test_g_ear_starts_inside_the_bowl(self):
        for face, path, wght, opsz in cases(ALL):
            cs = contours(path, 'g', wght, opsz)
            ear = next(c for c in cs if len(c) == 4)
            corner = min((p for p in ear if p[1] > ear[:, 1].max() - 8), key=lambda p: p[0])
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertTrue(any(inside(corner + (1, -1), c) for c in cs if c is not ear))

    def test_de_bar_meets_its_leg(self):
        # the bar stood out left of the leg under its top: 12 units at Regular, 39 at Black
        for face, path, wght, opsz in cases(ALL):
            for ch in 'Дд':
                four = quads(path, ch, wght, opsz)
                top = max(c[:, 1].max() for c in four)
                flat = [c for c in four if c[:, 1].max() > top - 8]
                bar = max(flat, key=lambda c: np.ptp(c[:, 0]) / np.ptp(c[:, 1]))
                leg = min((c for c in flat if c is not bar), key=lambda c: c[:, 0].min())
                under = bar[:, 1].min()
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertGreaterEqual(bar[:, 0].min(), xat(leg, under - 1) - 2)

    def test_beaks_leave_no_slit(self):
        # 100-350 pixels of white between a Thin beak's bracket and the bowl
        for face, path, wght, opsz in cases((100, 400), (8, 14, 48)):
            for ch in 'CGc':
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(slit(path, ch, wght, opsz), 3)


    def test_ampersand_bowl_ends_in_the_loop(self):
        # its end stood out right of the top loop's foot
        for face, path, wght, opsz in cases((100, 200, 300, 400)):
            cs = contours(path, '&', wght, opsz)
            loop, bowl = cs[0], cs[-1]
            end = bowl[bowl[:, 1] > loop[:, 1].min() - 30, 0].max()
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertLessEqual(end, loop[:, 0].max() + 1)


if __name__ == '__main__':
    unittest.main()
