"""Round 16 gates, Mono: polytonic capitals keep their stems beside their marks, ≤ ≥ have the flat tip of < >."""
import functools
import unicodedata
import unittest

import numpy as np
from test_r13 import CMAP, FONT, SIZES, each, runs
from test_r13 import raster as _raster

# capitals with breathing or varia: all of the block, those with an iota below too
CAPS = [c for c in map(chr, range(0x1F08, 0x1FFD)) if ord(c) in CMAP and not c.islower() and set(unicodedata.normalize('NFD', c)[1:]) & set('\u0313\u0314\u0300')
        and unicodedata.normalize('NFD', c)[0] in 'ΑΕΗΙΟΡΥΩ']
SERIES = {'Α': 'ἈἉἊἋἌἍἎἏ', 'Ε': 'ἘἙἚἛἜἝ', 'Η': 'ἨἩἪἫἬἭἮἯ', 'Ι': 'ἸἹἺἻἼἽἾἿ', 'Ο': 'ὈὉὊὋὌὍ', 'Υ': 'ὙὛὝὟ', 'Ω': 'ὨὩὪὫὬὭὮὯ', 'Ρ': 'Ῥ'}
# where a row meets only the letter's stem or side, below the marks (of the cap height)
ROW = {'Α': 0.1, 'Ε': 0.25, 'Η': 0.25, 'Ι': 0.25, 'Ο': 0.5, 'Υ': 0.1, 'Ω': 0.55, 'Ρ': 0.15}
# units between the letter's two strokes at 900, least at opsz 8: (row, beside one mark, beside two)
WHITE = {'Η': (0.25, 80, 50), 'Υ': (0.95, 80, 40), 'Ο': (0.5, 115, 70), 'Ω': (0.02, 25, 25)}

# test_r13's, cropped to the ink's width and 10 units a side
raster = functools.lru_cache(None)(_raster)


def nfd(ch):
    return unicodedata.normalize('NFD', ch)


def row(ch, wght, opsz, f):
    return runs(raster(ch, wght, opsz)[int(700 * f)])


def blobs(a):
    """The connected parts of the ink, joined run by run (test_r13's flood fill took minutes for these many)."""
    spans, up = [], []  # every run (row, start, end) and the run it hangs on

    def root(i):
        while up[i] != i:
            i = up[i]
        return i

    last = []
    for y, line in enumerate(a):
        now = []
        for x, n in runs(line):
            i = len(spans)
            spans.append((y, x, x + n))
            up.append(i)
            for j in last:
                if spans[j][1] < x + n and x < spans[j][2]:
                    up[root(j)] = i
            now.append(i)
        last = now
    out = {}
    for i, (y, u, v) in enumerate(spans):
        out.setdefault(root(i), np.zeros_like(a))[y, u:v] = True
    return list(out.values())


def edge(m):
    n = np.pad(m, 1)
    return m & ~(n[2:, 1:-1] & n[:-2, 1:-1] & n[1:-1, 2:] & n[1:-1, :-2])


class Relations(unittest.TestCase):
    def test_flat_tips(self):
        # the arms met in a notch, 35 deep and 160 tall at 900: the tip's face was two points
        for wght, opsz in each():
            for ch, plain, side in (('≤', '<', 1), ('≥', '>', -1)):
                face = []
                for c in (ch, plain):
                    a = raster(c, wght, opsz)[:, ::side]
                    if c == ch:
                        a = a[np.flatnonzero(~a.any(1) & (np.cumsum(a.any(1)) > 0))[0]:]  # over the bar
                    left = np.array([np.argmax(r) if r.any() else 999 for r in a])
                    rows = np.flatnonzero(left <= left.min() + 1)
                    self.assertEqual(np.ptp(rows) + 1, len(rows))  # one face, no notch
                    face.append(len(rows))
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertGreaterEqual(face[0], face[1] * 0.85)


