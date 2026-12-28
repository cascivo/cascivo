"""The major Mono round: 1 l I apart, terminal signs, joined operators (ss03) and the italic."""
import io
import os
import unittest

import numpy as np
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

import test_family as F

ITALIC = os.path.join(F.FONTS, 'CascivoMono-Italic[opsz,wght].ttf')
TOOLS = '▲▼△▽◂▴☐☑☒☆✘➜↳↕⇥⇤⏎⇧⌃⌥⌫⏵⏴⏸⏹◼◻⌈⌉⌊⌋\ue0a0\ue0a1\ue0a2'
STEADY = '▲▼△▽☐☑☒☆➜⇧⌃⌥⌫⏸\ue0a0\ue0a1\ue0a2'
JOINED = ['->', '<-', '<->', '=>', '<=>', '==', '===', '!=', '!==', '<=', '>=']
SLANT = np.tan(np.radians(10))


def outline(font, cp, loc):
    gs = font.getGlyphSet(location=loc)
    pen = DecomposingRecordingPen(gs)
    gs[font.getBestCmap()[cp] if isinstance(cp, int) else cp].draw(pen)
    return pen.value


def box(font, name, loc):
    gs = font.getGlyphSet(location=loc)
    pen = BoundsPen(gs)
    gs[name].draw(pen)
    return pen.bounds


