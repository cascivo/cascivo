"""Round 22 gates, Serif: headlines (opsz 48) close up, text at 14 stays, and no lowercase pair touches from Regular to Black."""
import io
import string
import unittest

import freetype
import numpy as np
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

from test_r12 import FACES

LINE = 'Waveform analysis and typography in the quarterly report show that reviewers can approve every change'
FLOOR = 12  # units of white between two lowercase letters
_CUT = {}


class Cut:
    """One instance: shaped advances and the letters' edges, row by row, a pixel a unit."""

    def __init__(self, path, wght, opsz):
        buf = io.BytesIO()
        instantiateVariableFont(TTFont(path), {'wght': wght, 'opsz': opsz}).save(buf)
        self.font, self.ft, self.edges = hb.Font(hb.Face(buf.getvalue())), freetype.Face(io.BytesIO(buf.getvalue())), {}
        self.ft.set_pixel_sizes(0, 1000)

    def advances(self, text):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(self.font, buf, {'liga': False})
        return [p.x_advance for p in buf.glyph_positions]

    def rows(self, ch):
        self.ft.load_char(ch, freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_RENDER)
        b, slot = self.ft.glyph.bitmap, self.ft.glyph
        return np.array(b.buffer, dtype=np.uint8).reshape(b.rows, b.pitch)[:, :b.width] > 127, slot.bitmap_top, slot.bitmap_left

    def sides(self, ch):
        if ch not in self.edges:
            a, top, left = self.rows(ch)
            lo, hi = np.full(1600, np.inf), np.full(1600, -np.inf)
            at = slice(1200 - top, 1200 - top + len(a))
            some = a.any(1)
            lo[at] = np.where(some, left + a.argmax(1), np.inf)
            hi[at] = np.where(some, left + a.shape[1] - a[:, ::-1].argmax(1), -np.inf)
            self.edges[ch] = lo, hi
        return self.edges[ch]

    def white(self, a, b):
        return self.advances(a + b)[0] + (self.sides(b)[0] - self.sides(a)[1]).min()


def cut(path, wght, opsz):
    if (path, wght, opsz) not in _CUT:
        _CUT[path, wght, opsz] = Cut(path, wght, opsz)
    return _CUT[path, wght, opsz]


def mean(path, wght, opsz, text=LINE):
    a = cut(path, wght, opsz).advances(text)
    return sum(a) / len(a)


class Round22(unittest.TestCase):
    def test_headlines_close_up(self):
        # (now, before, Source Serif 4): words fell apart from about 28 px up
        most = {('roman', 400): 440, ('roman', 700): 475, ('roman', 900): 495,  # 483 / 495 / 511; 432 / 449 / 456
                ('italic', 400): 412, ('italic', 700): 460, ('italic', 900): 490}  # 432 / 475 / 497; 408 / 437 / 449
        for face, path in FACES:
            for wght in (400, 700, 900):
                with self.subTest(face=face, wght=wght):
                    self.assertLessEqual(mean(path, wght, 48), most[face, wght])

    def test_headline_figures_close_up(self):
        for face, path in FACES:  # 534 / 633; Source Serif 4 479 / 535
            for wght, most in ((400, 507), (900, 629)):
                with self.subTest(face=face, wght=wght):
                    self.assertLessEqual(mean(path, wght, 48, '0123456789'), most)

    def test_text_stays(self):
        for face, path in FACES:
            for wght, was in ((400, {'roman': 499.0, 'italic': 449.0}[face]),):
                with self.subTest(face=face, wght=wght):
                    self.assertAlmostEqual(mean(path, wght, 14), was, delta=0.6)

    def test_lowercase_pairs_apart(self):
        # Black's tt stood at 3 and ru at 5-9; tightening every weight alike closed ll nn hh there
        for face, path in FACES:
            for wght in (400, 500, 600, 700, 800, 900):
                c = cut(path, wght, 48)
                near = {a + b: int(w) for a in string.ascii_lowercase for b in string.ascii_lowercase if (w := c.white(a, b)) < FLOOR}
                with self.subTest(face=face, wght=wght):
                    self.assertEqual(near, {})

    def test_heavy_counters_stay_open(self):
        # the white between n's and m's inner foot serifs, 28 at Black: a narrower Regular must not close it
        for wght in (700, 800, 900):
            for ch in 'nmh':
                a, top, _ = cut(FACES[0][1], wght, 48).rows(ch)
                foot = np.flatnonzero(a[top - 20:top - 2].any(0))
                with self.subTest(ch=ch, wght=wght):
                    self.assertGreaterEqual(min(d for d in np.diff(foot) if d > 1) - 1, 26)


if __name__ == '__main__':
    unittest.main()
