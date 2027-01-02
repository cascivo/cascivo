"""Round 30: the bold Ł and $, the joins of 4 5 Z z and ẞ, Cyrillic м, composites without hints and the desktop files' STAT names.
Run for a sibling with CASCIVO_FAMILY. Reference numbers (Inter at the same weight) were read once, 2027-01."""

import functools
import glob
import os
import unittest

import pathops
from fontTools.misc.bezierTools import quadraticPointAtT
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.basePen import decomposeQuadraticSegment
from fontTools.pens.perimeterPen import PerimeterPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import ROUND_XY_TO_GRID
from fontTools.varLib.instancer import instantiateVariableFont

from build import DIST, PS

FAMILY = os.environ.get('CASCIVO_FAMILY') or 'sans'
FILES = [p for p in (os.path.join(DIST, f'{PS}{s}[opsz,wght].ttf') for s in ('', '-Italic')) if os.path.exists(p)]
WEIGHTS = (400, 500, 600, 700, 800, 900)


@functools.lru_cache(maxsize=None)
def at(path, wght):
    return instantiateVariableFont(TTFont(path), {'wght': wght, 'opsz': 14})


@functools.lru_cache(maxsize=None)
def outline(path, wght, ch):
    font = at(path, wght)
    gs, out = font.getGlyphSet(), pathops.Path()
    gs[font.getBestCmap()[ord(ch)]].draw(out.getPen(glyphSet=gs))
    out.simplify()
    return out


def polygons(path):
    polys = []
    for op, pts in path.segments:
        if op == 'moveTo':
            polys.append([pts[0]])
        elif op == 'lineTo':
            polys[-1].append(pts[0])
        elif op == 'qCurveTo':
            for c, e in decomposeQuadraticSegment(pts):
                a = polys[-1][-1]
                polys[-1] += [quadraticPointAtT(a, c, e, i / 8) for i in range(1, 9)]
    return polys


def runs(path, y):
    """The ink on a scanline, as (left, right) pairs."""
    xs = []
    for poly in polygons(path):
        for (xa, ya), (xb, yb) in zip(poly, poly[1:] + poly[:1]):
            if (ya <= y < yb) or (yb <= y < ya):
                xs.append(xa + (y - ya) * (xb - xa) / (yb - ya))
    xs.sort()
    return list(zip(xs[::2], xs[1::2]))


def stroke(path):
    area, perimeter = AreaPen(), PerimeterPen()
    path.draw(area)
    path.draw(perimeter)
    return abs(area.value) / (perimeter.value / 2)


def cases(weights=WEIGHTS):
    return [(path, w, f'{os.path.basename(path)} {w}') for path in FILES for w in weights]


