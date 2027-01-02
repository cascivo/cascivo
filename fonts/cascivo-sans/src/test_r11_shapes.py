"""Round 11 (package A) symbol shapes: the section sign's middle bowl, the weight of the euro, dollar, ampersand and operators in bold
text, the pilcrow's bowl and the size of the C in the copyright sign; and the heavy caron, ya, pi, zeta and the tips of < > and the arrows. Raster tests: each glyph is filled by FreeType at 1000 px per em (1 px
is 1 unit) and measured, upright and italic; the section sign and the pilcrow in all four families. Families not built are skipped."""

import functools
import os
import unittest

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

from test_font import VF, VFI

FONTS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
ALL = {
    'Sans': VF,
    'Sans Italic': VFI,
    'Mono': os.path.join(FONTS, 'cascivo-mono', 'fonts', 'CascivoMono[opsz,wght].ttf'),
    'Serif': os.path.join(FONTS, 'cascivo-serif', 'fonts', 'CascivoSerif[opsz,wght].ttf'),
    'Serif Italic': os.path.join(FONTS, 'cascivo-serif', 'fonts', 'CascivoSerif-Italic[opsz,wght].ttf'),
    'Condensed': os.path.join(FONTS, 'cascivo-condensed', 'fonts', 'CascivoCondensed[opsz,wght].ttf'),
}
SANS = {k: ALL[k] for k in ('Sans', 'Sans Italic')}
WEIGHTS = range(100, 901, 100)
SIZES = (8, 14, 48)
# (C)'s C in Inter 4.1 at opsz 14, width and height over the cap height: upright and italic, at 100, 400, 700 and 900
INTER_C = {
    'Sans': {100: (0.529, 0.579), 400: (0.563, 0.580), 700: (0.538, 0.552), 900: (0.515, 0.530)},
    'Sans Italic': {100: (0.556, 0.579), 400: (0.578, 0.580), 700: (0.551, 0.552), 900: (0.529, 0.530)},
}


@functools.lru_cache(maxsize=None)
def ink(path, ch, wght, opsz=14):
    """The glyph's pixels at 1000 px per em, cropped to its ink."""
    f = ImageFont.truetype(path, 1000)
    f.set_variation_by_axes([wght, opsz])
    im = Image.new('L', (1700, 1600), 0)
    ImageDraw.Draw(im).text((300, 150), ch, font=f, fill=255)
    m = np.asarray(im) >= 128
    ys, xs = np.nonzero(m)
    return m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def runs(line):
    d = np.diff(np.concatenate([[0], line.astype(np.int8), [0]]))
    return list(zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]))


def row(m, share):
    """The ink runs `share` of the way up."""
    return runs(m[round((m.shape[0] - 1) * (1 - share))])


def width(run):
    return int(run[1] - run[0])


def holes(m):
    """(area, thickness: the widest circle that fits) of each white region the ink encloses, largest first."""
    white = ~np.pad(m, 1)
    labels, n = ndi.label(white)
    depth = ndi.distance_transform_edt(white)
    return sorted(((int((labels == i).sum()), 2 * float(depth[labels == i].max())) for i in range(1, n + 1) if i != labels[0, 0]), reverse=True)


def stem(path, wght, opsz=14):
    # the small letters' (round 31: Sans's capitals have a heavier one of their own, and the signs stand with the text)
    return width(row(ink(path, 'n', wght, opsz), 0.3)[0])


def dip(m):
    """How deep the top of the ink falls between two higher places: the notch of a caron, or of a tip that points up."""
    top = m.argmax(axis=0)
    return int((top - np.maximum(np.minimum.accumulate(top), np.minimum.accumulate(top[::-1])[::-1])).max())


