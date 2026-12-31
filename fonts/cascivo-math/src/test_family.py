"""Gates for Cascivo Math, phase 1 (fonts/PLAN-math.md). Build first: CASCIVO_FAMILY=math python3 -I ../cascivo-sans/src/build.py

Run from fonts/cascivo-math: python3 -I -m unittest discover -s src
"""

import os
import subprocess
import sys
import tempfile
import unittest

import ots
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
        self.assertEqual([chr(c) for c in cmap if chr(c).isalnum()], [])

    def test_shared_glyphs_are_sans(self):
        """The page mixes this file's operators with Sans's letters and figures, so they are one drawing at every master."""
        ours, theirs = self.files['ttf'], self.sans
        a, b = ours.getBestCmap(), theirs.getBestCmap()
        self.assertEqual(set(b) - set(a), set())
        self.assertEqual({chr(c) for c in set(a) - set(b)}, {'√'})
        for wght, opsz in PLACES:
            m, s = (instancer.instantiateVariableFont(TTFont(p), {'wght': wght, 'opsz': opsz}) for p in (TTF, SANS))
            differ = [chr(c) for c in b if (m['hmtx'][a[c]], m['glyf'][a[c]].getCoordinates(m['glyf'])[0]) != (s['hmtx'][b[c]], s['glyf'][b[c]].getCoordinates(s['glyf'])[0])]
            with self.subTest(wght=wght, opsz=opsz):
                self.assertEqual(differ, [])

    def test_accents_sit_over_their_letters(self):
        font = self.files['ttf']
        info = font['MATH'].table.MathGlyphInfo.MathTopAccentAttachment
        places = dict(zip(info.TopAccentCoverage.glyphs, info.TopAccentAttachment, strict=True))
        cmap = font.getBestCmap()
        for ch in 'abdfhixzAMXπω':
            with self.subTest(ch=ch):
                self.assertTrue(0 < places[cmap[ord(ch)]].Value < font['hmtx'][cmap[ord(ch)]][0])

    def test_phase0_page_builds(self):
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run([sys.executable, '-I', os.path.join(HERE, 'phase0.py'), tmp], check=True, capture_output=True)
            with open(os.path.join(tmp, 'index.html'), encoding='utf-8') as f:
                self.assertNotIn('url(@', f.read())


if __name__ == '__main__':
    unittest.main()
