"""Gates for Cascivo Math (fonts/PLAN-math.md). Build first: CASCIVO_FAMILY=math python3 -I ../cascivo-sans/src/build.py

Run from fonts/cascivo-math: python3 -I -m unittest discover -s src
"""

import html
import os
import re
import subprocess
import unicodedata
import sys
import tempfile
import unittest

import ots
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.varLib.models import normalizeLocation, piecewiseLinearMap
from fontTools.varLib.varStore import VarStoreInstancer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import signs  # noqa: E402

TTF = os.path.join(HERE, '..', 'fonts', 'CascivoMath[opsz,wght].ttf')
WOFF2 = os.path.join(HERE, '..', 'fonts', 'CascivoMath[opsz,wght].woff2')
SANS = os.path.join(HERE, '..', '..', 'cascivo-sans', 'fonts', 'CascivoSans[opsz,wght].ttf')
SPECIMEN = os.path.join(HERE, '..', 'specimens', 'formulas.html')
WEB_BUDGET = 50_500  # bytes; the first full build was 45 KB, without hints; round 29's 41 signs took it to 49.7, round 30's large operators to 50.3
PLACES = [(100, 14), (400, 14), (700, 14), (900, 14), (400, 8), (400, 48)]


def constant(font, name, wght, opsz):
    """A MATH constant where the font stands at (wght, opsz), as HarfBuzz 15 and later read it."""
    loc = normalizeLocation({'wght': wght, 'opsz': opsz}, {a.axisTag: (a.minValue, a.defaultValue, a.maxValue) for a in font['fvar'].axes})
    loc = {t: piecewiseLinearMap(v, font['avar'].segments[t]) if 'avar' in font and font['avar'].segments.get(t) else v for t, v in loc.items()}
    record = getattr(font['MATH'].table.MathConstants, name)
    if record.DeviceTable is None:
        return record.Value
    index = (record.DeviceTable.StartSize << 16) + record.DeviceTable.EndSize
    return record.Value + VarStoreInstancer(font['GDEF'].table.VarStore, font['fvar'].axes, loc)[index]


def box(font, cp):
    glyf = font['glyf']
    glyph = glyf[font.getBestCmap()[cp]]
    glyph.recalcBounds(glyf)
    return glyph


class MathTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = {'ttf': TTFont(TTF), 'woff2': TTFont(WOFF2)}
        cls.sans = TTFont(SANS)

    def test_browsers_keep_the_math_table(self):
        # the sanitizer in Chromium and Firefox drops a malformed MATH and goes on, so a page would only look wrong
        for path in (TTF, WOFF2):
            with tempfile.TemporaryDirectory() as tmp:
                out = os.path.join(tmp, 'out.ttf')
                ots.sanitize(path, out, check=True, capture_output=True)
                with self.subTest(path=os.path.basename(path)):
                    self.assertIn('MATH', TTFont(out))
                    self.assertIsNotNone(TTFont(out)['MATH'].table.MathConstants.FractionRuleThickness.DeviceTable)

    def test_bars_are_drawn_like_the_minus(self):
        for kind, font in self.files.items():
            for wght, opsz in PLACES:
                minus = box(instancer.instantiateVariableFont(TTFont(font.reader.file.name), {'wght': wght, 'opsz': opsz}), 0x2212)
                with self.subTest(file=kind, wght=wght, opsz=opsz):
                    for rule in ('FractionRuleThickness', 'RadicalRuleThickness', 'OverbarRuleThickness'):
                        self.assertAlmostEqual(constant(font, rule, wght, opsz), minus.yMax - minus.yMin, delta=2)
                    self.assertAlmostEqual(constant(font, 'AxisHeight', wght, opsz), (minus.yMax + minus.yMin) / 2, delta=2)

    def test_a_fraction_has_room_for_its_parts(self):
        """A digit over a digit, with the bar between: white on both sides of the bar in a line of text, at every master."""
        font = self.files['ttf']
        for wght, opsz in PLACES:
            digit = box(instancer.instantiateVariableFont(TTFont(TTF), {'wght': wght, 'opsz': opsz}), ord('8'))
            c = {k: constant(font, k, wght, opsz) for k in ('AxisHeight', 'FractionRuleThickness', 'FractionNumeratorShiftUp', 'FractionDenominatorShiftDown', 'FractionNumeratorGapMin')}
            over = c['FractionNumeratorShiftUp'] + digit.yMin - (c['AxisHeight'] + c['FractionRuleThickness'] / 2)
            under = c['AxisHeight'] - c['FractionRuleThickness'] / 2 - (digit.yMax - c['FractionDenominatorShiftDown'])
            with self.subTest(wght=wght, opsz=opsz):
                self.assertGreater(over, 40)
                self.assertGreater(under, 40)
                self.assertLess(abs(over - under), 60)

    def test_gaps_do_not_open_up_at_black(self):
        font = self.files['ttf']
        for name in vars(font['MATH'].table.MathConstants):
            if 'Gap' in name:
                with self.subTest(name=name):
                    self.assertLessEqual(constant(font, name, 900, 14) - constant(font, name, 400, 14), 135)

    def test_web_file_has_every_operator_and_no_letters(self):
        cmap = set(self.files['woff2'].getBestCmap())
        self.assertEqual([c for c in signs.OPERATORS if ord(c) not in cmap], [])
        self.assertIn(0x20, cmap)  # without it the browser does not take this file for the first font
        self.assertEqual([c for c in signs.CORE if ord(c) not in cmap], [])
        self.assertEqual([hex(c) for c in signs.ITALIC | signs.INVISIBLE if c not in cmap], [])
        self.assertEqual([c for c in map(chr, cmap) if c.isascii() and c.isalnum()], [])

    def test_signs_come_in_mirrored_pairs(self):
        # round 29: what opens and what closes are one drawing, as tall, as wide and on the same line
        font = self.files['ttf']
        for wght, opsz in PLACES:
            inst = instancer.instantiateVariableFont(TTFont(font.reader.file.name), {'wght': wght, 'opsz': opsz})
            for a, b in ('⊏⊐', '⊑⊒', '⊢⊣', '≺≻', '≼≽', '≲≳', '⩽⩾', '⊲⊳', '⇌⇋', '↩↪', '⟦⟧', '≔≕'):
                p, q = box(inst, ord(a)), box(inst, ord(b))
                with self.subTest(wght=wght, opsz=opsz, pair=a + b):
                    self.assertLessEqual(max(abs(p.yMin - q.yMin), abs(p.yMax - q.yMax), abs((p.xMax - p.xMin) - (q.xMax - q.xMin))), 2)

    def test_web_file_fits_its_budget(self):
        self.assertLessEqual(os.path.getsize(WOFF2), WEB_BUDGET)

    def test_shared_glyphs_are_sans(self):
        """The page mixes this file's operators with Sans's letters and figures, so they are one drawing at every master. But ∑ ∏ ∂ ∙ □:
        Sans's are its letters Σ П б, its · and a bullet, Math's are operators. And
        √ ⇒ ⇐ ⇔ grow: they match their own longer cuts, which are one drawing at every optical size. → ← ↔ ∞ are larger than Sans's: theirs
        have a figure's width and stand in a column or a line of text, where a formula's stand between letters (round 30)."""
        ours, theirs = self.files['ttf'], self.sans
        a, b = ours.getBestCmap(), theirs.getBestCmap()
        self.assertEqual(set(b) - set(a), set())
        self.assertLessEqual(set(a) - set(b), signs.WEB)
        for wght, opsz in PLACES:
            m, s = (instancer.instantiateVariableFont(TTFont(p), {'wght': wght, 'opsz': opsz}) for p in (TTF, SANS))
            differ = [chr(c) for c in b if chr(c) not in '∑∏∂∙□√⇒⇐⇔→←↔∞' and (m['hmtx'][a[c]], m['glyf'][a[c]].getCoordinates(m['glyf'])[0]) != (s['hmtx'][b[c]], s['glyf'][b[c]].getCoordinates(s['glyf'])[0])]
            with self.subTest(wght=wght, opsz=opsz):
                self.assertEqual(differ, [])

    def test_formulas_need_no_other_font(self):
        """Every character of 40 formulas is here or in Sans, and every operator here (see signs.OPERATORS)."""
        with open(SPECIMEN, encoding='utf-8') as f:
            page = re.sub(r'<annotation.*?</annotation>', '', f.read().split('<section', 1)[1], flags=re.S)
        math, sans = self.files['woff2'].getBestCmap(), self.sans.getBestCmap()
        text = lambda tag: {c for t in re.findall(rf'<{tag}[^>]*>([^<]*)</{tag}>', page) for c in html.unescape(t)}  # noqa: E731
        self.assertGreater(page.count('<figure'), 79)
        self.assertEqual({c for c in text('mo') if ord(c) not in math} - set('limsup'), set())
        self.assertEqual({c for c in text('mi') | text('mn') | text('mtext') if ord(c) not in math and ord(c) not in sans}, set())
        # a lone letter in <mi> is shown as its math italic
        for c in {t for t in re.findall(r'<mi>([^<])</mi>', page)}:
            slanted = [cp for cp in signs.ITALIC if unicodedata.normalize('NFKD', chr(cp)) == unicodedata.normalize('NFKD', c)]
            with self.subTest(letter=c):
                self.assertTrue(slanted or not c.isalpha() or ord(c) in math)

    def test_every_grown_sign_grows(self):
        """Cuts get larger one after another, a display operator reaches the size browsers ask for, and the parts of an assembly overlap."""
        for kind, font in self.files.items():
            math = font['MATH'].table
            v, need = math.MathVariants, math.MathConstants.DisplayOperatorMinHeight
            vertical = dict(zip(v.VertGlyphCoverage.glyphs, v.VertGlyphConstruction, strict=True))
            wide = dict(zip(v.HorizGlyphCoverage.glyphs, v.HorizGlyphConstruction, strict=True))
            cmap = font.getBestCmap()
            for ch in '()[]{}|‖⟨⟩⌈⌉⌊⌋√∑∏∐∫∬∭∮⋃⋂⨁⨂⨀⋀⋁⨆⨄':
                made = vertical[cmap[ord(ch)]]
                sizes = [r.AdvanceMeasurement for r in made.MathGlyphVariantRecord]
                with self.subTest(file=kind, ch=ch):
                    self.assertEqual(sizes, sorted(set(sizes)))
                    self.assertTrue(made.GlyphAssembly or len(sizes) > 1)
                    if ch in '∑∏∐∫∬∭∮⋃⋂⨁⨂⨀⋀⋁⨆⨄':
                        self.assertLess(sizes[0], need)
                        self.assertGreaterEqual(sizes[-1], need)
            for ch in '→←↔⇒⇐⇔⟶⟵⟹⟸⟺↦⇌‾¯_⏞⏟^~ˆ˜':
                made = wide[cmap[ord(ch)]]
                with self.subTest(file=kind, ch=ch):
                    self.assertTrue(made.GlyphAssembly or len(made.MathGlyphVariantRecord) > 3)
            for made in [*vertical.values(), *wide.values()]:
                parts = made.GlyphAssembly.PartRecords if made.GlyphAssembly else []
                for a, b in zip(parts, parts[1:]):
                    self.assertGreaterEqual(min(a.EndConnectorLength, b.StartConnectorLength), v.MinConnectorOverlap)

    def test_a_subscript_tucks_in_under_every_integral(self):
        """∬ and ∭ lacked the correction ∫ has, so their subscripts stood a hook's width too far out."""
        for kind, font in self.files.items():
            info = font['MATH'].table.MathGlyphInfo.MathItalicsCorrectionInfo
            value = {n: v.Value for n, v in zip(info.Coverage.glyphs, info.ItalicsCorrection, strict=True)}
            v, cmap = font['MATH'].table.MathVariants, font.getBestCmap()
            made = dict(zip(v.VertGlyphCoverage.glyphs, v.VertGlyphConstruction, strict=True))
            cuts = {ch: [r.VariantGlyph for r in made[cmap[ord(ch)]].MathGlyphVariantRecord] for ch in '∫∬∭∮'}
            for ch in '∬∭∮':
                for single, n in zip(cuts['∫'], cuts[ch], strict=True):
                    with self.subTest(file=kind, ch=ch, glyph=n):
                        self.assertEqual(value.get(n), value[single])

    def test_the_root_meets_its_bar(self):
        """The sign ends in a piece of the bar: as thick as the bar, at its own top, reaching its advance."""
        font = self.files['ttf']
        for wght, opsz in PLACES:
            inst = instancer.instantiateVariableFont(TTFont(TTF), {'wght': wght, 'opsz': opsz})
            v = inst['MATH'].table.MathVariants
            root = v.VertGlyphConstruction[v.VertGlyphCoverage.glyphs.index(inst.getBestCmap()[0x221A])]
            for name in [r.VariantGlyph for r in root.MathGlyphVariantRecord] + [root.GlyphAssembly.PartRecords[-1].glyph]:
                g = inst['glyf'][name]
                g.recalcBounds(inst['glyf'])
                ys = sorted(y for x, y in g.getCoordinates(inst['glyf'])[0] if x >= g.xMax - 1)
                with self.subTest(wght=wght, opsz=opsz, name=name):
                    self.assertEqual(ys[-1], g.yMax)
                    self.assertAlmostEqual(ys[-1] - ys[0], constant(font, 'RadicalRuleThickness', wght, opsz), delta=2)
                    self.assertTrue(0 <= g.xMax - inst['hmtx'][name][0] <= 30)

    def test_italic_letters_keep_to_their_boxes(self):
        """Each <mi> is a box of its own and nothing kerns it, so an overhanging f would run into the ) behind it."""
        cmap = self.files['ttf'].getBestCmap()
        for wght, opsz in PLACES:
            inst = instancer.instantiateVariableFont(TTFont(TTF), {'wght': wght, 'opsz': opsz})
            out, glyphs = [], inst.getGlyphSet()
            for cp in signs.ITALIC:
                pen = BoundsPen(glyphs)  # the ink: a glyf table's own box takes in points off the curve
                glyphs[cmap[cp]].draw(pen)
                if pen.bounds[0] < 5 or pen.bounds[2] > glyphs[cmap[cp]].width - 5:
                    out.append(chr(cp))
            with self.subTest(wght=wght, opsz=opsz):
                self.assertEqual(out, [])

    def test_accents_sit_over_their_letters(self):
        font = self.files['ttf']
        info = font['MATH'].table.MathGlyphInfo.MathTopAccentAttachment
        places = dict(zip(info.TopAccentCoverage.glyphs, info.TopAccentAttachment, strict=True))
        cmap = font.getBestCmap()
        for ch in 'abdfhixzAMXπω𝑓𝑥𝐴𝑖𝛿':
            with self.subTest(ch=ch):
                self.assertTrue(0 < places[cmap[ord(ch)]].Value < font['hmtx'][cmap[ord(ch)]][0])

    def test_phase0_page_builds(self):
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run([sys.executable, '-I', os.path.join(HERE, 'phase0.py'), tmp], check=True, capture_output=True)
            with open(os.path.join(tmp, 'index.html'), encoding='utf-8') as f:
                self.assertNotIn('url(@', f.read())


if __name__ == '__main__':
    unittest.main()
