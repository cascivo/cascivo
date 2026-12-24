"""Round 17 gates, Mono: `||` stays apart, terminal symbols and braille arrive, ✗ stays open at Black."""
import os
import unittest

import numpy as np
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

import test_family as F
from test_r13 import CMAP, SIZES, TTF, WEIGHTS, outline, runs

FONTS = os.path.dirname(TTF)
LOCS = [(w, z) for w in WEIGHTS for z in SIZES]
SYMBOLS = '●○◆◇▶◀▸■□❯❮✔✖⇒⇐◉◯⏺⎿✶✳✢✻✽'
BRAILLE = [chr(c) for c in range(0x2800, 0x2900)]
STEADY = '●■◆▶◀✶✳✢✻✽' + ''.join(BRAILLE)  # drawn once for every weight: a spinner or a dot chart must not pulse
SPINNER = '✶✳✢✻✽'


def bounds(ch, wght, opsz):
    import quality

    gs = quality.instance(TTF, wght, opsz).getGlyphSet()
    pen = BoundsPen(gs)
    gs[CMAP[ord(ch)]].draw(pen)
    return pen.bounds


def mask(ch, wght=400, opsz=14):
    """The ink alone, a pixel a unit, top row first (descenders included)."""
    import quality

    m = np.asarray(quality.raster(TTF, CMAP[ord(ch)], wght, opsz))
    y, x = np.nonzero(m)
    return m[y.min():y.max() + 1, x.min():x.max() + 1]


def dots(ch, wght=400, opsz=14):
    """Centre of every contour: one per braille dot."""
    out, pts = [], []
    for op, args in outline(ord(ch), wght, opsz):
        pts += [p for p in args if p]
        if op in ('closePath', 'endPath'):
            a = np.array(pts)
            out.append(tuple((a.min(0) + a.max(0)) / 2))
            pts = []
    return out


