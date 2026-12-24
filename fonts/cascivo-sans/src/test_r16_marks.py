"""Round 16 (marks): an accent typed onto a letter that has one already (ọ̀, ṓ), heavy superior and inferior figures, Condensed's Vietnamese
stacks over an i's dot, the room around ΐ and ΰ, and the grave of ῒ and ῢ off its dots. Every family that is built, by HarfBuzz and FreeType."""

import functools
import os
import unicodedata
import unittest

import numpy as np
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

from composites import SANS_ROUND_16
from test_r11_shapes import ALL, runs
from test_r13_marks import CLEAR, edges, face, gap, hb, parts, pixels, shape

try:
    import freetype
except ImportError:
    freetype = None

# Yoruba and Igbo, Lithuanian, Navajo; the capitals too
TYPED_BELOW = ('ọ̀', 'ọ́', 'ẹ́', 'ẹ̀', 'ị̀', 'ụ́', 'ṣ́', 'ą́', 'ų̃', 'ę̃', 'į̃', 'ǫ́', 'Ọ̀', 'Ẹ́', 'Ọ́', 'Ą́')
TYPED_ABOVE = ('ṓ', 'ḗ', 'ė́', 'ū́', 'ǖ', 'ḯ', 'ế̄', 'ṍ', 'Ṓ', 'ọ̄́')
HEAVY = 25  # units of white between two raised figures at Black
FIGURES = ('²³', '²⁰', '⁴⁵', '⁸⁸', '₃₉', '₂₀')


@functools.lru_cache(maxsize=None)
def glyphs(path, wght):
    from fontTools.varLib.instancer import instantiateVariableFont

    return instantiateVariableFont(TTFont(path), {'wght': wght, 'opsz': 14})


def gap_at(path, pair, wght, opsz):
    """test_r13_marks.gap at another optical size: the least white between the two shaped letters on any row."""
    font, ft, _ = face(path, wght, opsz)
    buf = hb.Buffer()
    buf.add_str(pair)
    buf.guess_segment_properties()
    hb.shape(font, buf)
    sides = []
    for i in buf.glyph_infos:
        ft.load_glyph(i.codepoint, freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_RENDER)
        b = ft.glyph.bitmap
        ink = np.array(b.buffer, dtype=np.uint8).reshape(b.rows, b.pitch)[:, :b.width] >= 128
        sides.append({ft.glyph.bitmap_top - y: (ft.glyph.bitmap_left + r.argmax(), ft.glyph.bitmap_left + b.width - r[::-1].argmax()) for y, r in enumerate(ink) if r.any()})
    a, b = sides
    return min(b[y][0] + buf.glyph_positions[0].x_advance - a[y][1] for y in a.keys() & b.keys())


def placed(path, text, wght):
    """[(glyph name, (x0, y0, x1, y1))] of the shaped text, each glyph's ink where it is drawn."""
    font, _, order = face(path, wght)
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf)
    gs, x, out = glyphs(path, wght).getGlyphSet(), 0, []
    for i, q in zip(buf.glyph_infos, buf.glyph_positions):
        pen = BoundsPen(gs)
        gs[order[i.codepoint]].draw(pen)
        if pen.bounds:
            x0, y0, x1, y1 = pen.bounds
            dx, dy = x + q.x_offset, q.y_offset
            out.append((order[i.codepoint], (x0 + dx, y0 + dy, x1 + dx, y1 + dy)))
        x += q.x_advance
    return out


