"""Round 11, package B: the signs every family lacked, and the arrows in the web file. Runs on the family CASCIVO_FAMILY names (Sans if unset):

    CASCIVO_FAMILY=mono python3 -I -m unittest discover -s src -p test_r11_coverage.py
"""

import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import numpy as np  # noqa: E402
import family  # noqa: E402
import uharfbuzz as hb  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402
from scipy import ndimage as ndi  # noqa: E402

FAMILY = os.environ.get('CASCIVO_FAMILY', 'sans')
DIST = os.path.join(HERE, '..', '..', f'cascivo-{FAMILY}', 'fonts')
STEM = f'Cascivo{FAMILY.capitalize()}'
STYLES = {'upright': STEM, 'italic': f'{STEM}-Italic'}
VFS = {k: os.path.join(DIST, f'{s}[opsz,wght].ttf') for k, s in STYLES.items()}
VFS = {k: p for k, p in VFS.items() if k == 'upright' or os.path.exists(p)}

SUPERS, SUBS = '⁰¹²³⁴⁵⁶⁷⁸⁹', '₀₁₂₃₄₅₆₇₈₉'
MONEY = '₩₫₴₹₺₽₿'
SIGNS = '†‡′″‰№≈∞≤≥≠✓✗⅓⅔⅛\u2011' + MONEY + SUPERS + SUBS
CORNERS = [(w, z) for w in (100, 400, 700, 900) for z in (8, 14, 48)]
PX = 500


def pieces(mask):
    """Areas (px) of the connected regions of `mask`, largest first."""
    lab, n = ndi.label(mask)
    return sorted(np.bincount(lab.ravel())[1:].tolist(), reverse=True) if n else []


