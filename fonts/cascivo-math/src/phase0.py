"""Phase 0 of fonts/PLAN-math.md: a probe font and a page that checks how a browser uses it.

The question is whether a font of signs only, with a variable MATH table, works in front of Cascivo Sans. The shapes are
placeholders. The page loads two builds: one with plausible metrics to look at, and one with exaggerated ones to measure, so that
it can tell from distances alone which table was read.

    python3 -I fonts/cascivo-math/src/phase0.py OUT_DIR    # writes index.html, one self-contained file
"""

import base64
import io
import os
import sys

import ots
from fontTools import varLib
from fontTools.designspaceLib import AxisDescriptor, DesignSpaceDocument, SourceDescriptor
from fontTools.fontBuilder import FontBuilder
from fontTools.otlLib.builder import buildMathTable
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib import builder as vb
from fontTools.varLib.varStore import VarStoreInstancer

HERE = os.path.dirname(os.path.abspath(__file__))
SANS = os.path.join(HERE, '..', '..', 'cascivo-sans', 'fonts', 'CascivoSans[opsz,wght].woff2')

CMAP = {0x20: 'space', 0x28: 'parenleft', 0x29: 'parenright', 0x2212: 'minus', 0x221A: 'radical', 0x222B: 'integral', 0x1D465: 'x.italic', 0xE000: 'probe'}
CUTS = (1000, 1500, 2100, 2800)  # heights of the signs that grow
RULE = {100: 20, 400: 70, 900: 170}  # bar thickness by weight
SHIFT = {100: 1200, 400: 1200, 900: 2000}  # the measured font's numerator shift: far above every gap rule, and Black's further, so distances tell what was read
PROBE = {8: 300, 14: 600, 48: 1200}  # the probe glyph's advance by optical size

CONSTANTS = {
    'ScriptPercentScaleDown': 70, 'ScriptScriptPercentScaleDown': 50, 'DelimitedSubFormulaMinHeight': 1300, 'DisplayOperatorMinHeight': 1400,
    'MathLeading': 150, 'AxisHeight': 300, 'AccentBaseHeight': 520, 'FlattenedAccentBaseHeight': 700, 'SubscriptShiftDown': 200,
    'SubscriptTopMax': 400, 'SubscriptBaselineDropMin': 50, 'SuperscriptShiftUp': 360, 'SuperscriptShiftUpCramped': 290,
    'SuperscriptBottomMin': 130, 'SuperscriptBaselineDropMax': 250, 'SubSuperscriptGapMin': 160, 'SuperscriptBottomMaxWithSubscript': 400,
    'SpaceAfterScript': 40, 'UpperLimitGapMin': 110, 'UpperLimitBaselineRiseMin': 110, 'LowerLimitGapMin': 170, 'LowerLimitBaselineDropMin': 600,
    'StackTopShiftUp': 440, 'StackTopDisplayStyleShiftUp': 680, 'StackBottomShiftDown': 340, 'StackBottomDisplayStyleShiftDown': 690,
    'StackGapMin': 120, 'StackDisplayStyleGapMin': 280, 'StretchStackTopShiftUp': 110, 'StretchStackBottomShiftDown': 600,
    'StretchStackGapAboveMin': 200, 'StretchStackGapBelowMin': 170, 'FractionNumeratorShiftUp': 390, 'FractionNumeratorDisplayStyleShiftUp': 680,
    'FractionDenominatorShiftDown': 340, 'FractionDenominatorDisplayStyleShiftDown': 690, 'FractionNumeratorGapMin': 70,
    'FractionNumDisplayStyleGapMin': 150, 'FractionRuleThickness': 70, 'FractionDenominatorGapMin': 70, 'FractionDenomDisplayStyleGapMin': 150,
    'SkewedFractionHorizontalGap': 350, 'SkewedFractionVerticalGap': 90, 'OverbarVerticalGap': 150, 'OverbarRuleThickness': 70,
    'OverbarExtraAscender': 50, 'UnderbarVerticalGap': 150, 'UnderbarRuleThickness': 70, 'UnderbarExtraDescender': 50, 'RadicalVerticalGap': 90,
    'RadicalDisplayStyleVerticalGap': 150, 'RadicalRuleThickness': 70, 'RadicalExtraAscender': 50, 'RadicalKernBeforeDegree': 280,
    'RadicalKernAfterDegree': -500, 'RadicalDegreeBottomRaisePercent': 60,
}


