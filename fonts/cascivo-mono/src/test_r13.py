"""Round 13 gates, Mono: the tonos capitals and Љ Њ № Ĳ Œ (љ њ œ ĳ) keep their stems in the cell."""
import os
import sys
import unittest

import numpy as np
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
TTF = os.path.join(HERE, '..', 'fonts', 'CascivoMono[opsz,wght].ttf')
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

WEIGHTS, SIZES = (100, 400, 700, 900), (8, 14, 48)
FONT = TTFont(TTF)
CMAP = FONT.getBestCmap()
# letter with tonos, plain letter, height (of the cap height) where a row meets only its stem or side: under the tonos
TONOS = (('Ά', 'Α', 0.1), ('Έ', 'Ε', 0.25), ('Ή', 'Η', 0.25), ('Ί', 'Ι', 0.25), ('Ό', 'Ο', 0.5), ('Ύ', 'Υ', 0.1), ('Ώ', 'Ω', 0.55))
WHITE = {'Ή': 88, 'Ύ': 70}  # units between the strokes at 900; least is at opsz 8
OXIA = dict(zip((0x1FBB, 0x1FC9, 0x1FCB, 0x1FDB, 0x1FF9, 0x1FEB, 0x1FFB), 'ΆΈΉΊΌΎΏ'))


def raster(ch, wght, opsz):
    """The glyph's mask, a pixel a unit, the baseline as row 0, going up."""
    import quality

    m = quality.raster(TTF, CMAP[ord(ch)], wght, opsz)
    return np.asarray(m)[:round(m.baseline)][::-1]


def runs(line):
    """(start, length) of every run of ink on a line of pixels."""
    d = np.flatnonzero(np.diff(np.r_[0, line.astype(int), 0]))
    return list(zip(d[::2], d[1::2] - d[::2]))


def stem(ch, wght, opsz, f, cap=700):
    return runs(raster(ch, wght, opsz)[int(cap * f)])[0][1]


def blobs(a):
    """The tonos and the letter: connected parts of the ink, the one that starts leftmost at the cap height first."""
    todo, out = a.copy(), []
    while todo.any():
        part = np.zeros_like(a)
        y, x = np.argwhere(todo)[0]
        part[y, x] = True
        while True:  # flood fill by whole runs: grow along rows and columns until nothing is added
            grown = part.copy()
            grown[1:] |= part[:-1]
            grown[:-1] |= part[1:]
            grown[:, 1:] |= part[:, :-1]
            grown[:, :-1] |= part[:, 1:]
            grown &= a
            if (grown == part).all():
                break
            part = grown
        out.append(part)
        todo &= ~part
    return out


def outline(cp, wght, opsz):
    import quality
    from fontTools.pens.recordingPen import DecomposingRecordingPen

    gs = quality.instance(TTF, wght, opsz).getGlyphSet()
    pen = DecomposingRecordingPen(gs)
    gs[CMAP[cp]].draw(pen)
    return pen.value


def each():
    return ((w, o) for w in WEIGHTS for o in SIZES)


