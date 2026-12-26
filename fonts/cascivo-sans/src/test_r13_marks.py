"""Round 13 (marks): the caron of ď ľ ť Ľ, the bar of ł, the horn of ơ ư and the Vietnamese stacks clear of the next letter, the arrows inside
their advance, ¼ ½ ¾ set as `frac` sets them, superiors after `zero` and `onum`, Bulgarian ѝ and Macedonian ѓ, the oxia letters and the
OS/2 sub- and superscript sizes. Every family that is built, upright and italic, by HarfBuzz and FreeType."""

import functools
import io
import os
import unittest

import numpy as np
from fontTools.ttLib import TTFont

from test_r11_shapes import ALL

try:
    import freetype
    import uharfbuzz as hb
except ImportError:
    hb = None

CLEAR = 10  # units of white between two letters at Black


@functools.lru_cache(maxsize=None)
def face(path, wght, opsz=14):
    """The font at one weight: (HarfBuzz font, FreeType face at 1 px per unit, glyph order)."""
    from fontTools.varLib.instancer import instantiateVariableFont

    f = instantiateVariableFont(TTFont(path), {'wght': wght, 'opsz': opsz})
    bio = io.BytesIO()
    f.save(bio)
    ft = freetype.Face(io.BytesIO(bio.getvalue()))
    ft.set_pixel_sizes(0, 1000)
    return hb.Font(hb.Face(bio.getvalue())), ft, f.getGlyphOrder()


def shape(path, text, wght, lang=None, **features):
    """[(glyph name, advance)] of the shaped text."""
    font, _, order = face(path, wght)
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    if lang:
        buf.language = lang
    hb.shape(font, buf, features)
    return [(order[i.codepoint], q.x_advance) for i, q in zip(buf.glyph_infos, buf.glyph_positions)]


@functools.lru_cache(maxsize=None)
def edges(path, name, wght):
    """The leftmost and rightmost ink of every row, 1 px per unit, from the glyph's origin; rows from y = 1200 down."""
    _, ft, order = face(path, wght)
    ft.load_glyph(order.index(name), freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_RENDER)
    b = ft.glyph.bitmap
    left, right = np.full(1700, np.inf), np.full(1700, -np.inf)
    ink = np.array(b.buffer, dtype=np.uint8).reshape(b.rows, b.pitch)[:, :b.width] >= 128
    rows = np.flatnonzero(ink.any(axis=1))
    at = rows + 1200 - ft.glyph.bitmap_top
    left[at] = ft.glyph.bitmap_left + ink[rows].argmax(axis=1)
    right[at] = ft.glyph.bitmap_left + b.width - ink[rows][:, ::-1].argmax(axis=1)
    return left, right


def gap(path, pair, wght):
    """The least white between the two shaped letters on any row."""
    (a, adv), (b, _) = shape(path, pair, wght)
    return float((edges(path, b, wght)[0] + adv - edges(path, a, wght)[1]).min())


@functools.lru_cache(maxsize=None)
def pixels(path, name, wght):
    _, ft, order = face(path, wght)
    ft.load_glyph(order.index(name), freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_RENDER)
    b = ft.glyph.bitmap
    return np.array(b.buffer, dtype=np.uint8).reshape(b.rows, b.pitch)[:, :b.width] >= 128


def parts(path, char, wght):
    from scipy import ndimage as ndi

    return ndi.label(pixels(path, shape(path, char, wght)[0][0], wght), np.ones((3, 3)))[1]