@unittest.skipIf(hb is None, 'pip install uharfbuzz freetype-py')
class Marks(unittest.TestCase):
    def each(self, mono=True):
        built = {k: p for k, p in ALL.items() if os.path.exists(p) and (mono or k != 'Mono')}
        if not built:
            self.skipTest('fonts not built')
        return built.items()

    def typed(self, kind, path, texts):
        for wght in (400, 900):
            for text in texts:
                with self.subTest(font=kind, wght=wght, text=text):
                    ink = placed(path, text, wght)
                    (_, base), marks = ink[0], ink[1:]
                    self.assertGreaterEqual(len(marks), 2, 'the letter did not come apart')
                    centre = (base[0] + base[2]) / 2
                    top = base[3]
                    # in typed order, each mark above stands on the last one, or beside a circumflex
                    marks.sort(key=lambda m: m[1][1])
                    for name, (x0, y0, x1, y1) in marks:
                        if y0 < 0:  # a mark below
                            continue
                        self.assertGreater(y0, base[3], f'{name} runs into the letter')
                        self.assertGreater(y1, top, f'{name} does not stand over the mark before it')
                        self.assertLess(abs((x0 + x1) / 2 - centre), 380, f'{name} stands off the letter')
                        top = y1

    def test_accent_typed_on_a_letter_with_a_mark_below(self):
        for kind, path in self.each():
            if kind.startswith('Sans') and 'typed' not in SANS_ROUND_16:
                continue
            self.typed(kind, path, TYPED_BELOW)

    def test_accent_typed_on_an_accented_letter(self):
        for kind, path in self.each():
            if not kind.startswith('Sans'):  # left out of Sans for its size (composites.SANS_TYPED_ABOVE)
                self.typed(kind, path, TYPED_ABOVE)

    def test_letters_without_a_typed_mark_stay_whole(self):
        for kind, path in self.each():
            for ch in 'ọẹịąųéōėếÅģďľ':
                with self.subTest(font=kind, char=ch):
                    self.assertEqual(len(shape(path, unicodedata.normalize('NFC', ch), 400)), 1)

    def test_latin_files_leave_the_typed_marks_out(self):
        for kind, path in self.each():
            latin = path.replace('[opsz,wght].ttf', '-Latin[opsz,wght].woff2')
            if os.path.exists(latin):
                gsub = TTFont(latin)['GSUB'].table
                with self.subTest(font=kind):
                    for rec in gsub.FeatureList.FeatureRecord:
                        if rec.FeatureTag == 'ccmp':
                            for i in rec.Feature.LookupListIndex:
                                for st in gsub.LookupList.Lookup[i].SubTable:
                                    st = getattr(st, 'ExtSubTable', st)
                                    self.assertNotIn('uni00E7', getattr(st, 'mapping', {}))
                                    self.assertFalse([c for c in getattr(st, 'InputCoverage', None) or [] if 'uni00E7' in c.glyphs])

    def test_heavy_superiors_and_inferiors_stand_apart(self):
        for kind, path in self.each(mono=False):
            for wght in (700, 900):
                for pair in FIGURES:
                    with self.subTest(font=kind, wght=wght, pair=pair):
                        self.assertGreaterEqual(gap(path, pair, wght), HEAVY)

    def test_condensed_stacks_clear_an_i_dot(self):
        for kind, path in self.each():
            if kind != 'Condensed':
                continue
            for opsz in (8, 14, 48):
                for wght in (400, 700, 900):
                    for pair in ('ồi', 'ổi', 'ối', 'ấi', 'ếi', 'ếh'):
                        with self.subTest(opsz=opsz, wght=wght, pair=pair):
                            self.assertGreaterEqual(gap_at(path, pair, wght, opsz), CLEAR)

    def test_dialytika_tonos_leaves_no_hole(self):
        # its dots may hang out of the advance as ϊ's and ϋ's do (DIALYTIKA_KEEP less far); the whole overhang was added
        for kind, path in self.each(mono=False):
            if kind == 'Sans' and 'dialytika' not in SANS_ROUND_16:
                continue
            if 'Italic' in kind:  # the same rule, but the slant puts other parts of the letter at its edges
                continue
            for wght in (400, 700, 900):
                for both, plain in (('ΐ', 'ϊ'), ('ΰ', 'ϋ')):
                    with self.subTest(font=kind, wght=wght, char=both):
                        (a, adv), = shape(path, both, wght)
                        (b, adv_plain), = shape(path, plain, wght)
                        left, right = edges(path, a, wght)
                        left_plain, right_plain = edges(path, b, wght)
                        self.assertLessEqual(left.min(), left_plain.min() + 20)
                        self.assertLessEqual(adv - right.max(), adv_plain - right_plain.max() + 40)

    def test_condensed_dialytika_has_one_dot_size(self):
        for kind, path in self.each():
            if kind != 'Condensed':
                continue
            for wght in (400, 900):
                dot = []
                for ch in 'ΐϊ':  # ΰ's are the same glyph
                    m = pixels(path, shape(path, ch, wght)[0][0], wght)
                    left = np.flatnonzero(m[:, 2])  # the left dot is the leftmost ink
                    a, b = runs(m[(left[0] + left[-1]) // 2])[0]
                    dot.append(int(b - a))
                with self.subTest(wght=wght):
                    self.assertAlmostEqual(*dot, delta=3)

    def test_grave_stands_off_the_dialytika(self):
        for kind, path in self.each(mono=False):
            for wght in (400, 700, 900):
                for ch, n in (('ῒ', 4), ('ῢ', 4), ('ΐ', 4), ('ΰ', 4)):
                    with self.subTest(font=kind, wght=wght, char=ch):
                        self.assertEqual(parts(path, ch, wght), n)


if __name__ == '__main__':
    unittest.main()
