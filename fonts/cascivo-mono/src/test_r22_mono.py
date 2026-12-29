"""Round 22 gates, Mono: what ss04's signs and the icons look like. Counting advances, the older tests passed arrows that pointed backwards and 65
icons that were one black square."""
import functools
import os
import unittest

import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from scipy import ndimage as ndi

import test_family as F

FONTS = os.environ.get('MONO_FONTS', F.FONTS)  # another build's folder
FILES = [os.path.join(FONTS, f'CascivoMono{s}[opsz,wght].ttf') for s in ('', '-Italic')]
SETTINGS = [(f, w, z) for f in FILES for w, z in ((100, 14), (400, 8), (400, 14), (400, 48), (700, 14), (900, 8), (900, 14), (900, 48))]
STEP = 4  # units a pixel
X0, Y0, HIGH = -200, -400, 1500
EIGHT = np.ones((3, 3))


@functools.lru_cache(None)
def shaper(path, wght, opsz):
    import uharfbuzz as hb

    font = hb.Font(hb.Face(hb.Blob.from_file_path(path)))
    font.set_variations({'wght': wght, 'opsz': opsz})
    tt = F.TTFont(path)
    return font, tt.getGlyphOrder(), tt.getGlyphSet(location={'wght': wght, 'opsz': opsz})


def shape(at, text, feature='ss04'):
    import uharfbuzz as hb

    font, order, _ = shaper(*at)
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, {'calt': False, **({feature: True} if feature else {})})
    return [order[i.codepoint] for i in buf.glyph_infos]


def polygon(contour_ops):
    """The points of each contour of a recording, curves sampled."""
    out, pts = [], []
    for op, args in contour_ops:
        if op == 'moveTo':
            pts = [args[0]]
        elif op == 'lineTo':
            pts.append(args[0])
        elif op == 'qCurveTo':
            from fontTools.pens.basePen import decomposeQuadraticSegment

            for c, e in decomposeQuadraticSegment(args):
                s = pts[-1]
                pts += [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * d for a, b, d in zip(s, c, e)) for t in (0.25, 0.5, 0.75, 1)]
        elif op == 'closePath':
            out.append(pts)
    return out