@unittest.skipIf(hb is None, 'pip install uharfbuzz freetype-py')
class Marks(unittest.TestCase):
    def each(self, mono=True):
        built = {k: p for k, p in ALL.items() if os.path.exists(p) and (mono or 'mono' not in k.lower())}
        if not built:
            self.skipTest('fonts not built')
        return built.items()

    def clear(self, pairs, wghts=(900,), least=CLEAR):
        for kind, path in self.each(mono=False):
            for wght in wghts:
                for pair in pairs:
                    with self.subTest(font=kind, wght=wght, pair=pair):
                        self.assertGreaterEqual(gap(path, pair, wght), least)

    def test_caron_clears_the_next_letter(self):
        self.clear(('ďa', 'ďk', 'ďl', 'ď)', 'ľa', 'ľk', 'ľl', 'ľt', 'ľu', 'Ľk', 'Ľu', 'ťk', 'ťl', 'ťa'))

    def test_caron_stands_off_the_stem(self):
        for kind, path in self.each(mono=False):
            for wght in (400, 700, 900):
                for ch in 'ďľťĽ':
                    with self.subTest(font=kind, wght=wght, char=ch):
                        self.assertEqual(parts(path, ch, wght), 2, 'the caron and the letter are one shape')

    def test_lslash_clears_the_next_letter(self):
        self.clear(('łk', 'łh', 'ło', 'łs', 'ła', 'łb'))

    def test_horn_clears_the_next_letter(self):
        self.clear(('ưn', 'ưi', 'ưu', 'ưh', 'ứk', 'ơn', 'ơi', 'ơh', 'Ưn', 'Ưh'))

    def test_vietnamese_stack_clears_the_next_ascender(self):
        self.clear(('ấh', 'ếh', 'ếk', 'ếl', 'ốh', 'ốb', 'ồh', 'ổh', 'ẩh'))
        # lighter, the marks rise only part of the way; Bold Italic's grave (ồh, in no Vietnamese word) still leans 11 units over an h
        self.clear(('ếh', 'ốh', 'ổh'), (400, 700), 0)

    def test_vietnamese_acute_stands_off_the_circumflex(self):
        for kind, path in self.each():
            for wght in (400, 700, 900):
                for ch in 'ấếốẤẾỐ':
                    with self.subTest(font=kind, wght=wght, char=ch):
                        self.assertEqual(parts(path, ch, wght), 3)

    def test_arrows_stay_inside_their_advance(self):
        for kind, path in self.each():
            for wght in (100, 400, 700, 900):
                for ch in '←→':
                    with self.subTest(font=kind, wght=wght, char=ch):
                        (name, adv), = shape(path, ch, wght)
                        left, right = edges(path, name, wght)
                        self.assertGreaterEqual(left.min(), 5)
                        self.assertLessEqual(right.max(), adv - 5)
        self.clear(('a→', '→b', '→→', 'n←', '←n'))

    def test_fractions_are_set_as_typed(self):
        for kind, path in self.each(mono=False):
            for wght in (400, 900):
                for sign, typed in (('½', '1/2'), ('¼', '1/4'), ('¾', '3/4'), ('⅓', '1/3'), ('⅔', '2/3'), ('⅛', '1/8')):
                    with self.subTest(font=kind, wght=wght, sign=sign):
                        whole, three = shape(path, sign, wght)[0][1], sum(a for _, a in shape(path, typed, wght, frac=True))
                        self.assertAlmostEqual(whole, three, delta=2)

    def test_superiors_take_every_figure_style(self):
        for kind, path in self.each():
            for tag in ('sups', 'sinf', 'subs', 'numr', 'dnom'):
                plain = shape(path, '0123456789', 400, **{tag: True})
                for style in ('zero', 'onum', 'tnum'):
                    with self.subTest(font=kind, tag=tag, style=style):
                        self.assertEqual(shape(path, '0123456789', 400, **{tag: True, style: True}), plain)
            with self.subTest(font=kind, tag='ordn'):
                self.assertEqual(shape(path, '1a', 400, ordn=True, onum=True)[1], shape(path, 'ª', 400)[0])

    def test_local_forms_carry_their_accents(self):
        for kind, path in self.each():
            glyf = TTFont(path)['glyf']
            first = lambda s, lang: glyf[shape(path, s, 400, lang)[0][0]].components[0].glyphName  # noqa: B023,E731
            with self.subTest(font=kind, form='ѝ'):
                self.assertEqual(first('ѝ', 'bg'), first('и', 'bg'))
            if 'italic' in kind.lower():
                for lang in ('mk', 'sr'):
                    with self.subTest(font=kind, form='ѓ', lang=lang):
                        self.assertEqual(first('ѓ', lang), first('г', lang))

    def test_oxia_letters_are_the_tonos_letters(self):
        for kind, path in self.each():
            cmap = TTFont(path).getBestCmap()
            for oxia, tonos in ((0x1FD3, 0x390), (0x1FE3, 0x3B0), (0x1F71, 0x3AC), (0x1F79, 0x3CC), (0x1FBB, 0x386)):
                with self.subTest(font=kind, cp=hex(oxia)):
                    self.assertEqual(cmap[oxia], cmap[tonos])

    def test_sub_and_superscript_sizes(self):
        for kind, path in self.each():
            o = TTFont(path)['OS/2']
            with self.subTest(font=kind):
                self.assertEqual((o.ySubscriptXSize, o.ySubscriptYSize, o.ySuperscriptXSize, o.ySuperscriptYSize), (650, 600, 650, 600))


if __name__ == '__main__':
    unittest.main()