@unittest.skipUnless(FILES, 'fonts not built')
class Shapes(unittest.TestCase):
    def test_capital_lslash_crosses_its_stem(self):
        # the stem's left edge under the bar, and the furthest left the bar reaches past it (Inter's 42-55)
        for path, w, case in cases():
            with self.subTest(case):
                glyph = outline(path, w, 'Ł')
                lean = 0.0 if 'Italic' not in path else 0.1763  # tan 10 degrees
                upright = [(y, runs(glyph, y)[0][0] - y * lean) for y in range(100, 560, 4)]
                stem = upright[0][1]
                self.assertGreater(stem - min(x for _, x in upright), 30 if FAMILY != 'mono' else 20)

    @unittest.skipUnless(FAMILY == 'sans', 'the siblings have values of their own')
    def test_dollar_weighs_what_its_figures_do(self):
        for path, w, case in cases((600, 700, 800, 900)):
            with self.subTest(case):
                self.assertGreater(stroke(outline(path, w, '$')) / stroke(outline(path, w, '5')), 0.93)  # 0.88-0.91 before; Inter's 1.00-1.05
                x0, x1 = runs(outline(path, w, '$'), outline(path, w, '$').bounds[3] - 20)[0]
                self.assertGreater(x1 - x0, 62)  # the bar: 58 before

    def test_diagonals_run_into_their_bars(self):
        # Z z 4: the left edge where the diagonal meets the baseline bar (23-25 units at Regular, 20 in the 4)
        if FAMILY == 'serif':
            self.skipTest('its bars end in serifs, and its 4 is its own')
        for path, w, case in cases():
            with self.subTest(case):
                for ch in 'Zz4':
                    glyph = outline(path, w, ch)
                    edge = [runs(glyph, y)[0][0] for y in range(10 if ch != '4' else 130, round(glyph.bounds[3] * 0.55))]
                    steps = [b - a for a, b in zip(edge, edge[1:])]
                    self.assertLess(max(steps), 14, ch)

    def test_the_fives_foot_meets_its_bowl(self):
        # the foot's line runs into the counter's edge: nothing hangs under the counter's top right of the foot's corner
        if FAMILY == 'serif':
            self.skipTest('its stem is thinner')
        for path, w, case in cases():
            with self.subTest(case):
                glyph = outline(path, w, '5')
                under = []  # the underside of the stem and the bowl's top, left to right
                x0, _, x1, _ = glyph.bounds
                polys = polygons(glyph)
                for x in range(round(runs(glyph, glyph.bounds[3] / 2)[0][0]) + 8, round(x0 + 0.5 * (x1 - x0)), 2):
                    ys = []
                    for poly in polys:
                        for (xa, ya), (xb, yb) in zip(poly, poly[1:] + poly[:1]):
                            if (xa <= x < xb) or (xb <= x < xa):
                                ys.append(ya + (x - xa) * (yb - ya) / (xb - xa))
                    ys.sort()
                    under.append(min(ys, key=lambda y: abs(y - under[-1])) if under else ys[-2])  # the stem's ink runs from the foot to the top
                self.assertLess(max(abs(b - a) for a, b in zip(under, under[1:])), 4)

    def test_the_fives_stem_ends_level_with_its_bar(self):
        for path, w, case in cases():
            with self.subTest(case):
                glyph = outline(path, w, '5')
                x0, _, x1, top = glyph.bounds
                bar = max(y for poly in polygons(glyph) for x, y in poly if x > x0 + 0.75 * (x1 - x0))
                self.assertLessEqual(top - bar, 2)

    @unittest.skipUnless(FAMILY == 'sans', 'the siblings set their own')
    def test_em_is_as_wide_and_as_light_as_the_references(self):
        for path, w, case in cases((400, 500, 600, 700)):
            with self.subTest(case):
                em, en = outline(path, w, 'м'), outline(path, w, 'н')
                x0, _, x1, _ = em.bounds
                n0, _, n1, _ = en.bounds
                self.assertGreater((x1 - x0) / (n1 - n0), 1.25)
                self.assertLess(stroke(em) / stroke(en), 1.07)  # Inter's 0.96-0.99; it was 1.09

    def test_capital_sharp_s_foot_stands_clear_of_its_stem(self):
        for path, w, case in cases():
            with self.subTest(case):
                row = runs(outline(path, w, 'ẞ'), 20)
                self.assertEqual(len(row), 2)
                self.assertGreater(row[1][0] - row[0][1], 20)


@unittest.skipUnless(FILES, 'fonts not built')
class Tables(unittest.TestCase):
    def test_parts_snap_to_pixels_only_where_hints_run(self):
        # without hints only an i's dot or an accent would snap, a whole pixel onto its letter
        for path in glob.glob(os.path.join(DIST, '*.ttf')):
            font = TTFont(path)
            hinted = 'fpgm' in font
            for name in font.getGlyphOrder():
                glyph = font['glyf'][name]
                for part in glyph.components if glyph.isComposite() else ():
                    self.assertEqual(bool(part.flags & ROUND_XY_TO_GRID), hinted, f'{os.path.basename(path)} {name}')

    def test_desktop_files_name_their_style(self):
        for path in glob.glob(os.path.join(DIST, '*.ttf')):
            if '[' in path:
                continue
            with self.subTest(file=os.path.basename(path)):
                font = TTFont(path)
                stat, name = font['STAT'].table, font['name'].getDebugName
                self.assertEqual(name(stat.ElidedFallbackNameID), 'Regular')
                axes = [a.AxisTag for a in stat.DesignAxisRecord.Axis]
                ital = [name(v.ValueNameID) for v in stat.AxisValueArray.AxisValue if axes[v.AxisIndex] == 'ital']
                self.assertEqual(ital, ['Italic' if 'Italic' in path else 'Roman'])


if __name__ == '__main__':
    unittest.main()