def draw(at, names):
    """Ink of a run, nonzero fill, row 0 at the bottom. The ink of column x is at (x - X0) / STEP."""
    gs = shaper(*at)[2]
    size = ((600 * len(names) - 2 * X0) // STEP, HIGH // STEP)
    wind = np.zeros((size[1], size[0]), int)
    ys = Y0 + (np.arange(size[1]) + 0.5) * STEP
    for i, n in enumerate(names):
        pen = DecomposingRecordingPen(gs)
        gs[n].draw(pen)
        for pts in polygon(pen.value):
            for (xa, ya), (xb, yb) in zip(pts, pts[1:] + pts[:1]):
                if ya == yb:
                    continue
                rows = np.nonzero((ys >= min(ya, yb)) & (ys < max(ya, yb)))[0]
                xs = xa + (ys[rows] - ya) * (xb - xa) / (yb - ya) + 600 * i
                for r, c in zip(rows, np.ceil((xs - X0) / STEP - 0.5).astype(int).clip(0, size[0])):
                    wind[r, c:] += 1 if yb > ya else -1
    return wind != 0


def run(at, text, feature='ss04'):
    return draw(at, shape(at, text, feature))


def parts(m):
    return ndi.label(m, EIGHT)[1]


def holes(m, least=6):
    lab, _ = ndi.label(~np.pad(m, 1))
    return sum(n > least for n in np.bincount(lab.ravel())[2:])


def box(m):
    ys, xs = np.nonzero(m)
    return xs.min() * STEP + X0, ys.min() * STEP + Y0, (xs.max() + 1) * STEP + X0, (ys.max() + 1) * STEP + Y0


def tall(m, x):
    """Height and middle of the ink in the column at x units."""
    ys = np.nonzero(m[:, int(x - X0) // STEP])[0]
    return (ys.max() - ys.min() + 1) * STEP, (ys.max() + ys.min() + 1) / 2 * STEP + Y0


def icon(cp, at=(FILES[0], 400, 14)):
    return draw(at, [F.TTFont(at[0]).getBestCmap()[cp]])


class Operators(unittest.TestCase):
    def test_arrows_point_the_way_they_are_typed(self):
        for at in SETTINGS:
            for s, left, right in (('->', 0, 1), ('-->', 0, 1), ('=>', 0, 1), ('==>', 0, 1), ('->>', 0, 1), ('<-', 1, 0), ('<->', 1, 1), ('<=>', 1, 1)):
                m = run(at, s)
                self.assertEqual(parts(m), 1, f'{s} {at}')
                x0, y0, x1, y1 = box(m)
                for end, back, points in ((x0 + 6, x0 + 150, left), (x1 - 6, x1 - 150, right)):
                    tip, mid = tall(m, end)
                    self.assertLess(abs(mid - (y0 + y1) / 2), 12, f'{s} {at}')
                    if points:  # narrow at its very end, the barbs behind it
                        self.assertLess(tip, 0.65 * (y1 - y0), f'{s} {at}')
                        self.assertGreater(tall(m, back)[0], tip + 60, f'{s} {at}')
                    else:
                        self.assertAlmostEqual(tip, tall(m, back)[0], delta=8, msg=f'{s} {at}')

    def test_not_equal_is_struck_through(self):
        for at in SETTINGS:
            for s, plain in (('!=', '=='), ('!==', '===')):
                m, bars = run(at, s), run(at, plain)
                self.assertEqual(parts(m), 1, f'{s} {at}')
                self.assertEqual(parts(bars), len(plain), f'{plain} {at}')
                a, b = box(m), box(bars)
                self.assertLessEqual(a[1], b[1] - 10, f'{s} {at}')  # through both bars and out
                self.assertGreaterEqual(a[3], b[3] + 10, f'{s} {at}')
                self.assertLess(abs(a[0] - b[0]) + abs(a[2] - b[2]), 12, f'{s} {at}')

    def test_less_and_greater_equal(self):
        for at in SETTINGS:
            for s, tip, back in (('<=', 0, 2), ('>=', 2, 0)):
                m = run(at, s)
                lab, n = ndi.label(m, EIGHT)
                self.assertEqual(n, 2, f'{s} {at}')
                bar, sign = sorted((lab == 1, lab == 2), key=lambda q: box(q)[1])
                a, b = box(bar), box(sign)
                self.assertGreater(b[1], a[3], f'{s} {at}')
                self.assertLess(abs(a[0] - b[0]) + abs(a[2] - b[2]), 40, f'{s} {at}')
                inward = 30 if tip == 0 else -30
                self.assertGreater(tall(sign, b[back] - inward)[0], 2 * tall(sign, b[tip] + inward)[0], f'{s} {at}')

    def test_ss04_draws_what_ss03_draws(self):
        for at in SETTINGS[::8]:
            for s in ('->', '<-', '<->', '=>', '<=>', '==', '===', '!=', '!==', '<=', '>='):
                self.assertEqual(shape(at, s), shape(at, s, 'ss03'), s)

    def test_neighbours_do_not_run_together(self):
        for at in SETTINGS:
            for s in ('<> |> <| <~ ~> <~~ :: ::: || ||| && // /// /* */ .. ... ..< ?? ?. ?: ++ +++ ** *** %% www << <<< >> >>> '
                      '+= -= *= /= := ::= ||= &&=').split():
                apart = sum(parts(run(at, c, None)) for c in s)
                self.assertEqual(parts(run(at, s)), apart, f'{s} {at}')

    def test_assignment_keeps_its_equal_near(self):
        for at in SETTINGS[:8]:
            for s in ('::=', '||=', '&&='):
                m = run(at, s).any(axis=0)
                ink = np.nonzero(m)[0]
                gaps = [d for d in np.diff(ink) if d > 1]
                self.assertEqual(len(gaps), 2, f'{s} {at}')
                self.assertLess(gaps[1], 1.3 * gaps[0], f'{s} {at}')


# holes in each icon: a frame or a node that fills in is a black square
HOLES = {0xF002: 1, 0xF013: 1, 0xF016: 1, 0xF017: 1, 0xF023: 2, 0xF120: 1, 0xF135: 1, 0xF233: 4, 0xF401: 2, 0xF407: 3, 0xF417: 1, 0xF418: 3, 0xF419: 3}
SAME = {0xE613: 0xF07B, 0xE617: 0xF015, 0xE702: 0xF418, 0xE760: 0xF120}
BADGES = (0xE603, 0xE606, 0xE60C, 0xE60E, 0xE70F, 0xE711, 0xE712, 0xE718, 0xE73C, 0xE7A8, 0xE7B0, 0xE8CA, 0xE8DC)
SIGNS = sorted(c for c in F.ICONS - set(SAME) if c >= 0xF000)


class Icons(unittest.TestCase):
    def test_no_two_alike(self):
        for f in FILES:
            tt = F.TTFont(f)
            cmap, gs, seen = tt.getBestCmap(), tt.getGlyphSet(), {}
            for cp in (c for c in cmap if 0xE000 <= c < 0xF900):
                pen = DecomposingRecordingPen(gs)
                gs[cmap[cp]].draw(pen)
                source = SAME.get(cp, cp)
                self.assertEqual(seen.setdefault(str(pen.value), source), source, f'{cp:X}')

    def test_no_placeholder(self):
        # a terminal shows its icon font's logo for a character that is not here
        for f in FILES:
            cmap = F.TTFont(f).getBestCmap()
            self.assertFalse([hex(c) for c in (*BADGES, 0xE0C0, 0xE0C1) if c in cmap])
            self.assertEqual({c for c in cmap if 0xE000 <= c < 0xF900}, F.ICONS)

    def test_holes(self):
        for cp in SIGNS:
            self.assertEqual(holes(icon(cp)), HOLES.get(cp, 0), f'{cp:X}')

    def test_one_size(self):
        for cp in SIGNS:
            x0, y0, x1, y1 = box(icon(cp))
            self.assertTrue(400 <= max(x1 - x0, y1 - y0) <= 600, f'{cp:X} {x0, y0, x1, y1}')
            self.assertLess(abs((x0 + x1) / 2 - 300), 40, f'{cp:X}')
            self.assertLess(abs((y0 + y1) / 2 - 365), 40, f'{cp:X}')

    def test_round_prompt_ends(self):
        for cp, right, solid in ((0xE0B4, 1, 1), (0xE0B5, 1, 0), (0xE0B6, 0, 1), (0xE0B7, 0, 0)):
            m = icon(cp)
            x0, y0, x1, y1 = box(m)
            self.assertTrue(y0 <= -300 and y1 >= 1000, f'{cp:X}')  # the whole line
            self.assertTrue(x0 <= 0 and x1 >= 600, f'{cp:X}')  # and past the bar it closes
            flat, tip = (4, 590) if right else (596, 10)
            self.assertGreater(tall(m, flat)[0], 1250, f'{cp:X}')
            self.assertLess(tall(m, tip)[0], 400, f'{cp:X}')
            row = m[(350 - Y0) // STEP].sum() * STEP
            self.assertTrue(row > 590 if solid else row < 120, f'{cp:X} {row}')


class Marks(unittest.TestCase):
    def test_check_is_no_root(self):
        for f, w, z in SETTINGS:
            for ch in '✓✔':
                x0, y0, x1, y1 = box(run((f, w, z), ch, None))
                self.assertLess(y1 - y0, 1.15 * (x1 - x0), f'{ch} {w}/{z}')  # 1.5 before
                self.assertTrue(0 <= x0 and x1 <= 600, f'{ch} {w}/{z}')

    def test_almost_equal_weighs_as_equal(self):
        for f, w, z in SETTINGS:
            thick = {}
            for ch in '≈=':
                m = run((f, w, z), ch, None)
                self.assertEqual(parts(m), 2, f'{ch} {w}/{z}')
                x = int(300 - X0) // STEP
                thick[ch] = m[:, x - 5 : x + 5].sum() / 20 * STEP
            self.assertTrue(0.8 <= thick['≈'] / thick['='] <= 1.35, f'{w}/{z} {thick}')


if __name__ == '__main__':
    unittest.main()