class Round17(unittest.TestCase):
    def need(self, chars):
        missing = [c for c in chars if ord(c) not in CMAP]
        self.assertFalse(missing, f'{len(missing)} missing: {"".join(missing[:30])}')

    def test_double_bar_not_moved(self):
        h = F.MonoFeatures()
        F.MonoFeatures.setUpClass()
        plain = [CMAP[ord(c)] for c in 'a || b']
        for w, z in LOCS:
            loc = {'wght': w, 'opsz': z}
            self.assertEqual(h.shape('a || b', loc)[0], plain, f'{w}/{z}')
            x0, _, x1, _ = bounds('|', w, z)
            self.assertGreaterEqual(600 + x0 - x1, 130, f'{w}/{z}')
            for seq in ('|>', '<|'):
                self.assertNotEqual(h.shape(seq, loc)[0], [CMAP[ord(c)] for c in seq], seq)

    def test_coverage_and_woff2(self):
        full = os.path.join(FONTS, 'CascivoMono[opsz,wght].woff2')
        want = {ord(c) for c in SYMBOLS} | set(range(0x2800, 0x2900))
        for path, cmap in ((TTF, CMAP), (full, TTFont(full).getBestCmap())):
            self.assertFalse(sorted(map(hex, want - set(cmap))), path)
        latin = TTFont(os.path.join(FONTS, 'CascivoMono-Latin[opsz,wght].woff2')).getBestCmap()
        self.assertFalse(sorted(map(hex, want & set(latin))), 'in the Latin slice')
        self.assertLessEqual(os.path.getsize(full), 120_000)

    def test_advance_and_cell(self):
        import quality

        self.need(SYMBOLS + ''.join(BRAILLE))
        for w, z in LOCS:
            hmtx = quality.instance(TTF, w, z)['hmtx']
            for c in SYMBOLS + ''.join(BRAILLE):
                msg = f'{c} U+{ord(c):04X} {w}/{z}'
                self.assertEqual(hmtx[CMAP[ord(c)]][0], 600, msg)
                b = bounds(c, w, z)
                if c == '\u2800':
                    self.assertIsNone(b, msg)
                    continue
                self.assertIsNotNone(b, msg)
                over = 20 if c == '⎿' else 0
                self.assertGreaterEqual(b[0], -over, msg)
                self.assertLessEqual(b[2], 600 + over, msg)
                if c == '⎿':
                    self.assertGreaterEqual(b[1], -300 - 100, msg)
                    self.assertLessEqual(b[3], 1000 + 100, msg)

    def test_braille_dots(self):
        self.need(BRAILLE)
        full = dots('\u28ff')
        self.assertEqual(len(full), 8)
        xs = sorted(x for x, _ in full)
        left = sorted((p for p in full if p[0] < np.mean(xs)), key=lambda p: -p[1])
        right = sorted((p for p in full if p[0] > np.mean(xs)), key=lambda p: -p[1])
        self.assertEqual((len(left), len(right)), (4, 4))
        for l, r in zip(left, right):
            self.assertAlmostEqual(r[0] - l[0], 300, delta=1)
            self.assertAlmostEqual(r[1], l[1], delta=1)
        for col in (left, right):
            for a, b in zip(col, col[1:]):
                self.assertAlmostEqual(a[1] - b[1], 325, delta=1)  # a quarter of the 1300 line box: rows tile
        at = dict(zip((0, 1, 2, 6, 3, 4, 5, 7), left + right))  # bit -> dot
        for n, c in enumerate(BRAILLE):
            got = sorted(dots(c))
            exp = sorted(at[b] for b in range(8) if n >> b & 1)
            self.assertEqual(len(got), len(exp), hex(0x2800 + n))
            if exp:
                np.testing.assert_allclose(got, exp, atol=1, err_msg=hex(0x2800 + n))

    def test_steady_across_weights(self):
        self.need(STEADY)
        for z in SIZES:
            for c in STEADY:
                base = outline(ord(c), 100, z)
                for w in WEIGHTS[1:]:
                    self.assertEqual(outline(ord(c), w, z), base, f'{c} {w}/{z}')

    def test_open_and_filled(self):
        self.need('○◯□◇●■◆◉')
        for w, z in LOCS:
            for chars, inked in (('○◯□◇', False), ('●■◆', True)):
                for c in chars:
                    m = mask(c, w, z)
                    self.assertEqual(bool(m[m.shape[0] // 2, m.shape[1] // 2]), inked, f'{c} {w}/{z}')
            m = mask('◉', w, z)
            self.assertEqual(len(runs(m[m.shape[0] // 2])), 3, f'◉ {w}/{z}')

    def test_turned_and_mirrored(self):
        self.need('▸▾▶◀❯❮⇒⇐')
        for w, z in LOCS:
            (h1, w1), (h2, w2) = mask('▸', w, z).shape, mask('▾', w, z).shape
            self.assertLessEqual(max(abs(w1 - h2), abs(h1 - w2)), 3, f'▸ {w1}x{h1}, ▾ {w2}x{h2} {w}/{z}')
            for a, b in ('▶◀', '❯❮', '⇒⇐'):
                p, q = mask(a, w, z), mask(b, w, z)[:, ::-1]
                size = tuple(map(max, p.shape, q.shape))
                p, q = (np.pad(m, [(0, size[i] - m.shape[i]) for i in (0, 1)]) for m in (p, q))
                self.assertLess((p != q).mean(), 0.02, f'{a}{b} {w}/{z}')

    def test_double_arrow_white(self):
        self.need('⇒')
        for w, z in LOCS:
            r = runs(mask('⇒', w, z)[:, 40])  # just right of the tail, clear of the head
            self.assertEqual(len(r), 2, f'{w}/{z}')
            self.assertGreaterEqual(r[1][0] - sum(r[0]), 40, f'{w}/{z}')

    def test_heavy_marks(self):
        self.need('✔✓✖✗')
        for heavy, light in ('✔✓', '✖✗'):
            self.assertGreater(mask(heavy).sum(), mask(light).sum(), heavy)

    def test_spinner_centres(self):
        self.need(SPINNER)
        for w, z in LOCS:
            cs = np.array([((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) for b in (bounds(c, w, z) for c in SPINNER)])
            self.assertLessEqual(np.ptp(cs, axis=0).max(), 6, f'{w}/{z} {cs.tolist()}')
            self.assertLessEqual(np.abs(cs - (300, 344)).max(), 6, f'{w}/{z} {cs.tolist()}')

    def test_ballot_open_at_black(self):
        for z in SIZES:
            m = mask('✗', 900, z)
            h = m.shape[0]
            self.assertGreaterEqual(m.shape[1], 480, f'opsz {z}')
            self.assertEqual(len(runs(m[h // 2])), 1, f'crossing, opsz {z}')
            for f in (0.2, 0.8):
                r = runs(m[int(h * f)])
                self.assertEqual(len(r), 2, f'row {f} opsz {z}')
                self.assertGreaterEqual(r[1][0] - sum(r[0]), 60, f'row {f} opsz {z}')


if __name__ == '__main__':
    unittest.main()
