"""Round 17 gates, Serif: S and s carry C's beaks, j a head serif and a ball, y a ball."""
import unittest

import numpy as np
import uharfbuzz as hb

from test_r12 import ink, runs
from test_r13 import cases, contours

ALL, SIZES = (100, 250, 400, 550, 700, 850, 900), (8, 14, 48)  # between the masters too


_FACES = {}


def xheight(path, wght, opsz):
    return len(ink(path, 'x', wght, opsz))


def whites(col):
    """Lengths of the white runs shut in between ink on a line of pixels."""
    r = runs(col)
    return [b[0] - a[0] - a[1] for a, b in zip(r, r[1:])]


class Round17(unittest.TestCase):
    def test_s_has_vertical_beaks(self):
        # the ends were bare slanted cuts: the outer edge of a beak stands upright for a twelfth of the letter's height
        for face, path, wght, opsz in cases(ALL, SIZES):
            if face == 'italic':
                continue
            for ch in 'SsЅѕ':
                a = ink(path, ch, wght, opsz)
                h = len(a)
                for name, half in (('top', a[:, ::-1]), ('foot', a[::-1])):
                    edge = np.array([np.flatnonzero(r)[0] if r.any() else 9999 for r in half[int(h * 0.1):int(h * 0.3)]])
                    longest = max(n for _, n in runs(np.concatenate(([False], abs(np.diff(edge)) < 1))))
                    with self.subTest(ch=ch, wght=wght, opsz=opsz, end=name):
                        self.assertGreaterEqual(longest, h / 12)

    def test_s_stays_open(self):
        # the white between a beak and the spine (Source Serif 4 at 900, opsz 8 to 48: S 85-155, s 44-69)
        for face, path, wght, opsz in cases((400, 700, 800, 900), SIZES):
            if face == 'italic':
                continue
            for ch, least in (('S', 100), ('s', 34)):
                a = ink(path, ch, wght, opsz)
                for end, b in (('top', a[:, ::-1]), ('foot', a[::-1])):
                    x = np.flatnonzero(b[int(len(b) * 0.24)])[0] + (30 if wght > 400 else 20)
                    with self.subTest(ch=ch, wght=wght, opsz=opsz, end=end):
                        self.assertGreaterEqual(min(whites(b[:, x])), least)

    def test_j_has_the_head_of_i(self):
        # its glyph name is no letter to the AGL, so it was left bare
        for face, path, wght, opsz in cases(ALL, SIZES):
            xh = xheight(path, wght, opsz)
            i, j = ink(path, 'ı', wght, opsz), ink(path, 'ȷ', wght, opsz)
            shows = []
            for a in (i, j):
                stem = runs(a[xh // 2])[0]
                shows.append(stem[0] - min(runs(r)[0][0] for r in a[4:xh // 5]))
            with self.subTest(face=face, wght=wght, opsz=opsz):
                self.assertGreaterEqual(shows[0], 20)
                self.assertLessEqual(abs(shows[0] - shows[1]), 3)

    def test_tails_end_in_a_ball(self):
        # a cut-off stroke only rises from its end to the stem; behind a ball its upper edge dips first
        for face, path, wght, opsz in cases(ALL, SIZES):
            for ch in 'ȷy':
                a = ink(path, ch, wght, opsz)
                tail = a[xheight(path, wght, opsz):]
                left = np.flatnonzero(tail.any(0))[0]
                high = len(tail) - np.array([np.flatnonzero(c)[0] for c in tail.T[left:left + 160] if c.any()])  # the tail's upper edge
                with self.subTest(face=face, ch=ch, wght=wght, opsz=opsz):
                    self.assertGreaterEqual((np.maximum.accumulate(high) - high).max(), 3)

    def test_ball_clears_the_letter_before(self):
        for face, path, wght, opsz in cases((100, 400, 550, 700, 900), SIZES):
            for pair in ('gj', 'yj', 'jj', '(j', '[j', '{j', '/j', 'ij', 'gy', 'yy', 'qy', '(y', 'ąj', 'çj', 'ąy'):
                with self.subTest(face=face, pair=pair, wght=wght, opsz=opsz):
                    self.assertGreaterEqual(gap(path, pair, wght, opsz), 6)


def gap(path, pair, wght, opsz):
    """Kerned white between two glyphs, the least over the rows both stand in."""
    if path not in _FACES:
        _FACES[path] = hb.Face(hb.Blob.from_file_path(path))
    f = hb.Font(_FACES[path])
    f.set_variations({'wght': wght, 'opsz': opsz})
    buf = hb.Buffer()
    buf.add_str(pair)
    buf.guess_segment_properties()
    hb.shape(f, buf)
    adv = buf.glyph_positions[0].x_advance * 1000 / _FACES[path].upem
    rows = np.arange(-260, 760, 4) + 0.5
    a, b = (crossings(contours(path, ch, wght, opsz), rows) for ch in pair)
    return min(adv + lo[0] - hi[1] for hi, lo in zip(a, b) if hi and lo)


def crossings(cs, rows):
    """(leftmost, rightmost) x of the outlines on every row, None where there are none."""
    out = []
    for y in rows:
        xs = []
        for c in cs:
            n = np.roll(c, -1, 0)
            hit = (c[:, 1] > y) != (n[:, 1] > y)
            xs += list(c[hit, 0] + (y - c[hit, 1]) / (n[hit, 1] - c[hit, 1]) * (n[hit, 0] - c[hit, 0]))
        out.append((min(xs), max(xs)) if xs else None)
    return out


if __name__ == '__main__':
    unittest.main()