class PolytonicCapitals(unittest.TestCase):
    def test_stems(self):
        # letter and marks were squeezed whole: Ἢ's stem 0.61 of Η's at 400, 0.52 at 900
        for wght, opsz in each():
            for plain, chars in SERIES.items():
                f = ROW[plain]
                full = row(plain, wght, opsz, f)[0][1]
                for ch in chars:
                    with self.subTest(ch=ch, wght=wght, opsz=opsz):
                        self.assertGreaterEqual(row(ch, wght, opsz, f)[0][1] / full, 0.8)

    def test_counters_open(self):
        for opsz in SIZES:
            for plain, (f, one, two) in WHITE.items():
                for ch in SERIES[plain]:
                    r = row(ch, 900, opsz, f)[-2:]
                    with self.subTest(ch=ch, opsz=opsz):
                        self.assertGreaterEqual(r[1][0] - r[0][0] - r[0][1] if len(r) > 1 else 0, two if nfd(ch)[2:] in ('\u0300', '\u0301') else one)

    def test_marks_stand_clear(self):
        for wght, opsz in ((100, 14), (400, 14), (700, 14), (900, 8), (900, 14)):
            for ch in [c for cs in SERIES.values() for c in cs] + list('ᾺῈῊῚῸῪῺ'):
                parts = blobs(raster(ch, wght, opsz)[::2, ::2])  # two units a pixel
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertEqual(len(parts), len(nfd(ch)))
                    pts = [np.argwhere(edge(p)) for p in sorted(parts, key=np.sum)]
                    for i, a in enumerate(pts):
                        for j, b in enumerate(pts[:i]):
                            b_ = a[(a[:, 0] >= b[:, 0].min() - 30)]
                            self.assertGreaterEqual(2 * np.sqrt(((b[:, None] - b_[None]) ** 2).sum(-1)).min(), 18)

    def test_breathings_differ(self):
        # the smooth one hangs its tail to the lower left, the rough one turns it to the upper right
        for wght, opsz in each():
            for plain, chars in SERIES.items():
                for ch in chars:
                    a = raster(ch, wght, opsz)[:712]
                    mark = min(blobs(a[::2, ::2][240:]), key=lambda p: np.flatnonzero(p.any(0))[0])
                    w = [r[-1] - r[0] + 1 if len(r) else 0 for r in map(np.flatnonzero, mark)]
                    w = [v for v in w if v]
                    with self.subTest(ch=ch, wght=wght, opsz=opsz):
                        (self.assertGreater if '\u0313' in nfd(ch) else self.assertLess)(w[-3], w[2])

    def test_iota_below_adds_only_the_iota(self):
        for cp in [*range(0x1F88, 0x1F90), *range(0x1F98, 0x1FA0), *range(0x1FA8, 0x1FB0)]:
            base = nfd(chr(cp)).replace('\u0345', '')
            for wght in (400, 700, 900):
                a, b = (raster(c, wght, 14) for c in (chr(cp), unicodedata.normalize('NFC', base)))
                with self.subTest(ch=chr(cp), wght=wght):
                    self.assertTrue((a[:900] == b[:900]).all())

    def test_vowel_length_marks_stand_over_the_letter(self):
        # Ᾰ Ᾱ had them before the letter, squeezed to 0.57 (Ῠ at 900); now as Ă Ā
        for wght, opsz in ((100, 14), (400, 14), (700, 14), (900, 8)):
            for ch, plain in zip('ᾸᾹῘῙῨῩ', 'ΑΑΙΙΥΥ'):
                a = raster(ch, wght, opsz)
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    f = ROW[plain]
                    self.assertGreaterEqual(row(ch, wght, opsz, f)[0][1] / row(plain, wght, opsz, f)[0][1], 0.97)
                    self.assertEqual(len(blobs(a[::2, ::2])), 2)

    def test_in_the_cell(self):
        for ch in CAPS + list('ᾸᾹῘῙῨῩ≤≥'):
            self.assertEqual(FONT['hmtx'][CMAP[ord(ch)]][0], 600)
            for wght, opsz in each():
                w = np.flatnonzero(raster(ch, wght, opsz).any(0))
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(np.ptp(w) + 1, 570 if ch in '≤≥ᾸᾹῨῩ' else 552)


if __name__ == '__main__':
    unittest.main()