def poly(*contours):
    pen = TTGlyphPen(None)
    for pts in contours:
        pen.moveTo(pts[0])
        for q in pts[1:]:
            pen.lineTo(q)
        pen.closePath()
    return pen.glyph()


def box(x0, y0, x1, y1):
    return [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]


def radical(h, t):
    top = h - 150
    return poly([(60, 200), (60, 200 + t), (200, 200 + t), (330, -150 + 2 * t), (600 - t, top), (600, top), (330 + t // 2, -150), (290, -150), (180, 200)])


def paren(h, t, flip):
    lo, hi = 300 - h // 2, 300 + h // 2
    pts = [(300, hi), (300, hi - t), (100 + t, hi - 260), (100 + t, lo + 260), (300, lo + t), (300, lo), (100, lo + 220), (100, hi - 220)]
    return poly([(400 - x, y) for x, y in pts] if flip else pts)


def integral(h, t):
    lo, hi = 300 - h // 2, 300 + h // 2
    return poly([(500, hi), (500, hi - t), (330 + t, hi - t), (230 + t, lo), (30, lo), (30, lo + t), (230, lo + t), (330, hi)])


def master(t, probe):
    glyphs = {'.notdef': (poly(box(50, 0, 450, 700)), 500), 'space': (TTGlyphPen(None).glyph(), 250), 'probe': (poly(box(20, 0, probe - 20, 500)), probe)}
    for i, h in enumerate(CUTS):
        sfx = f'.v{i}' if i else ''
        glyphs['radical' + sfx] = (radical(h, t), 600)
        glyphs['parenleft' + sfx] = (paren(h, t, False), 400 + 100 * i)  # wider as they grow: the page reads the cut from the width
        glyphs['parenright' + sfx] = (paren(h, t, True), 400 + 100 * i)
    # WebKit draws the minus from the first font only, and shows nothing when it is not there
    glyphs['minus'] = (poly(box(60, 300 - t // 2, 510, 300 + t // 2)), 577)
    glyphs['integral'] = (integral(1000, t), 530)
    glyphs['integral.v1'] = (integral(2000, t), 900)
    # a slanted x, twice as wide as Sans's, so that the page can tell whose it is
    glyphs['x.italic'] = (poly([(60, 0), (60 + t, 0), (1050, 520), (1050 - t, 520)], [(250, 520), (250 + t, 520), (860, 0), (860 - t, 0)]), 1100)
    order = ['.notdef', *(n for n in glyphs if n != '.notdef')]
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(CMAP)
    fb.setupGlyf({n: glyphs[n][0] for n in order})
    glyf = fb.font['glyf']
    fb.setupHorizontalMetrics({n: (glyphs[n][1], getattr(glyf[n], 'xMin', 0)) for n in order})
    fb.setupHorizontalHeader(ascent=1000, descent=-300)
    fb.setupNameTable({'familyName': 'Cascivo Math Probe', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=1000, sTypoDescender=-300, sTypoLineGap=0, usWinAscent=1000, usWinDescent=300)
    fb.setupPost(underlinePosition=-110, underlineThickness=t)
    return fb.font


def add_math(vf, measured):
    """varLib does not merge MATH, so it is written here, after the merge, with its variation data in GDEF's store."""
    grow = {n: [(n + (f'.v{i}' if i else ''), h) for i, h in enumerate(CUTS)] for n in ('radical', 'parenleft', 'parenright')}
    grow['integral'] = [('integral', 1000), ('integral.v1', 2000)]
    # OTS drops the whole table, without an error a page could see, when the glyph info is missing: hence the italic correction
    shift = SHIFT if measured else dict.fromkeys(SHIFT, CONSTANTS['FractionNumeratorShiftUp'])
    buildMathTable(vf, constants={**CONSTANTS, 'FractionNumeratorShiftUp': shift[400]}, vertGlyphVariants=grow, italicsCorrections={'integral': 150, 'integral.v1': 250},
                   topAccentAttachments={'integral': 265}, minConnectorOverlap=20)
    regions = vb.buildVarRegionList([{'wght': (-1, -1, 0)}, {'wght': (0, 1, 1)}], [a.axisTag for a in vf['fvar'].axes])
    rows = [[v[100] - v[400], v[900] - v[400]] for v in (RULE, shift)]
    vf['GDEF'].table.VarStore = vb.buildVarStore(regions, [vb.buildVarData([0, 1], rows, optimize=False)])
    vf['GDEF'].table.Version = 0x00010003
    c = vf['MATH'].table.MathConstants
    c.FractionRuleThickness.DeviceTable = c.RadicalRuleThickness.DeviceTable = vb.buildVarDevTable(0)
    c.FractionNumeratorShiftUp.DeviceTable = vb.buildVarDevTable(1)


def build(measured):
    ds = DesignSpaceDocument()
    for tag, name, lo, mid, hi in (('opsz', 'Optical Size', 8, 14, 48), ('wght', 'Weight', 100, 400, 900)):
        a = AxisDescriptor()
        a.tag, a.name, a.minimum, a.default, a.maximum = tag, name, lo, mid, hi
        ds.addAxis(a)
    for opsz, wght in ((14, 400), (14, 100), (14, 900), (8, 400), (48, 400)):
        s = SourceDescriptor()
        s.font, s.location = master(RULE[wght], PROBE[opsz]), {'Optical Size': opsz, 'Weight': wght}
        ds.addSource(s)
    vf, _, _ = varLib.build(ds)
    if 'GDEF' not in vf:
        vf['GDEF'] = _empty_gdef()
    add_math(vf, measured)
    return vf


def _empty_gdef():
    from fontTools.ttLib import newTable
    from fontTools.ttLib.tables import otTables as ot

    t = newTable('GDEF')
    t.table = ot.GDEF()
    t.table.GlyphClassDef = t.table.AttachList = t.table.LigCaretList = t.table.MarkAttachClassDef = t.table.MarkGlyphSetsDef = None
    return t


def save(font, flavor=None):
    out = io.BytesIO()
    font.flavor = flavor
    font.save(out)
    return out.getvalue()


def check(ttf, tmp):
    """What a browser would do before it draws anything: sanitize the file. Then read the rule thickness at each weight."""
    src, dst = os.path.join(tmp, 'probe.ttf'), os.path.join(tmp, 'sanitized.ttf')
    with open(src, 'wb') as f:
        f.write(ttf)
    ots.sanitize(src, dst, check=True, capture_output=True)
    if 'MATH' not in TTFont(dst):
        raise SystemExit('OTS dropped the MATH table')
    # read through fontTools: HarfBuzz applies this variation data from 15.0 on, and 14 (requirements.txt) answers with Regular's values
    font = TTFont(dst)
    store = VarStoreInstancer(font['GDEF'].table.VarStore, font['fvar'].axes)
    rule = font['MATH'].table.MathConstants.FractionRuleThickness
    for wght, want in RULE.items():
        store.setLocation({'wght': (wght - 400) / (500 if wght > 400 else 300)})
        got = rule.Value + store[(rule.DeviceTable.StartSize << 16) + rule.DeviceTable.EndSize]
        if got != want:
            raise SystemExit(f'rule at {wght}: {got}, expected {want}')
    os.remove(src)
    os.remove(dst)


def main(out):
    os.makedirs(out, exist_ok=True)
    fonts = {}
    for name, measured in (('@LOOK@', False), ('@PROBE@', True)):
        vf = build(measured)
        check(save(vf), out)
        fonts[name] = save(vf, 'woff2')
    with open(os.path.join(HERE, 'phase0.html'), encoding='utf-8') as f:
        page = f.read()
    with open(SANS, 'rb') as f:
        fonts['@SANS@'] = f.read()
    for name, data in fonts.items():
        page = page.replace(name, 'data:font/woff2;base64,' + base64.b64encode(data).decode())
    with open(os.path.join(out, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(page)
    print(f'{len(page)} B in {out}/index.html')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
