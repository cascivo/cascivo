"""Cascivo Mono release QA (fonts/COMPARISON-openmono.md cluster C): static instances, generated coverage, FreeType cells."""
import io
import json
import os
import re
import unittest

from fontTools.ttLib import TTFont

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
FONTS = os.path.join(ROOT, 'fonts')
TTF = os.path.join(FONTS, 'CascivoMono[opsz,wght].ttf')
CELL = 600
# keep in step with STATICS in family.py: the weights apps that ignore variable fonts get
STATICS = {'Thin': 100, 'Light': 300, 'Regular': 400, 'Medium': 500, 'Bold': 700, 'Black': 900}
STATICS.update({'Italic' if s == 'Regular' else f'{s}Italic': w for s, w in list(STATICS.items())})
RIBBI = {'Regular': 'Regular', 'Bold': 'Bold', 'Italic': 'Italic', 'BoldItalic': 'Bold Italic'}


def spaced(style):
    return style.replace('Italic', ' Italic').strip()


def variable(style):
    return TTF.replace('CascivoMono[', 'CascivoMono-Italic[') if 'Italic' in style else TTF


class Statics(unittest.TestCase):
    """C3: static TTFs cut from the variable font at opsz 14."""

    @classmethod
    def setUpClass(cls):
        cls.fonts = {s: TTFont(os.path.join(FONTS, f'CascivoMono-{s}.ttf')) for s in STATICS}

    def test_every_static_exists(self):
        have = {f[len('CascivoMono-'):-4] for f in os.listdir(FONTS) if f.startswith('CascivoMono-') and f.endswith('.ttf') and '[' not in f}
        self.assertEqual(have, set(STATICS))

    def test_advances_identical_across_statics(self):
        ref = None
        for style, font in self.fonts.items():
            adv = {n: a for n, (a, _) in font['hmtx'].metrics.items()}
            self.assertFalse({n: a for n, a in adv.items() if a not in (0, CELL)}, style)
            cmap = {cp: adv[g] for cp, g in font.getBestCmap().items()}
            if ref is None:
                ref = cmap
            self.assertEqual(cmap, ref, f'{style}: advances or cmap differ from Thin')

    def test_weights_and_names(self):
        for style, font in self.fonts.items():
            name = font['name']
            self.assertEqual(font['OS/2'].usWeightClass, STATICS[style], style)
            self.assertFalse('fvar' in font or 'gvar' in font, style)
            self.assertNotEqual(font['post'].isFixedPitch, 0, style)
            self.assertEqual(font['OS/2'].panose.bProportion, 9, style)
            self.assertEqual(name.getDebugName(6), f'CascivoMono-{style}')
            if style in RIBBI:
                self.assertEqual((name.getDebugName(1), name.getDebugName(2)), ('Cascivo Mono', RIBBI[style]))
                self.assertIsNone(name.getDebugName(16))
            else:  # legacy family per weight, typographic family groups them (Word lists one family)
                self.assertEqual((name.getDebugName(1), name.getDebugName(2)), (f'Cascivo Mono {style.removesuffix("Italic")}', 'Italic' if 'Italic' in style else 'Regular'))
                self.assertEqual((name.getDebugName(16), name.getDebugName(17)), ('Cascivo Mono', spaced(style)))
            self.assertEqual(bool(font['OS/2'].fsSelection & 0x20), style.startswith('Bold'), style)
            self.assertEqual(bool(font['OS/2'].fsSelection & 0x40), not (style.startswith('Bold') or 'Italic' in style), style)
            self.assertEqual(bool(font['OS/2'].fsSelection & 1), 'Italic' in style, style)

    def test_static_matches_variable_outline(self):
        from fontTools.pens.boundsPen import BoundsPen

        fonts = {path: TTFont(path) for path in map(variable, STATICS)}
        for style, font in self.fonts.items():
            vf = fonts[variable(style)]
            gs = vf.getGlyphSet(location={'wght': STATICS[style], 'opsz': 14})
            for ch in 'Hn0m|':
                want, got = BoundsPen(gs), BoundsPen(font.getGlyphSet())
                gs[vf.getBestCmap()[ord(ch)]].draw(want)
                font.getGlyphSet()[font.getBestCmap()[ord(ch)]].draw(got)
                for a, b in zip(want.bounds, got.bounds):
                    self.assertAlmostEqual(a, b, delta=1.5, msg=f'{style} {ch}')