class Shapes(unittest.TestCase):
    def each(self, fonts, weights, sizes=(14,)):
        built = {k: p for k, p in fonts.items() if os.path.exists(p)}
        if not built:
            self.skipTest('fonts not built')
        return [(kind, path, wght, opsz) for kind, path in built.items() for wght in weights for opsz in sizes]

    def test_section_keeps_its_middle_open(self):
        # Two S's laid over each other: Regular's middle was a sliver, Black's nothing. One bowl now, and no stray white beside it.
        for kind, path, wght, opsz in self.each(ALL, WEIGHTS, SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                found = holes(ink(path, '\u00a7', wght, opsz))
                self.assertEqual(len(found), 1, found)
                self.assertGreaterEqual(found[0][1], 60, found)

    def test_pilcrow_bowl_is_solid(self):
        # A pen capped at a third of the bowl left a hole in the middle and a notch at the stem, at every weight
        for kind, path, wght, opsz in self.each(ALL, WEIGHTS, SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, '\u00b6', wght, opsz)
                self.assertEqual(holes(m), [])
                left = m.argmax(axis=1).astype(float)  # the outline's left edge, from the top
                slant = 0.17633 if 'Italic' in path else 0.0
                left += slant * np.arange(len(left))
                low = int(left[:len(left) // 2].argmin())
                foot = round(len(left) * 0.44)  # just above the bowl's foot
                self.assertLessEqual(np.diff(left[:low]).max(initial=0), 1.5, 'the bowl steps in above its widest point')
                self.assertGreaterEqual(np.diff(left[low:foot]).min(initial=0), -1.5, 'the bowl steps out below its widest point')
                # solid from its left edge to the far side of the stem, just under the bar
                self.assertGreaterEqual(width(row(m, 0.7)[0]), 200)

    def test_bold_signs_carry_the_stem(self):
        # Beside figures at 0.93 of H's stem, prices went pale: at 700 / 900 the euro's round read 0.85 / 0.80, the dollar's 0.89 / 0.80,
        # the plus 0.73 / 0.68 and the ampersand's loop 0.69 / 0.60 (Inter: 1.01 / 1.02, 1.0, 0.83 / 0.81, 0.8)
        for kind, path, wght, opsz in self.each(SANS, (700, 900), (14, 48)):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                v = stem(path, wght, opsz)
                got = {
                    'euro, between its bars': width(row(ink(path, '\u20ac', wght, opsz), 0.48)[0]) / v,
                    'dollar, lower right': width(row(ink(path, '$', wght, opsz), 0.35)[-1]) / v,
                    'plus, upright': width(row(ink(path, '+', wght, opsz), 0.15)[0]) / v,
                    'ampersand, loop': width(row(ink(path, '&', wght, opsz), 0.8)[0]) / v,
                    'ampersand, bowl': width(row(ink(path, '&', wght, opsz), 0.3)[0]) / v,
                }
                for ch in '+\u2212=\u00b1\u00f7':  # their bars, at the left end
                    m = ink(path, ch, wght, opsz)
                    got[f'{ch}, bar'] = width(runs(m[:, round(m.shape[1] * 0.12)])[0]) / v
                for what, share in got.items():
                    self.assertGreaterEqual(share, 0.85, what)

    def test_bold_signs_stay_open(self):
        # The weight above comes out of the bar ($), wider bowls (&) and not the counters. test_font holds the ampersand's two at 20,000.
        for kind, path, wght, opsz in self.each(SANS, (700, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                found = holes(ink(path, '$', wght, opsz))
                self.assertEqual(len(found), 2, found)
                self.assertGreaterEqual(found[-1][0], 5_000, found)
                m = ink(path, '\u20ac', wght, opsz)  # white between the two bars, right of the round
                bars = runs(m[:, round(m.shape[1] * 0.6)])
                self.assertEqual(len(bars), 4, bars)
                self.assertGreaterEqual(bars[2][0] - bars[1][1], 60)
                m = ink(path, '=', wght, opsz)
                self.assertEqual(len(runs(m[:, m.shape[1] // 2])), 2)

    def test_copyright_c_has_inters_size(self):
        # The capital scaled to a half: 0.78x Inter's width at Regular and 0.89x its height, on half a stem (Inter's 0.88)
        for kind, path, wght, opsz in self.each(SANS, (100, 400, 700, 900)):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, '\u00a9', wght)
                labels, n = ndi.label(m)
                self.assertEqual(n, 2)
                mid = m.shape[0] // 2
                c = m & (labels != labels[mid, m[mid].argmax()])  # not the ring, which that row meets first
                ys, xs = np.nonzero(c)
                cap = ink(path, 'H', wght).shape[0]
                for got, want in zip(((np.ptp(xs) + 1) / cap, (np.ptp(ys) + 1) / cap), INTER_C[kind][wght]):
                    self.assertAlmostEqual(got / want, 1, delta=0.1)
                self.assertGreaterEqual(width(runs(c[(ys.min() + ys.max()) // 2])[0]) / stem(path, wght), 0.55)

    def test_heavy_caron_keeps_its_notch(self):
        # Its arms filled the white between them: 0 deep at 900 in every family, alone and on the letters. Inter's is half its height.
        for kind, path, wght, opsz in self.each(ALL, (700, 800, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                marks = {'\u02c7': ink(path, '\u02c7', wght, opsz), '\u02c6': ink(path, '\u02c6', wght, opsz)[::-1]}
                for ch in '\u0158\u0160\u010e\u0161\u010d':
                    m = ink(path, ch, wght, opsz)
                    labels, _ = ndi.label(m)
                    m = labels == labels[0, m[0].argmax()]  # the piece on top, clear of the letter
                    marks[ch] = m[np.ix_(m.any(axis=1), m.any(axis=0))]
                for ch, m in marks.items():
                    self.assertLess(m.shape[0], 250, f'{ch}: the mark touches the letter')
                    self.assertGreaterEqual(dip(m) / m.shape[0], 0.3, ch)

    def test_black_ya_counter_is_open(self):
        # Drawn as a small R, its counter was 0.22x R's in Sans and 0.20x in Condensed (Regular's 0.4x)
        fonts = {k: ALL[k] for k in ('Sans', 'Sans Italic', 'Condensed')}
        for kind, path, wght, opsz in self.each(fonts, (900,), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                ya, r = (holes(ink(path, ch, wght, opsz)) for ch in '\u044fR')
                self.assertEqual(len(ya), 1, ya)
                self.assertGreaterEqual(ya[0][0] / r[0][0], 0.4)

    def test_heavy_pi_legs_stand_apart(self):
        # 22 units apart in Sans at 900, on legs of 190; in Condensed they were one block
        for kind, path, wght, opsz in self.each(ALL, (700, 800, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                legs = row(ink(path, '\u03c0', wght, opsz), 0.4)
                self.assertEqual(len(legs), 2, legs)
                self.assertGreaterEqual(legs[1][0] - legs[0][1], max(map(width, legs)) / 2, legs)

    def test_zeta_bar_ends_with_its_diagonal(self):
        # A stub of bar stood out right of the diagonal up to Regular; from 600 the diagonal's corner stood out past the bar (61 units at 900)
        for kind, path, wght, opsz in self.each(ALL, WEIGHTS, SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                m = ink(path, '\u03b6', wght, opsz)
                m = m[:round(m.shape[0] * 0.45)]
                left, right = m.argmax(axis=1), m.shape[1] - m[:, ::-1].argmax(axis=1)
                foot = int(np.diff(left).argmax()) + 1  # the bar's foot: the left edge steps in to the diagonal
                self.assertLessEqual(right[foot:].max() - right[0], 2, 'the diagonal stands out past the bar')
                self.assertLessEqual(right[0] - right[foot + 1], 12, 'the bar stands out past the diagonal')

    def test_tips_have_no_notch(self):
        # Two square ends met at the tip: 18-25 units deep in < > at 700-900 and 32-46 in the arrows, in every family and at every weight
        for kind, path, wght, opsz in self.each(ALL, WEIGHTS, SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                for ch, turns in (('<', 3), ('>', 1), ('\u2190', 3), ('\u2191', 0), ('\u2192', 1), ('\u2193', 2)):
                    self.assertLessEqual(dip(np.rot90(ink(path, ch, wght, opsz), turns)), 2, ch)

    def test_black_less_and_greater_fit_their_advance(self):
        # The first flat tip stood out past the arms' corners: 649 units of ink on an advance of 635. Upright: the italic's lean adds its own
        # width. Not Display, whose advance is 6 units under the arms themselves.
        for kind, path, wght, opsz in self.each({'Sans': VF}, (900,), (8, 14)):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                f = ImageFont.truetype(path, 1000)
                f.set_variation_by_axes([wght, opsz])
                for ch in '<>':
                    self.assertLessEqual(ink(path, ch, wght, opsz).shape[1], round(f.getlength(ch)), ch)

    def test_italic_caron_tip_has_no_nick(self):
        # Slanted, the arms' ends are of unequal width: the wide one stood out 11 units past the narrow arm at 900
        for kind, path, wght, opsz in self.each({k: ALL[k] for k in ('Sans Italic', 'Serif Italic')}, (700, 800, 900), SIZES):
            with self.subTest(font=kind, wght=wght, opsz=opsz):
                for ch, m in (('\u02c7', ink(path, '\u02c7', wght, opsz)), ('\u02c6', np.rot90(ink(path, '\u02c6', wght, opsz), 2))):
                    left = m.argmax(axis=1)  # runs in all the way down to the tip
                    self.assertGreaterEqual(np.diff(left[len(left) // 2:]).min(), -1, ch)
                    self.assertLessEqual(left[len(left) // 2:].max() - left[-1], 3, ch)


if __name__ == '__main__':
    unittest.main()
