"""Cascivo Mono gates: python3 -I -m unittest discover -s fonts/cascivo-mono/src"""
import os
import unittest

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
FONTS = os.path.join(ROOT, 'fonts')
TTF = os.path.join(FONTS, 'CascivoMono[opsz,wght].ttf')
SANS = os.path.join(ROOT, '..', 'cascivo-sans', 'fonts', 'CascivoSans[opsz,wght].ttf')
LATIN = set(range(0x20, 0x7F)) | set(range(0xA0, 0x100))
CELL = 600
ASC, DESC = 1000, -300  # the line box: a terminal's cell at line-height 1
BOX = set(range(0x2500, 0x25A0)) | set(range(0xE0B0, 0xE0B4))
TILING = BOX | set(range(0xE0B4, 0xE0B8)) | {0xE0C0, 0xE0C1}
ICONS = (set(range(0xE0A0, 0xE0A4)) | set(range(0xE0B0, 0xE0B8)) | {0xE0C0, 0xE0C1}
         | {0xE603, 0xE604, 0xE605, 0xE606, 0xE608, 0xE609, 0xE60B, 0xE60C, 0xE60E,
            0xE613, 0xE614, 0xE615, 0xE617, 0xE619, 0xE61F, 0xE620}
         | {0xE646, 0xE702, 0xE704, 0xE709, 0xE70F, 0xE711, 0xE712, 0xE718,
            0xE71C, 0xE71D, 0xE71E, 0xE723, 0xE724, 0xE732, 0xE736, 0xE737, 0xE738,
            0xE73A, 0xE73C, 0xE73E, 0xE73F, 0xE749, 0xE74E, 0xE754, 0xE755,
            0xE760, 0xE767, 0xE76D, 0xE76E, 0xE776, 0xE77D, 0xE798, 0xE7A4, 0xE7A8,
            0xE7AD, 0xE7B0, 0xE7B2, 0xE7BA, 0xE7C4, 0xE7C5, 0xE7CF, 0xE7D9, 0xE7EB, 0xE7F1,
            0xE80B, 0xE81B, 0xE81D, 0xE83A, 0xE8B7, 0xE8BD, 0xE8CA, 0xE8DA, 0xE8DC}
         | {0xF002, 0xF00C, 0xF00D, 0xF011, 0xF013, 0xF015, 0xF016, 0xF017, 0xF023, 0xF024,
            0xF060, 0xF061, 0xF062, 0xF063, 0xF07B, 0xF07C, 0xF0C2, 0xF0E7, 0xF120, 0xF121,
            0xF135, 0xF15B, 0xF1C0, 0xF1EB, 0xF233, 0xF401, 0xF407, 0xF417, 0xF418, 0xF419})
# every master and the corners between them (900 at opsz 8 adds both deltas), plus Bold, a terminal's other workhorse
# C1: the OpenType features the font ships, exactly. A feature added or dropped fails test_shipped_features until it is
# listed here on purpose (kern never joins GPOS_FEATURES).
GSUB_FEATURES = frozenset({'calt', 'case', 'ccmp', 'cv01', 'cv02', 'cv03', 'cv04', 'cv05', 'dnom', 'frac', 'lnum', 'locl', 'numr', 'onum', 'ordn', 'pnum', 'sinf', 'ss01', 'ss02', 'ss03', 'ss04',
                           'subs', 'sups', 'tnum', 'zero'})
GPOS_FEATURES = frozenset({'mark', 'mkmk'})
LOCATIONS = [{'wght': w, 'opsz': z} for w in (100, 400, 700, 900) for z in (8, 14, 48)]


def ink_pieces(path, ch, wght, opsz):
    """8-connected pieces of ink in the glyph (the engine's nonzero raster, 1 px per unit): a seam between two strokes splits one."""
    import sys

    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cascivo-sans', 'src'))
    import quality
    from scipy import ndimage

    glyph = TTFont(path).getBestCmap()[ord(ch)]
    return ndimage.label(quality.raster(path, glyph, wght, opsz), structure=[[1, 1, 1]] * 3)[1]