class Coverage(unittest.TestCase):
    """C4: coverage.json is generated from the cmap at build; the docs quote it."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT, 'coverage.json')) as f:
            cls.data = json.load(f)
        cls.font = TTFont(TTF)

    def test_matches_the_font(self):
        cmap = self.font.getBestCmap()
        self.assertEqual(self.data['characters'], len(cmap))
        self.assertEqual(self.data['glyphs'], len(self.font.getGlyphOrder()))
        self.assertEqual(sum(self.data['blocks'].values()), len(cmap))

    def test_docs_quote_it(self):
        with open(os.path.join(ROOT, 'NOTES.md')) as f:
            text = f.read()
        found = re.findall(r'Coverage: ([\d,]+) characters, ([\d,]+) glyphs', text)
        self.assertTrue(found, 'NOTES.md has no "Coverage: N characters, M glyphs" line')
        for chars, glyphs in found:
            self.assertEqual((int(chars.replace(',', '')), int(glyphs.replace(',', ''))), (self.data['characters'], self.data['glyphs']))


class TerminalCells(unittest.TestCase):
    """C5: FreeType, hinted (TrueType interpreter v40, as Linux terminals run it) and unhinted, at 11-16 px: every Latin and box
    glyph advances exactly one rounded cell, and box lines cover their cell edge to edge, so a grid of them has no seam."""

    SIZES = range(11, 17)
    BOX = [chr(c) for c in (0x2500, 0x2502, 0x253C, 0x2550, 0x2551, 0x256C, 0x2501, 0x2503, 0x2588)]

    def faces(self):
        import freetype

        for path in (TTF, os.path.join(FONTS, 'CascivoMono-Regular.ttf'), os.path.join(FONTS, 'CascivoMono-Bold.ttf')):
            for hinted in (True, False):
                flags = freetype.FT_LOAD_RENDER | (freetype.FT_LOAD_NO_AUTOHINT if hinted else freetype.FT_LOAD_NO_HINTING)
                with open(path, 'rb') as f:
                    yield os.path.basename(path), hinted, freetype.Face(io.BytesIO(f.read())), flags

    def test_advance_is_one_rounded_cell(self):
        for name, hinted, face, flags in self.faces():
            for px in self.SIZES:
                face.set_pixel_sizes(0, px)
                cell = round(CELL * px / 1000)
                for cp in [*range(0x21, 0x7F), *map(ord, self.BOX)]:
                    face.load_char(chr(cp), flags)
                    adv = face.glyph.advance.x / 64
                    self.assertEqual(round(adv), cell, f'{name} hinted={hinted} {px}px U+{cp:04X}: {adv}')

    def test_box_lines_leave_no_seam(self):
        for name, hinted, face, flags in self.faces():
            for px in self.SIZES:
                face.set_pixel_sizes(0, px)
                cell = round(CELL * px / 1000)
                asc, desc = round(1000 * px / 1000), round(300 * px / 1000)  # the line box at line-height 1
                for ch in self.BOX:
                    face.load_char(ch, flags)
                    g, where = face.glyph, f'{name} hinted={hinted} {px}px U+{ord(ch):04X}'
                    across = ch in '─┼═╬━█'
                    down = ch in '│┼║╬┃█'
                    if across:
                        self.assertLessEqual(g.bitmap_left, 0, where)
                        self.assertGreaterEqual(g.bitmap_left + g.bitmap.width, cell, where)
                    if down:
                        self.assertGreaterEqual(g.bitmap_top, asc, where)
                        self.assertGreaterEqual(g.bitmap.rows - g.bitmap_top, desc, where)