class Round13(unittest.TestCase):
    def test_tonos_capitals_keep_their_stems(self):
        # letter and tonos were squeezed whole: Ό's side 0.66 of Ο's at 900, Ή's stem 0.68 of Η's
        for wght, opsz in each():
            for ch, plain, f in TONOS:
                # heavy Ή Ύ give up more: at 0.9 their counters closed (next test)
                least = 0.8 if ch in 'ΉΎ' and wght > 400 else 0.9
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertGreaterEqual(stem(ch, wght, opsz, f) / stem(plain, wght, opsz, f), least)

    def test_black_eta_and_upsilon_stay_open(self):
        for opsz in SIZES:
            for ch, f in (('Ή', 0.25), ('Ύ', 0.95)):
                r = runs(raster(ch, 900, opsz)[int(700 * f)])[-2:]  # the letter's own two strokes, right of the tonos
                with self.subTest(ch=ch, opsz=opsz):
                    self.assertGreaterEqual(r[1][0] - r[0][0] - r[0][1], WHITE[ch])

    def test_tonos_stands_clear_at_one_height(self):
        for wght, opsz in ((400, 14), (700, 14), (900, 8), (900, 14), (900, 48)):
            box = {}
            for ch, _, _ in TONOS:
                a = raster(ch, wght, opsz)[::2, ::2]  # two units a pixel
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    parts = blobs(a)
                    self.assertEqual(len(parts), 2)
                    mark, letter = sorted(parts, key=np.sum)
                    p, q = np.argwhere(mark), np.argwhere(letter)
                    q = q[(q[:, 0] >= p[:, 0].min() - 30)]
                    d = np.sqrt(((p[:, None, :] - q[None, :, :]) ** 2).sum(-1)).min()
                    self.assertGreaterEqual(2 * d, 35 if wght == 400 else 25)
                    box[ch] = (p[:, 0].min(), p[:, 0].max())
            with self.subTest(wght=wght, opsz=opsz):
                self.assertLessEqual(np.ptp(np.array(list(box.values())), axis=0).max(), 1)

    def test_oxia_is_tonos(self):
        for wght, opsz in ((100, 14), (400, 14), (900, 48)):
            for cp, ch in OXIA.items():
                with self.subTest(cp=hex(cp), wght=wght):
                    self.assertEqual(outline(cp, wght, opsz), outline(ord(ch), wght, opsz))

    def test_wide_capitals_stems(self):
        # 57 59 50 52 51 at 400 where Ш has 68
        for wght, opsz in each():
            sha = stem('Ш', wght, opsz, 0.3)
            # Љ: its leg; Œ: its O's side
            for ch, f, least in (('Љ', 0.3, 0.95), ('Њ', 0.3, 0.95), ('№', 0.3, 0.8), ('Ĳ', 0.3, 0.95), ('Œ', 0.5, 0.95)):
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertGreaterEqual(stem(ch, wght, opsz, f) / sha, least)

    def test_wide_lowercase_stems(self):
        # љ њ 0.79 of n's stem at 400 and 0.7 at 900, œ ĳ 0.7: now about the ш's and m's, which carry three stems in the cell too
        for wght, opsz in each():
            n = stem('n', wght, opsz, 0.25)
            for ch, f in (('њ', 0.2), ('œ', 0.4), ('ĳ', 0.35)):
                a = raster(ch, wght, opsz)[int(700 * f)]
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertGreaterEqual(runs(a)[0][1] / n, 0.76)
            with self.subTest(ch='љ', wght=wght, opsz=opsz):
                self.assertGreaterEqual(runs(raster('љ', wght, opsz)[210])[1][1] / n, 0.76)

    def test_counters_open(self):
        for opsz in SIZES:
            for ch, f in (('Љ', 0.3), ('Њ', 0.3), ('Œ', 0.5), ('љ', 0.2), ('њ', 0.2), ('œ', 0.4)):
                r = runs(raster(ch, 900, opsz)[int(700 * f)])
                with self.subTest(ch=ch, opsz=opsz):
                    self.assertGreaterEqual(min(b[0] - a[0] - a[1] for a, b in zip(r, r[1:])), 40)

    def test_in_the_cell(self):
        hmtx = FONT['hmtx']
        for ch in [t[0] for t in TONOS] + list('ЉЊ№ĲŒљњœĳ') + [chr(c) for c in OXIA]:
            self.assertEqual(hmtx[CMAP[ord(ch)]][0], 600)
            for wght, opsz in each():
                a = raster(ch, wght, opsz)
                w = np.flatnonzero(a.any(0))
                with self.subTest(ch=ch, wght=wght, opsz=opsz):
                    self.assertLessEqual(np.ptp(w) + 1, 552)  # H's own ink is 541 at 900 / 8


if __name__ == '__main__':
    unittest.main()