class MonoFont(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.font = TTFont(TTF)

    def test_loads_with_names(self):
        self.assertEqual(self.font['name'].getDebugName(1), 'Cascivo Mono')
        self.assertEqual(sorted(a.axisTag for a in self.font['fvar'].axes), ['opsz', 'wght'])

    def test_covers_sans_latin(self):
        want = LATIN & set(TTFont(SANS).getBestCmap()) if os.path.exists(SANS) else LATIN - {0xAD}
        missing = want - set(self.font.getBestCmap())
        self.assertFalse(missing, sorted(hex(c) for c in missing))

    def test_one_advance_at_every_weight(self):
        marks = None
        for w in (100, 400, 700, 900):
            for z in (8, 14, 48):
                inst = instantiateVariableFont(TTFont(TTF), {'wght': w, 'opsz': z})
                adv = {n: a for n, (a, _) in inst['hmtx'].metrics.items()}
                zero = {n for n, a in adv.items() if a == 0}
                bad = {n: a for n, a in adv.items() if a not in (0, CELL)}
                self.assertFalse(bad, f'wght {w} opsz {z}: {dict(list(bad.items())[:10])}')
                if marks is None:
                    marks = zero
                self.assertEqual(zero, marks, f'zero-width set moved at wght {w} opsz {z}')
        cmap = self.font.getBestCmap()
        for cp in LATIN & set(cmap):
            if cp != 0xAD:
                self.assertNotIn(cmap[cp], marks, hex(cp))

    def test_no_kerning(self):
        if 'GPOS' in self.font:
            tags = {r.FeatureTag for r in self.font['GPOS'].table.FeatureList.FeatureRecord}
            self.assertNotIn('kern', tags)

    def bounds(self, loc, ch):
        gs = self.font.getGlyphSet(location=loc)
        bp = BoundsPen(gs)
        gs[self.font.getBestCmap()[ord(ch) if isinstance(ch, str) else ch]].draw(bp)
        return bp.bounds

    def mid(self, loc, ch):
        b = self.bounds(loc, ch)
        return (b[1] + b[3]) / 2

    def width(self, loc, ch):
        b = self.bounds(loc, ch)
        return b[2] - b[0]

    def test_terminal_line_metrics(self):
        hhea, os2 = self.font['hhea'], self.font['OS/2']
        self.assertEqual((hhea.ascent, hhea.descent, hhea.lineGap), (ASC, DESC, 0))
        self.assertEqual((os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap), (ASC, DESC, 0))
        self.assertTrue(os2.fsSelection & 1 << 7, 'USE_TYPO_METRICS')
        hi = lo = 0
        for loc in LOCATIONS:
            gs = self.font.getGlyphSet(location=loc)
            for n in self.font.getGlyphOrder():
                bp = BoundsPen(gs)
                gs[n].draw(bp)
                if bp.bounds:
                    hi, lo = max(hi, bp.bounds[3]), min(lo, bp.bounds[1])
        # Windows clips to the win metrics: they hold every glyph, the box glyphs' overshoot and stacked accents included
        self.assertGreaterEqual(os2.usWinAscent, hi)
        self.assertGreaterEqual(os2.usWinDescent, -lo)

    def test_text_glyphs_inside_the_line_box(self):
        # the hhea line box holds ASCII, Latin-1 and the cell glyphs' cell (only the box lines' overshoot leaves it)
        for loc in LOCATIONS:
            for cp in sorted((LATIN | {0x2013, 0x2014, 0x2212}) & set(self.font.getBestCmap())):
                b = self.bounds(loc, cp)
                if b:
                    self.assertGreaterEqual(b[1], DESC, f'{chr(cp)} {loc}')
                    self.assertLessEqual(b[3], ASC, f'{chr(cp)} {loc}')

    def test_every_glyph_inside_its_cell(self):
        cmap = self.font.getBestCmap()
        adv = self.font['hmtx'].metrics
        for loc in LOCATIONS:
            gs = self.font.getGlyphSet(location=loc)
            for cp, n in cmap.items():
                if cp in TILING or adv[n][0] == 0:
                    continue
                bp = BoundsPen(gs)
                gs[n].draw(bp)
                if bp.bounds:
                    self.assertGreaterEqual(bp.bounds[0], 0, f'{n} U+{cp:04X} {loc}')
                    self.assertLessEqual(bp.bounds[2], CELL, f'{n} U+{cp:04X} {loc}')

    def test_box_drawing_spans_the_cell(self):
        reach = {'─': 'LR', '━': 'LR', '│': 'UD', '┃': 'UD', '┌': 'RD', '┐': 'LD', '└': 'RU', '┘': 'LU', '├': 'RUD', '┤': 'LUD',
                 '┬': 'LRD', '┴': 'LRU', '┼': 'LRUD', '═': 'LR', '║': 'UD', '╔': 'RD', '╝': 'LU', '╬': 'LRUD', '╭': 'RD', '╮': 'LD',
                 '╯': 'LU', '╰': 'RU'}
        for loc in LOCATIONS:
            for ch, arms in reach.items():
                x0, y0, x1, y1 = self.bounds(loc, ch)
                for d, ok in (('L', x0 <= 0), ('R', x1 >= CELL), ('U', y1 >= ASC), ('D', y0 <= DESC)):
                    if d in arms:
                        self.assertTrue(ok, f'{ch} {d} {loc}: {(x0, y0, x1, y1)}')
                # an arm that is not there stays off that edge
                for d, off in (('L', x0 > 0), ('R', x1 < CELL), ('U', y1 < ASC), ('D', y0 > DESC)):
                    if d not in arms:
                        self.assertTrue(off, f'{ch} {d} {loc}')
            # horizontal lines on one centre, so ─┼─ and ═╬═ meet
            ys = {ch: sum(self.bounds(loc, ch)[1::2]) / 2 for ch in '─━┄═'}
            self.assertEqual(len({round(v) for v in ys.values()}), 1, ys)

    def test_blocks_fill_the_cell(self):
        for loc in ({'wght': 400, 'opsz': 14}, {'wght': 700, 'opsz': 14}):
            self.assertEqual(self.bounds(loc, '█'), (0, DESC, CELL, ASC))
            upper, lower = self.bounds(loc, '▀'), self.bounds(loc, '▄')
            self.assertEqual((upper[3], lower[1]), (ASC, DESC))
            self.assertEqual(upper[1], lower[3], 'half blocks meet')
            for ch in '░▒▓▌▐▖▗▘▝':
                x0, y0, x1, y1 = self.bounds(loc, ch)
                self.assertTrue(0 <= x0 and x1 <= CELL and DESC <= y0 and y1 <= ASC, ch)

    def test_operators_share_the_math_axis(self):
        for loc in LOCATIONS:
            mid = {ch: self.mid(loc, ch) for ch in '-=+<>×÷−~–'}
            self.assertLess(max(mid.values()) - min(mid.values()), 4, f'{loc} {mid}')
            a = self.mid(loc, '*')
            self.assertLess(abs(a - mid['=']), 120, f'* centre {a} far off the operators\' axis {loc}')

    def test_rules_reach_the_cell_edges(self):
        for loc in LOCATIONS:
            b = self.bounds(loc, '|')
            # round 9: the delimiters' span, not the line box (over the whole box | read as the text cursor in `x |= y`)
            self.assertTrue(b[1] <= -180 and 840 <= b[3] <= ASC - 100, f'| {b} {loc}')
            for ch in '_—':
                b = self.bounds(loc, ch)
                self.assertEqual((b[0], b[2]), (0, CELL), f'{ch} {loc}')
            widths = [self.width(loc, ch) for ch in '-–—']
            self.assertTrue(widths[0] + 60 < widths[1] < widths[2] - 60, f'- – — lengths {widths} {loc}')

    def test_ambiguous_pairs_differ(self):
        from fontTools.pens.recordingPen import DecomposingRecordingPen

        def contours(ch):
            gs = self.font.getGlyphSet()
            pen = DecomposingRecordingPen(gs)
            gs[self.font.getBestCmap()[ord(ch)]].draw(pen)
            return sum(1 for op, _ in pen.value if op == 'closePath')

        self.assertGreater(contours('0'), contours('O'), 'dotted zero')
        for loc in ({'wght': 400, 'opsz': 14}, {'wght': 700, 'opsz': 14}):
            self.assertGreater(self.width(loc, 'r'), 0.7 * self.width(loc, 'n'), 'r arm reaches across the cell')

    def ink_run(self, loc, ch, y=None, x=None):
        """Units of ink along a horizontal (y=...) or vertical (x=...) line through the glyph, sampled every 4."""
        from fontTools.pens.pointInsidePen import PointInsidePen

        gs = self.font.getGlyphSet(location=loc)
        g = gs[self.font.getBestCmap()[ord(ch)]]
        pts = [(t, y) for t in range(0, CELL, 4)] if y is not None else [(x, t) for t in range(DESC, ASC, 4)]
        inside = []
        for pt in pts:
            pen = PointInsidePen(gs, pt)
            g.draw(pen)
            inside.append(pen.getResult())
        return inside

    def test_relations_on_the_math_axis(self):
        for loc in LOCATIONS:
            eq = self.mid(loc, '=')
            for ch in '≤≥≠':
                self.assertLess(abs(self.mid(loc, ch) - eq), 15, f'{ch} {loc}')

    def test_code_letters_fill_the_cell(self):
        for loc in LOCATIONS:
            # r has no foot serif (it read as a small-cap I): along the baseline it is one stem, n two
            self.assertLess(sum(self.ink_run(loc, 'r', y=20)), 0.6 * sum(self.ink_run(loc, 'n', y=20)), f'r foot {loc}')
            self.assertGreater(self.width(loc, 'f'), 0.6 * CELL, f'f {loc}')
            self.assertGreater(self.width(loc, 't'), 0.55 * CELL, f't {loc}')
            self.assertGreater(self.width(loc, '/'), 0.65 * CELL, f'/ {loc}')

    def test_dots_round_and_clear(self):
        for loc in LOCATIONS:
            b = self.bounds(loc, '.')
            d = b[2] - b[0]
            # a corner of the dot's box is white: round at Thin, a rounded square at Black, never Sans's sharp square
            self.assertFalse(self.ink_run(loc, '.', y=b[1] + d * 0.05)[int((b[0] + d * 0.05) // 4)], f'. corner {loc}')
            # ! keeps white between its stem and its dot (Black's touched)
            col = self.ink_run(loc, '!', x=CELL // 2)
            dot_top = col.index(True) + col[col.index(True):].index(False)
            gap = col[dot_top:].index(True)
            self.assertGreater(gap * 4, 40, f'! gap {loc}')

    def test_latin_slice_has_the_terminal_set(self):
        cmap = TTFont(os.path.join(FONTS, 'CascivoMono-Latin[opsz,wght].woff2')).getBestCmap()
        self.assertFalse((BOX | {0x2260, 0x2264, 0x2265}) - set(cmap))

    def test_no_ligatures(self):
        # terminals shape runs of text: a ligature merges cells. calt ships, but only moves ink inside each cell (test_calt_*)
        if 'GSUB' in self.font:
            tags = {r.FeatureTag for r in self.font['GSUB'].table.FeatureList.FeatureRecord}
            self.assertFalse(tags & {'liga', 'dlig', 'clig', 'rlig'}, tags)

    def test_shipped_features(self):
        for table, want in (('GSUB', GSUB_FEATURES), ('GPOS', GPOS_FEATURES)):
            got = {r.FeatureTag for r in self.font[table].table.FeatureList.FeatureRecord} if table in self.font else set()
            self.assertEqual(got, set(want), f'{table}: added {sorted(got - want)}, dropped {sorted(want - got)}')

    def test_monospace_metadata(self):
        # Windows' font mapper and terminals' font pickers list a font as monospaced by these, not by its advances (Font Bakery)
        self.assertNotEqual(self.font['post'].isFixedPitch, 0)
        self.assertEqual(self.font['OS/2'].panose.bProportion, 9)

    def test_ots(self):
        try:
            import ots
        except ImportError:
            self.skipTest('opentype-sanitizer not installed')
        r = ots.sanitize(TTF, os.devnull, capture_output=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_woff2_budget(self):
        self.assertLess(os.path.getsize(os.path.join(FONTS, 'CascivoMono[opsz,wght].woff2')), 120_000)
        self.assertLess(os.path.getsize(os.path.join(FONTS, 'CascivoMono-Latin[opsz,wght].woff2')), 45_000)


    # ---- round 6 regressions ----

    def stem(self, loc):
        """The l's stem in units: the ink across it at mid x-height, clear of its slabs."""
        return sum(self.ink_run(loc, 'l', y=300)) * 4

    def test_check_and_ballot_marks(self):
        # test runners and CLI status lines print ✓ ✗; they were tofu
        cmap = self.font.getBestCmap()
        self.assertTrue({0x2713, 0x2717} <= set(cmap))
        self.assertTrue({0x2713, 0x2717} <= set(TTFont(os.path.join(FONTS, 'CascivoMono-Latin[opsz,wght].woff2')).getBestCmap()))
        for loc in LOCATIONS:
            x = self.bounds(loc, 'X')
            for cp in (0x2713, 0x2717):
                b = self.bounds(loc, cp)
                self.assertTrue(0 < b[0] and b[2] < CELL and b[1] >= -5, f'{hex(cp)} {loc} {b}')
            # ✗ stays clear of the capital X: shorter, so `fail ✗` does not read `fail X`
            self.assertLess(self.bounds(loc, 0x2717)[3], x[3] * 0.9, loc)
            self.assertGreater(self.bounds(loc, 0x2713)[3], x[3] * 0.95, loc)

    def test_black_and_thin_stems(self):
        # Black's stem was 175 (a e g s 8 @ & filled at 14 px, darker than JetBrains Mono ExtraBold); Thin's 24 a grey hairline
        self.assertLessEqual(self.stem({'wght': 900, 'opsz': 14}), 168)
        # round 9: Thin's ink was 0.45x JetBrains Mono Thin's at 26 units; on the horizontals too, so contrast keeps its sign
        self.assertGreaterEqual(self.stem({'wght': 100, 'opsz': 14}), 34)
        loc = {'wght': 100, 'opsz': 14}
        self.assertGreaterEqual(sum(self.ink_run(loc, '-', x=CELL // 2)) * 4, 32)  # the hyphen: a horizontal

    def test_bar_lighter_than_the_stem(self):
        # | runs past the capitals and descenders; at 0.9 of the stem it outweighed the letters beside it
        for w in (400, 900):
            loc = {'wght': w, 'opsz': 14}
            self.assertLess(self.width(loc, '|'), self.stem(loc) * 0.8, w)

    def test_punctuation_dots_floor(self):
        # . , : read small at 400-700 against JetBrains Mono's (its Regular period 146)
        self.assertGreaterEqual(self.width({'wght': 400, 'opsz': 14}, '.'), 138)
        self.assertGreaterEqual(self.width({'wght': 100, 'opsz': 14}, '.'), 118)
        self.assertLessEqual(self.width({'wght': 900, 'opsz': 14}, '.'), 200)  # Black's i j dots were big already

    def test_delimiters_fill_the_cell(self):
        # round 7: Sans's proportional ( ) [ ] { } were 0.31-0.45 of the cell (JetBrains Mono's 0.41-0.72) and read as slivers
        for w in (100, 400, 900):
            loc = {'wght': w, 'opsz': 14}
            for chs, lo in (('()', 0.3), ('[]', 0.32), ('{}', 0.6)):  # before: 0.25-0.35, 0.29-0.35, 0.44-0.53
                for ch in chs:
                    self.assertGreaterEqual(self.width(loc, ch) / CELL, lo, f'{ch} at {w}')
                    b = self.bounds(loc, ch)
                    self.assertGreaterEqual(b[3], 780, f'{ch} top at {w}')  # over the ascenders, toward JetBrains Mono's 840
                    self.assertGreaterEqual(b[1], -200, f'{ch} foot at {w}')
            # the stems kept their weight: the bracket's stem and the brace's waist no heavier than n's stem
            self.assertLessEqual(self.left_run(loc, '[', 300), self.left_run(loc, 'l', 300) * 1.15, f'[ stem at {w}')

    def left_run(self, loc, ch, y):
        # width of the leftmost ink run on the horizontal y, from the outline (a 1-unit raster of the glyph at y)
        from fontTools.pens.recordingPen import DecomposingRecordingPen
        from fontTools.pens.pointInsidePen import PointInsidePen
        gs = self.font.getGlyphSet(location=loc)
        g = gs[self.font.getBestCmap()[ord(ch)]]
        rec = DecomposingRecordingPen(gs)
        g.draw(rec)
        xs = []
        for x in range(0, CELL, 2):
            pen = PointInsidePen(gs, (x, y))
            rec.replay(pen)
            xs.append(pen.getResult())
        start = xs.index(True)
        end = start + xs[start:].index(False) if False in xs[start:] else len(xs)
        return (end - start) * 2

    def test_tilde_caret_star_sized(self):
        # round 7: ~ was 530 x 160 of ink (flat), ^ 397 x 284 and * 402 wide (JetBrains Mono: 470 x 205, 440 x 390, 530)
        for w in (400, 900):
            loc = {'wght': w, 'opsz': 14}
            b = self.bounds(loc, '~')
            self.assertGreaterEqual((b[3] - b[1]) / (b[2] - b[0]), 0.4, f'~ at {w}')
            b = self.bounds(loc, '^')
            self.assertGreaterEqual(b[3] - b[1], 350, f'^ at {w}')
            self.assertGreaterEqual(self.width(loc, '*'), 440, f'* at {w}')
            self.assertLessEqual(abs(self.mid(loc, '~') - self.mid(loc, '-')), 4, f'~ off the axis at {w}')

    # ---- round 8 regressions ----

    def area(self, loc, ch, step=10):
        """Ink in grid samples (nonzero fill, so overlapping strokes count once): AreaPen double-counts the brace's two strokes."""
        from fontTools.pens.recordingPen import DecomposingRecordingPen
        from fontTools.pens.pointInsidePen import PointInsidePen
        gs = self.font.getGlyphSet(location=loc)
        rec = DecomposingRecordingPen(gs)
        gs[self.font.getBestCmap()[ord(ch)]].draw(rec)
        n = 0
        for x in range(0, CELL, step):
            for y in range(DESC, ASC, step):
                pen = PointInsidePen(gs, (x + step / 2, y + step / 2))
                rec.replay(pen)
                n += pen.getResult()
        return n

    def test_I_and_1_fill_the_cell(self):
        # I was 245-313 units wide (JetBrains Mono's 390), 1 212-327 (theirs 450): both floated in the cell, I beside l read alike
        for loc in LOCATIONS:
            self.assertGreaterEqual(self.width(loc, 'I'), 360, f'I {loc}')
            self.assertGreaterEqual(self.width(loc, '1'), 270 if loc['wght'] < 400 else 320, f'1 {loc}')

    def test_j_tail_reaches_its_slab(self):
        # j's hook stopped 75-80 units inside its top slab at 400-900 (j 0.7 of JetBrains Mono's width): the cell's left half was empty
        for loc in LOCATIONS:
            if loc['wght'] < 400:
                continue
            row = self.ink_run(loc, 'j', y=-150)
            self.assertLessEqual(row.index(True) * 4 - self.bounds(loc, 'j')[0], 30, f'j tail {loc}')

    def test_slash_weight(self):
        # / was 0.63 of JetBrains Mono's ink at Regular (a hairline beside the letters in `a/b`, `//`): its stroke across the axis
        for w, lo in ((400, 64), (700, 100), (900, 124)):  # before: 58, 90, 110
            loc = {'wght': w, 'opsz': 14}
            self.assertGreaterEqual(sum(self.ink_run(loc, '/', y=325)) * 4, lo, w)

    def test_hash_and_braces_not_blots(self):
        for z in (8, 14, 48):
            # Black's # was as dark as H (1.2x JetBrains Mono's), four full-pen strokes; now lighter at Black only
            self.assertLessEqual(self.area({'wght': 900, 'opsz': z}, '#') / self.area({'wght': 900, 'opsz': z}, 'H'), 0.92, z)
            self.assertGreaterEqual(self.area({'wght': 400, 'opsz': z}, '#') / self.area({'wght': 400, 'opsz': z}, 'H'), 0.95, z)
            for w in (700, 900):
                # the brace's curls filled in at Bold and Black (ink 1.55-1.63x the paren's, JetBrains Mono's about 1.2x)
                loc = {'wght': w, 'opsz': z}
                self.assertLessEqual(self.area(loc, '{') / self.area(loc, '('), 1.15, f'{{ {loc}')

    def test_woff2_hmtx_transformed(self):
        # one advance and lsb = xMin everywhere: WOFF2's hmtx transform lets the decoder rebuild both (free bytes)
        for fn in ('CascivoMono[opsz,wght].woff2', 'CascivoMono-Latin[opsz,wght].woff2'):
            f = TTFont(os.path.join(FONTS, fn))
            self.assertEqual(f.reader.tables['hmtx'].transformVersion, 1, fn)
            ttf = TTFont(TTF) if fn.startswith('CascivoMono[') else None
            if ttf:
                self.assertEqual(f['hmtx'].metrics, ttf['hmtx'].metrics)


    # ---- round 9 regressions ----

    def test_star_and_grave_weight(self):
        # * was 455 wide at 400 (0.72x JetBrains Mono's ink): a speck in `a * b` at 12 px
        self.assertGreaterEqual(self.width({'wght': 400, 'opsz': 14}, '*'), 490)
        # ` at Black was 1.36x JetBrains Mono's ink, the darkest mark in a template literal: under 1.5x Regular's width, and shorter
        g4, g9 = (self.bounds({'wght': w, 'opsz': 14}, '`') for w in (400, 900))
        self.assertLess(g9[2] - g9[0], (g4[2] - g4[0]) * 1.5)
        self.assertLess(g9[3] - g9[1], g4[3] - g4[1])

    def test_y_arms_meet_stem(self):
        # the arms' cut stood over the stem's top at 400-900 (a white seam); the stem now runs up into them (glyphs._Y)
        for w in (100, 400, 700, 800, 900):
            for o in (8, 14, 48):
                for ch in 'YKXVWAkxyvw':
                    self.assertEqual(ink_pieces(TTF, ch, w, o), 1, (ch, w, o))


if __name__ == '__main__':
    unittest.main()

    # ---- round 10 regressions: ~ quotes and dots 0.69-0.75x JetBrains Mono's ink at Regular, f's left arm and r's arm short ----

    def test_tilde_pen(self):
        for w in (100, 400, 900):
            loc = {'wght': w, 'opsz': 14}
            run = sum(self.ink_run(loc, '~', x=CELL // 2)) * 4
            self.assertGreaterEqual(run, self.stem(loc) * 0.85, f'~ at the middle of the wave, {w}')  # before 0.73-0.89 of the stem

    def test_straight_quotes_heavier(self):
        loc = {'wght': 400, 'opsz': 14}
        self.assertGreaterEqual(self.width(loc, "'"), self.stem(loc) * 1.2)  # before 92 on an 84 stem
        self.assertGreaterEqual(self.width(loc, '"'), 280)  # before 256

    def test_regular_dot_floor(self):
        self.assertGreaterEqual(self.width({'wght': 400, 'opsz': 14}, '.'), 150)  # before 142
        self.assertGreaterEqual(self.width({'wght': 100, 'opsz': 14}, '.'), 136)  # before 129

    def test_f_crossbar_reaches_left(self):
        from fontTools.pens.pointInsidePen import PointInsidePen

        for w in (400, 700, 900):
            loc = {'wght': w, 'opsz': 14}
            gs = self.font.getGlyphSet(location=loc)
            g = gs[self.font.getBestCmap()[ord('f')]]

            def span(y):
                xs = []
                for x in range(0, CELL, 4):
                    pen = PointInsidePen(gs, (x, y))
                    g.draw(pen)
                    if pen.getResult():
                        xs.append(x)
                return xs[0], xs[-1]

            stem, bar = span(200), span(520)
            left, right = stem[0] - bar[0], bar[1] - stem[1]
            self.assertGreaterEqual(left, 0.8 * right, f'f arms {left} / {right} at {w}')  # before 120 / 176 at 400

    def test_r_arm_longer(self):
        loc = {'wght': 400, 'opsz': 14}
        self.assertGreaterEqual(self.width(loc, 'r'), 420)  # before 398

    def test_icons_present(self):
        cmap = self.font.getBestCmap()
        self.assertFalse(ICONS - set(cmap), sorted(hex(c) for c in ICONS - set(cmap)))

    def test_icons_one_advance(self):
        cmap = self.font.getBestCmap()
        adv = self.font['hmtx'].metrics
        for cp in ICONS:
            self.assertEqual(adv[cmap[cp]][0], CELL, f'U+{cp:04X}')

    def test_icons_inside_cell(self):
        cmap = self.font.getBestCmap()
        for loc in LOCATIONS:
            gs = self.font.getGlyphSet(location=loc)
            for cp in ICONS - TILING:
                bp = BoundsPen(gs)
                gs[cmap[cp]].draw(bp)
                if bp.bounds:
                    self.assertGreaterEqual(bp.bounds[0], -1, f'U+{cp:04X} {loc}')
                    self.assertLessEqual(bp.bounds[2], CELL + 1, f'U+{cp:04X} {loc}')

    def test_icons_have_ink(self):
        cmap = self.font.getBestCmap()
        gs = self.font.getGlyphSet(location={'wght': 400, 'opsz': 14})
        for cp in ICONS:
            bp = BoundsPen(gs)
            gs[cmap[cp]].draw(bp)
            self.assertIsNotNone(bp.bounds, f'U+{cp:04X} is empty')
            x0, y0, x1, y1 = bp.bounds
            self.assertGreater(x1 - x0, 20, f'U+{cp:04X} too narrow')
            self.assertGreater(y1 - y0, 20, f'U+{cp:04X} too short')

    def test_powerline_dividers_tile(self):
        cmap = self.font.getBestCmap()
        for loc in LOCATIONS:
            gs = self.font.getGlyphSet(location=loc)
            for cp in (0xE0B4, 0xE0B5, 0xE0B6, 0xE0B7, 0xE0C0, 0xE0C1):
                bp = BoundsPen(gs)
                gs[cmap[cp]].draw(bp)
                x0, y0, x1, y1 = bp.bounds
                self.assertGreaterEqual(y1, ASC - 50, f'U+{cp:04X} top {loc}')
                self.assertLessEqual(y0, DESC + 50, f'U+{cp:04X} bottom {loc}')


# ------------------------------------------------------------------------------------------------
# Cluster B (fonts/COMPARISON-openmono.md): B1 character variants, B3 reposition-only calt

CALT = ['==', '===', '<=', '>=', '=>', '->', '<-', '<->', '<=>', '//', '&&']  # test_mono_major: the ones that no longer move
SS04 = ['->', '=>', '<-', '<->', '<=>', '<=', '>=', '!=', '!==', '==', '===', '//', '::', '||', '|>', '<|',
        '<<', '>>', '<<<', '>>>', '<>', '..', '...', '??', '?.', '++', '**', '/*', '*/', '///',
        '+=', '-=', '*=', '/=', ':::', ':=', '|||', '->>', '-->', '--', '---', '+++', '***', '==>',
        '..<', '?:', '::=', '<!--', 'www', '%%', '<~~', '~>', '<~', '||=', '&&=', '&&']
CODE = ['if (a == b && c != d) return x->y;', 'let v = a <= b || c >= d; f = (x) => x * 2;', 'std::vector<int> v; // ok',
        'x |> f |> g; a <| b; p <=> q; a === b !== c; l <- r; <-> ===', 'https://example.com --> <!-- ==== ::: /// &&&']


class MonoFeatures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import uharfbuzz as hb

        cls.font = TTFont(TTF)
        cls.cmap = cls.font.getBestCmap()
        cls.blob = hb.Blob.from_file_path(TTF)

    def shape(self, text, loc=None, features=None):
        import uharfbuzz as hb

        font = hb.Font(hb.Face(self.blob))
        font.set_variations(loc or {'wght': 400, 'opsz': 14})
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(font, buf, features or {})
        names = [self.font.getGlyphName(i.codepoint) for i in buf.glyph_infos]
        return names, [p.x_advance for p in buf.glyph_positions]

    def ink(self, loc, name):
        gs = self.font.getGlyphSet(location=loc)
        bp = BoundsPen(gs)
        gs[name].draw(bp)
        return bp.bounds

    def test_calt_outputs_keep_one_advance_and_cell(self):
        for loc in LOCATIONS:
            for seq in CALT:
                names, adv = self.shape(seq, loc)
                self.assertEqual(len(names), len(seq), seq)
                self.assertEqual(adv, [CELL] * len(seq), f'{seq} {loc}')
                self.assertNotEqual(names, [self.cmap[ord(c)] for c in seq], f'{seq}: calt did nothing')
                for n in names:
                    b = self.ink(loc, n)
                    self.assertGreaterEqual(b[0], 0, f'{n} {loc}')
                    self.assertLessEqual(b[2], CELL, f'{n} {loc}')

    def test_default_text_unchanged_except_calt(self):
        text = ''.join(chr(c) for c in range(0x21, 0x7F)) + ' ' + ' '.join(CODE)
        plain = [self.cmap[ord(c)] for c in text]
        off, adv = self.shape(text, features={'calt': False})
        self.assertEqual(off, plain)
        self.assertEqual(set(adv), {CELL})
        on, adv = self.shape(text)
        self.assertEqual(set(adv), {CELL})
        moved = {text[i] for i, (a, b) in enumerate(zip(on, plain)) if a != b}
        self.assertTrue(moved)
        self.assertLessEqual(moved, set('=<>-/&'), moved)

    def test_no_nested_components(self):
        # Font Bakery found-nested-components: the colon nudges once referenced the composite colon
        glyf = self.font['glyf']
        nested = sorted(n for n in self.font.getGlyphOrder() if glyf[n].isComposite()
                        and any(glyf[c.glyphName].isComposite() for c in glyf[n].components))
        self.assertEqual(nested, [])

    def test_calt_leaves_runs_alone(self):
        # longer runs are rules and arrows of their own (==== --> ///): no partial match inside them
        for run in ('====', '-->', '<--', '///', ':::', '&&&', '|||', '<<=', '=>>', '!!='):
            self.assertEqual(self.shape(run)[0], [self.cmap[ord(c)] for c in run], run)

    def test_calt_closes_gaps(self):
        loc = {'wght': 400, 'opsz': 14}

        def gap(names):
            a, b = self.ink(loc, names[0]), self.ink(loc, names[1])
            return CELL + b[0] - a[2]

        for seq in ('==', '->', '//'):
            before = gap([self.cmap[ord(c)] for c in seq])
            after = gap(self.shape(seq, loc)[0])
            self.assertLessEqual(after, 0.6 * before, f'{seq} {before} -> {after}')
            self.assertGreaterEqual(after, 30, f'{seq} touches: {after}')

    def test_ss04_outputs_keep_one_advance_and_cell(self):
        for loc in LOCATIONS:
            for seq in SS04:
                names, adv = self.shape(seq, loc, {'ss04': True})
                self.assertEqual(len(names), len(seq), seq)
                self.assertEqual(adv, [CELL] * len(seq), f'{seq} {loc}')
                self.assertNotEqual(names, [self.cmap[ord(c)] for c in seq], f'{seq}: ss04 did nothing')
                for n in names:
                    b = self.ink(loc, n)
                    self.assertGreaterEqual(b[0], -60, f'{n} {loc}')
                    self.assertLessEqual(b[2], CELL + 60, f'{n} {loc}')

    def test_ss04_is_off_by_default(self):
        for seq in SS04:
            self.assertEqual(self.shape(seq)[0], self.shape(seq, features={'ss04': False})[0], seq)

    def test_ss04_leaves_runs_alone(self):
        for run in ('====', '=====', '<--', '&&&', '<<=', '=>>', '!!=', '----', '.....', '????', '++++'):
            plain = [self.cmap[ord(c)] for c in run]
            self.assertEqual(self.shape(run, features={'ss04': True})[0], plain, run)

    def test_ss04_closes_gaps(self):
        loc = {'wght': 400, 'opsz': 14}

        def gap(names):
            a, b = self.ink(loc, names[0]), self.ink(loc, names[1])
            return CELL + b[0] - a[2]

        for seq in ('==', '->', '::', '!=', '//', '|>', '=>', '<=', '>=', '<-', '||'):
            before = gap([self.cmap[ord(c)] for c in seq])
            after = gap(self.shape(seq, loc, {'ss04': True})[0])
            self.assertLessEqual(after, before + 1, f'{seq} gap grew: {before} -> {after}')
            self.assertGreaterEqual(after, -60, f'{seq} overlaps too much: {after}')

    def test_character_variants(self):
        from fontTools.pens.recordingPen import DecomposingRecordingPen

        gsub = self.font['GSUB'].table
        names = self.font['name']
        labels = {}
        for r in gsub.FeatureList.FeatureRecord:
            if r.FeatureTag.startswith('cv'):
                fp = r.Feature.FeatureParams
                self.assertIsNotNone(fp, r.FeatureTag)
                labels[r.FeatureTag] = names.getDebugName(fp.FeatUILabelNameID)
        self.assertEqual(sorted(labels), ['cv01', 'cv02', 'cv03', 'cv04', 'cv05'])
        self.assertTrue(all(labels.values()), labels)
        loc = {'wght': 400, 'opsz': 14}
        gs = self.font.getGlyphSet(location=loc)

        def outline(n):
            pen = DecomposingRecordingPen(gs)
            gs[n].draw(pen)
            return pen.value

        for tag, ch in (('cv01', '0'), ('cv02', 'a'), ('cv03', 'f'), ('cv04', 'l'), ('cv05', 'l')):
            base = self.cmap[ord(ch)]
            self.assertEqual(self.shape(ch)[0], [base], f'{tag} is off by default')
            alt, adv = self.shape(ch, features={tag: True})
            self.assertNotEqual(alt, [base], tag)
            self.assertEqual(adv, [CELL], tag)
            self.assertNotEqual(outline(alt[0]), outline(base), tag)
            for loc2 in LOCATIONS:
                b = self.ink(loc2, alt[0])
                self.assertTrue(0 <= b[0] and b[2] <= CELL and DESC <= b[1] and b[3] <= ASC, f'{alt[0]} {loc2} {b}')
        # accented letters follow their base
        self.assertNotEqual(self.shape('\u00e1', features={'cv02': True})[0], self.shape('\u00e1')[0])
        self.assertNotEqual(self.shape('\u013a', features={'cv04': True})[0], self.shape('\u013a')[0])
        # cv03's f has a tail under the baseline; cv04's l has no serif (narrower than the default)
        self.assertLess(self.ink(loc, self.shape('f', features={'cv03': True})[0][0])[1], -100)
        tailed, slabbed = self.ink(loc, self.shape('l', features={'cv04': True})[0][0]), self.ink(loc, self.cmap[ord('l')])
        self.assertLess(tailed[2] - tailed[0], slabbed[2] - slabbed[0])
        # slashed zero wins over ss01's dotted zero when both are on
        self.assertEqual(self.shape('0', features={'cv01': True, 'ss01': True})[0], self.shape('0', features={'cv01': True})[0])