class Upright(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        F.MonoFeatures.setUpClass()
        cls.f = F.MonoFeatures()
        cls.font, cls.cmap = cls.f.font, cls.f.cmap

    def pixels(self, ch, px):
        import freetype

        with open(os.path.join(F.FONTS, 'CascivoMono-Regular.ttf'), 'rb') as f:
            face = freetype.Face(io.BytesIO(f.read()))
        face.set_pixel_sizes(0, px)
        face.load_char(ch, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
        g, cell = face.glyph, np.zeros((px * 2, px * 2))
        rows = np.array(g.bitmap.buffer, dtype=float).reshape(g.bitmap.rows, g.bitmap.pitch)[:, :g.bitmap.width]
        y, x = px + px // 2 - g.bitmap_top, px // 2 + g.bitmap_left
        cell[y:y + rows.shape[0], x:x + rows.shape[1]] = rows
        return cell

    def test_look_alikes_apart(self):
        # share of the ink that differs, pixel by pixel: l and I stood at 0.13, l and i at 0.13 (JetBrains Mono 0.37 and 0.41)
        for px in (12, 13, 14):
            for a, b in ('lI', '1l', '1I', 'il'):
                p, q = self.pixels(a, px), self.pixels(b, px)
                self.assertGreaterEqual(np.abs(p - q).sum() / (p.sum() + q.sum()), 0.22, f'{a}{b} {px} px')

    def test_one_stands_on_a_foot_and_l_on_a_tail(self):
        h = F.MonoFont()
        F.MonoFont.setUpClass()
        for loc in F.LOCATIONS:
            foot, stem = (sum(h.ink_run(loc, '1', y=y)) * 4 for y in (20, 300))
            self.assertGreaterEqual(foot, stem + 200, f'1 {loc}')
            b, run = h.bounds(loc, 'l'), h.ink_run(loc, 'l', y=20)
            stem = h.ink_run(loc, 'l', y=300)
            self.assertGreaterEqual(run.index(True), stem.index(True), f'l has no foot left of its stem {loc}')
            self.assertGreaterEqual(b[2] - 4 * (len(stem) - stem[::-1].index(True)), 150, f'l tail {loc}')

    def test_slabbed_l_is_kept(self):
        plain, slabbed = self.f.shape('l\u013a')[0], self.f.shape('l\u013a', features={'cv05': True})[0]
        self.assertFalse(set(plain) & set(slabbed))
        for a, b in zip(plain, slabbed):  # ĺ follows; the slab's foot reaches left of the stem, the default's does not
            foot = [min(x for _, args in outline(self.font, n, {'wght': 400, 'opsz': 14}) for x, y in args if y < 30) for n in (a, b)]
            self.assertLess(foot[1], foot[0] - 60)

    def test_small_operators_stay_put(self):
        # closed up they were blots at 12-13 px, and `!==` left a hole before it
        for seq in ('::', '|>', '<|', '!=', '!==', '||'):
            self.assertEqual(self.f.shape(f'a {seq} b')[0], [self.cmap[ord(c)] for c in f'a {seq} b'], seq)

    def test_terminal_signs(self):
        self.assertFalse([hex(ord(c)) for c in TOOLS if ord(c) not in self.cmap])
        latin = TTFont(os.path.join(F.FONTS, 'CascivoMono-Latin[opsz,wght].woff2')).getBestCmap()
        # ▲ ▼ ↕ are cascivo's own component signs: every family's slice has them (round 19)
        self.assertFalse([c for c in TOOLS if ord(c) in latin and c not in '▲▼↕'], 'in the Latin slice')
        for loc in F.LOCATIONS:
            for c in TOOLS:
                b = box(self.font, self.cmap[ord(c)], loc)
                self.assertTrue(0 <= b[0] and b[2] <= F.CELL and F.DESC <= b[1] and b[3] <= F.ASC, f'{c} {loc} {b}')
        for c in STEADY:
            one = outline(self.font, ord(c), {'wght': 100, 'opsz': 14})
            self.assertEqual(one, outline(self.font, ord(c), {'wght': 900, 'opsz': 48}), c)

    def test_joined_operators(self):
        plain = [self.cmap[ord(c)] for c in '->']
        for seq in JOINED:  # off by default: the signs are not the ones ss03 draws
            self.assertFalse(set(self.f.shape(seq)[0]) & set(self.f.shape(seq, features={'ss03': True})[0]), seq)
        for loc in F.LOCATIONS:
            for seq in JOINED:
                names, adv = self.f.shape(f'a {seq} b', loc, {'ss03': True})
                names = names[2:-2]
                self.assertEqual(adv, [F.CELL] * (len(seq) + 4), seq)
                self.assertFalse(set(names) & {self.cmap[ord(c)] for c in seq}, f'{seq} {names}')
                bs = [box(self.font, n, loc) for n in names]
                for i, b in enumerate(bs):  # ink meets at every inner edge and stays off the outer ones
                    self.assertTrue(b[0] <= 0 if i else 0 < b[0], f'{seq}[{i}] {loc} {b}')
                    self.assertTrue(b[2] >= F.CELL if i + 1 < len(bs) else b[2] < F.CELL, f'{seq}[{i}] {loc} {b}')
                    self.assertTrue(-10 <= b[0] and b[2] <= F.CELL + 10, f'{seq}[{i}] {loc} {b}')
        for run in ('====', '-->', '<--', '<<=', '=>>', '!!=', '::='):
            self.assertEqual(self.f.shape(run, features={'ss03': True})[0], [self.cmap[ord(c)] for c in run], run)
        self.assertEqual(self.f.shape('- >', features={'ss03': True})[0], [plain[0], self.cmap[32], plain[1]])


class Italic(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.font, cls.up = TTFont(ITALIC), TTFont(F.TTF)
        cls.cmap = cls.font.getBestCmap()

    def test_names_and_metadata(self):
        f = self.font
        self.assertEqual((f['name'].getDebugName(1), f['name'].getDebugName(2)), ('Cascivo Mono', 'Italic'))
        self.assertEqual((f['post'].italicAngle, bool(f['OS/2'].fsSelection & 1), bool(f['head'].macStyle & 2)), (-10, True, True))
        self.assertNotEqual(f['post'].isFixedPitch, 0)
        for k in ('usWinAscent', 'usWinDescent'):
            self.assertEqual(getattr(f['OS/2'], k), getattr(self.up['OS/2'], k), k)
        for table, keys in (('hhea', ('ascent', 'descent', 'lineGap')), ('OS/2', ('sTypoAscender', 'sTypoDescender', 'sTypoLineGap'))):
            for k in keys:
                self.assertEqual(getattr(f[table], k), getattr(self.up[table], k), k)

    def test_same_characters_and_advances(self):
        self.assertEqual(set(self.cmap), set(self.up.getBestCmap()))
        hm, um, uc = self.font['hmtx'], self.up['hmtx'], self.up.getBestCmap()
        self.assertFalse([hex(c) for c in self.cmap if hm[self.cmap[c]][0] != um[uc[c]][0]])

    def test_features(self):
        got = {r.FeatureTag for r in self.font['GSUB'].table.FeatureList.FeatureRecord}
        self.assertEqual(got, F.GSUB_FEATURES - {'cv02', 'cv03'})  # its a and f are those

    def test_ss04_keeps_the_cell(self):
        import uharfbuzz as hb

        font = hb.Font(hb.Face(hb.Blob.from_file_path(ITALIC)))
        for loc in F.LOCATIONS:
            font.set_variations(loc)
            for seq in F.SS04:
                buf = hb.Buffer()
                buf.add_str(seq)
                buf.guess_segment_properties()
                hb.shape(font, buf, {'ss04': True})
                names = [self.font.getGlyphName(i.codepoint) for i in buf.glyph_infos]
                self.assertEqual(len(names), len(seq), seq)
                self.assertEqual([p.x_advance for p in buf.glyph_positions], [F.CELL] * len(seq), f'{seq} {loc}')
                self.assertNotEqual(names, [self.cmap[ord(c)] for c in seq], f'{seq}: ss04 did nothing')
                for n in names:
                    b = box(self.font, n, loc)
                    self.assertTrue(-60 <= b[0] and b[2] <= F.CELL + 60, f'{n} {loc} {b}')

    def test_the_grid_does_not_lean(self):
        # a frame, a graph or an operator in an italic run joins the upright beside it
        cps = [*range(0x2500, 0x25A0), *range(0x2801, 0x2900, 7), *range(0xE0A0, 0xE0A3), *range(0xE0B0, 0xE0B4), *map(ord, '●■▶→↓+=<>_—')]
        for w in (400, 700, 900):
            loc = {'wght': w, 'opsz': 14}
            for cp in cps:
                a, b = box(self.font, self.cmap[cp], loc), box(self.up, self.up.getBestCmap()[cp], loc)
                self.assertLessEqual(max(abs(p - q) for p, q in zip(a, b)), 0 if cp >= 0x2500 and cp not in map(ord, '●■▶') else 12, f'{chr(cp)} {w}')

    def test_letters_lean_around_the_cell(self):
        # stood up again, a letter is centred in its cell as the upright's is; leaning, it reaches out no further than the references' (0.13 em)
        for loc in F.LOCATIONS:
            for ch in 'HOnoxvXTIEae08A':
                pts = [(x - (y - 275) * SLANT, y) for _, args in outline(self.font, ord(ch), loc) for x, y in args]
                x = [p[0] for p in pts]
                self.assertLess(abs(min(x) + max(x) - F.CELL) / 2, 16, f'{ch} {loc}')
            for cp in F.LATIN & set(self.cmap):
                b = box(self.font, self.cmap[cp], loc)
                if b:
                    self.assertTrue(-70 <= b[0] and b[2] <= F.CELL + 75 and F.DESC <= b[1] and b[3] <= F.ASC, f'{chr(cp)} {loc} {b}')

    def test_drawn_not_slanted(self):
        loc = {'wght': 400, 'opsz': 14}
        closed = lambda f, c: sum(op == 'closePath' for op, _ in outline(f, ord(c), loc))  # noqa: E731
        self.assertLess(box(self.font, self.cmap[ord('f')], loc)[1], -100)  # f descends
        self.assertNotEqual(closed(self.font, 'a'), closed(self.up, 'a'))  # single-storey a
        for w in (100, 400, 900):  # i ends in the l's tail: nothing left of its stem at the foot
            loc = {'wght': w, 'opsz': 14}
            foot = [x for _, args in outline(self.font, ord('i'), loc) for x, y in args if y < 30]
            up = [x for _, args in outline(self.up, ord('i'), loc) for x, y in args if y < 30]
            self.assertGreater(min(foot), min(up) + 60, w)

    def test_marks_follow_their_letters(self):
        import uharfbuzz as hb

        font = hb.Font(hb.Face(hb.Blob.from_file_path(ITALIC)))
        for text in ('e\u0301', 'o\u0302\u0301', 'a\u0323'):
            buf = hb.Buffer()
            buf.add_str(text)
            buf.guess_segment_properties()
            hb.shape(font, buf, {'ccmp': False})
            self.assertEqual(sum(p.x_advance for p in buf.glyph_positions), F.CELL, text)
        for ch in 'áÉñ':  # over the letter, along the slant
            loc = {'wght': 400, 'opsz': 14}
            mids = []
            for font, s in ((self.font, SLANT), (self.up, 0)):
                pts = [q for _, args in outline(font, ord(ch), loc) for q in args]
                top = max(y for _, y in pts)
                mark = [x - (y - 275) * s for x, y in pts if y > top - 90]
                mids.append((min(mark) + max(mark)) / 2)
            self.assertLess(abs(mids[0] - mids[1]), 30, ch)

    def test_files(self):
        import ots

        self.assertEqual(ots.sanitize(ITALIC, os.devnull, capture_output=True).returncode, 0)
        self.assertLess(os.path.getsize(os.path.join(F.FONTS, 'CascivoMono-Italic[opsz,wght].woff2')), 120_000)
        latin = os.path.join(F.FONTS, 'CascivoMono-Italic-Latin[opsz,wght].woff2')
        self.assertLess(os.path.getsize(latin), 45_000)
        self.assertEqual(set(TTFont(latin).getBestCmap()), set(TTFont(latin.replace('-Italic', '')).getBestCmap()))


if __name__ == '__main__':
    unittest.main()