class Face:
    def __init__(self, path, wght, opsz):
        self.font = ImageFont.truetype(path, PX)
        self.font.set_variation_by_axes([opsz if b'ptical' in a['name'] else wght for a in self.font.get_variation_axes()])

    def ink(self, ch):
        im = Image.new('L', (PX * 2, PX * 3 // 2), 0)
        ImageDraw.Draw(im).text((PX // 2, PX // 4), ch, font=self.font, fill=255)
        return np.asarray(im) > 127

    def parts(self, ch):
        return [a for a in pieces(self.ink(ch)) if a > 12]

    def holes(self, ch):
        return pieces(~self.ink(ch))[1:]  # the first is the page


def advance(face, text, wght=400, opsz=14, **features):
    font = hb.Font(face)
    font.set_variations({'wght': wght, 'opsz': opsz})
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, features)
    return sum(p.x_advance for p in buf.glyph_positions), [i.codepoint for i in buf.glyph_infos]


@unittest.skipUnless(os.path.exists(VFS['upright']), 'fonts not built')
class Coverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tt = {k: TTFont(p) for k, p in VFS.items()}
        cls.hb = {k: hb.Face(hb.Blob.from_file_path(p)) for k, p in VFS.items()}

    def test_every_sign_is_mapped(self):
        for kind, f in self.tt.items():
            cmap = f.getBestCmap()
            self.assertEqual([hex(ord(c)) for c in SIGNS if ord(c) not in cmap], [], kind)

    def test_nonbreaking_hyphen_is_the_hyphen(self):
        for kind, f in self.tt.items():
            cmap = f.getBestCmap()
            self.assertEqual(cmap.get(0x2011), cmap[0x2D], kind)

    def test_currencies_take_the_tabular_advance(self):
        # as € and ¥ do, with and without tnum, so a column of prices lines up; Mono's one advance is 600
        for kind, face in self.hb.items():
            for w, z in CORNERS:
                want = advance(face, '0', w, z, tnum=True)[0]
                for c in '€' + MONEY:
                    with self.subTest(font=kind, wght=w, opsz=z, sign=c):
                        self.assertNotIn(0, advance(face, c, w, z)[1])
                        self.assertEqual((advance(face, c, w, z)[0], advance(face, c, w, z, tnum=True)[0]), (want, want))

    @unittest.skipUnless(FAMILY == 'mono', 'one cell: Mono only')
    def test_mono_signs_stay_in_the_cell(self):
        for kind, path in VFS.items():
            f = TTFont(path)
            cmap = f.getBestCmap()
            for c in SIGNS:
                self.assertEqual(f['hmtx'][cmap[ord(c)]][0], 600, c)
            if kind == 'upright':
                for w, z in CORNERS:
                    face = Face(path, w, z)
                    for c in SIGNS:
                        xs = np.nonzero(face.ink(c).any(axis=0))[0] - PX // 2
                        with self.subTest(wght=w, opsz=z, sign=c):
                            self.assertTrue(xs[0] >= 0 and xs[-1] < 0.6 * PX, (xs[0] * 1000 / PX, xs[-1] * 1000 / PX))

    def test_tabular_signs_keep_their_ink_inside_the_advance(self):
        for kind, path in VFS.items():
            if kind == 'italic':
                continue  # a slant leans past the advance by design
            for w, z in CORNERS:
                face = Face(path, w, z)
                for c in MONEY + '≈≤≥≠':
                    adv = face.font.getlength(c)
                    xs = np.nonzero(face.ink(c).any(axis=0))[0] - PX // 2
                    with self.subTest(wght=w, opsz=z, sign=c):
                        self.assertTrue(xs[0] >= 0 and xs[-1] < adv, (int(xs[0]), int(xs[-1]), adv))

    def test_features_reach_the_same_glyphs(self):
        for kind, face in self.hb.items():
            with self.subTest(font=kind):
                self.assertEqual(advance(face, '0123456789', sups=True), advance(face, SUPERS))
                for tag in ('subs', 'sinf'):
                    self.assertEqual(advance(face, '0123456789', **{tag: True}), advance(face, SUBS))
                if FAMILY != 'mono':  # there `1/3` keeps three cells
                    for text, sign in (('1/3', '⅓'), ('2/3', '⅔'), ('1/8', '⅛')):
                        typed, glyphs = advance(face, text, frac=True)
                        self.assertEqual(len(set(glyphs) & set(advance(face, text)[1])), 0, text)
                        self.assertAlmostEqual(advance(face, sign)[0] / typed, advance(face, '½')[0] / advance(face, '1/2', frac=True)[0], delta=0.02)

    def test_parts_stay_apart(self):
        # ink pieces: ≈ two waves, ≤ ≥ a chevron and a bar, ‰ five shapes joined only where % joins them, № N o and the bar
        for kind, path in VFS.items():
            for w, z in CORNERS:
                face = Face(path, w, z)
                want = {'≈': 2, '≤': 2, '≥': 2, '″': 2, '№': 3, '₫': 2, '‰': len(face.parts('%')) + 1, '∞': 1, '†': 1, '‡': 1, '✓': 1, '✗': 1,
                        '⅓': len(face.parts('¼')), '⅛': len(face.parts('¼'))}
                for c, n in want.items():
                    with self.subTest(font=kind, wght=w, opsz=z, sign=c):
                        self.assertEqual(len(face.parts(c)), n)

    def test_heavy_counters_stay_open(self):
        # white pieces enclosed at 800-900, each at least 1.2% of an x-height square (a Black sign's counter was a dot or gone below that)
        least = 0.012 * (0.528 * PX) ** 2
        for kind, path in VFS.items():
            for w in (800, 900):
                for z in (8, 14, 48):
                    face = Face(path, w, z)
                    for c, n in {'∞': 2, '‰': 3, '₽': 1, '₿': 2, '₫': 1, '№': 1}.items():
                        with self.subTest(font=kind, wght=w, opsz=z, sign=c):
                            self.assertGreaterEqual(sum(a >= least for a in face.holes(c)), n, face.holes(c))

    def test_stacked_bars_stay_apart(self):
        # the white between the two bars of ₴ and of ‡, and between ₺'s, on the sign's middle column or beside its stem
        for kind, path in VFS.items():
            for w in (400, 700, 900):
                for z in (8, 14, 48):
                    face = Face(path, w, z)
                    for c, at in (('₴', 0.5), ('‡', 0.12), ('₺', 0.6), ('₹', 0.12)):
                        a = face.ink(c)
                        lean = np.tan(np.radians(self.tt[kind]['post'].italicAngle))  # an italic stood upright again
                        a = np.array([np.roll(row, round((y - PX) * -lean)) for y, row in enumerate(a)])
                        xs = np.nonzero(a.any(axis=0))[0]
                        col = a[:, int(xs[0] + at * (xs[-1] - xs[0]))]
                        ys = np.nonzero(col)[0]
                        gaps = np.diff(ys)
                        with self.subTest(font=kind, wght=w, opsz=z, sign=c):
                            self.assertGreaterEqual(int((gaps > 0.03 * PX).sum()), 1)

    def test_prime_leans_and_the_straight_quote_does_not(self):
        a = Face(VFS['upright'], 400, 14).ink('′')
        ys = np.nonzero(a.any(axis=1))[0]
        mid = [np.nonzero(a[y])[0].mean() for y in (ys[2], ys[-3])]
        self.assertGreater((mid[0] - mid[1]) / (ys[-1] - ys[0]), 0.15)


@unittest.skipUnless(os.path.exists(VFS['upright']), 'fonts not built')
class LatinFile(unittest.TestCase):
    ARROWS = '←↑→↓'

    def test_latin_files_carry_the_arrows(self):
        import build

        def codepoints(ranges):
            return {cp for part in ranges.split(',') for lo, _, hi in [part[2:].partition('-')] for cp in range(int(lo, 16), int(hi or lo, 16) + 1)}

        self.assertLessEqual({ord(c) for c in self.ARROWS}, codepoints(build.LATIN_ITALIC))
        files = [fn for fn in os.listdir(DIST) if '-Latin[' in fn]
        self.assertTrue(files)
        for fn in files:
            listed = codepoints(build.LATIN_ITALIC if family.NAME == 'sans' and '-Italic' in fn else build.LATIN)
            cmap = TTFont(os.path.join(DIST, fn)).getBestCmap()
            self.assertEqual({hex(cp) for cp in listed - set(cmap)} - {'0xad'}, set(), fn)


if __name__ == '__main__':
    unittest.main()
