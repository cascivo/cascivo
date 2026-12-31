"""The OpenType MATH table, from the engine's own measurements.

`add` writes it into the finished variable font; `vary` attaches its variation data, and is run again on the web file, because the
subsetter keeps only what GDEF and GPOS point to in the variation store.

varLib does not merge MATH, so the constants of each master go through a VariationModel here. Only Chromium applies the result (HarfBuzz 15
and later): Firefox and Safari use Regular's constants at every weight, so those have to look right from 100 to 900 on their own.
"""

from fontTools.otlLib.builder import buildMathTable
from fontTools.ttLib import newTable
from fontTools.ttLib.tables import otTables as ot
from fontTools.varLib import builder as vb
from fontTools.varLib.models import VariationModel, normalizeLocation

AXES = {'wght': (100, 400, 900), 'opsz': (8, 14, 48)}  # design coordinates of the masters (params.MASTERS)
FIXED = {'ScriptPercentScaleDown', 'ScriptScriptPercentScaleDown', 'DelimitedSubFormulaMinHeight', 'DisplayOperatorMinHeight',
         'RadicalDegreeBottomRaisePercent'}  # plain numbers in the format: they cannot vary

_rows = {}  # constant -> its value at each master
_locations = []


def constants(p):
    """Shapes come from the signs (their pen, the height they are centred on) and from the letters (x-height, capitals, descender).
    A gap is never a multiple of the pen, as TeX has it: at Black, four times the bar put a subscript half an em under its letter."""
    import glyphs as GL

    _, axis, t = GL._mathy(p)
    xh, cap, desc = p.xh, p.cap, -p.desc
    c = {
        # scripts are set in their own optical size where the browser applies it, so they can be smaller than TeX's 70 and 50 look at one size
        'ScriptPercentScaleDown': 70,
        'ScriptScriptPercentScaleDown': 55,
        'DelimitedSubFormulaMinHeight': 1300,
        'DisplayOperatorMinHeight': 1300,
        'MathLeading': 150,
        'AxisHeight': axis,
        'AccentBaseHeight': xh,
        'FlattenedAccentBaseHeight': cap,
        'SubscriptShiftDown': xh * 0.38,
        'SubscriptTopMax': xh * 0.8,
        'SubscriptBaselineDropMin': 50,
        'SuperscriptShiftUp': cap * 0.52,
        'SuperscriptShiftUpCramped': cap * 0.42,
        'SuperscriptBottomMin': xh / 4,
        'SuperscriptBaselineDropMax': cap * 0.36,
        'SubSuperscriptGapMin': 160,
        'SuperscriptBottomMaxWithSubscript': xh * 0.8,
        'SpaceAfterScript': 40,
        'UpperLimitGapMin': 110,
        'UpperLimitBaselineRiseMin': desc,
        'LowerLimitGapMin': 110,
        'LowerLimitBaselineDropMin': cap * 0.86,
        'StackTopShiftUp': axis + t / 2 + 150,
        'StackTopDisplayStyleShiftUp': axis + t / 2 + 370,
        'StackBottomShiftDown': cap - axis + 100,
        'StackBottomDisplayStyleShiftDown': cap - axis + 290,
        'StackGapMin': 200,
        'StackDisplayStyleGapMin': 480,
        'StretchStackTopShiftUp': 110,
        'StretchStackBottomShiftDown': cap * 0.86,
        'StretchStackGapAboveMin': 110,
        'StretchStackGapBelowMin': 110,
        'FractionNumeratorShiftUp': axis + t / 2 + 100,
        'FractionNumeratorDisplayStyleShiftUp': axis + t / 2 + 340,
        'FractionDenominatorShiftDown': cap - axis + t / 2 + 60,
        'FractionDenominatorDisplayStyleShiftDown': cap - axis + t / 2 + 260,
        'FractionNumeratorGapMin': t,
        'FractionNumDisplayStyleGapMin': t + 100,
        'FractionRuleThickness': t,
        'FractionDenominatorGapMin': t,
        'FractionDenomDisplayStyleGapMin': t + 100,
        'SkewedFractionHorizontalGap': 350,
        'SkewedFractionVerticalGap': 70,
        'OverbarVerticalGap': t + 80,
        'OverbarRuleThickness': t,
        'OverbarExtraAscender': t,
        'UnderbarVerticalGap': t + 80,
        'UnderbarRuleThickness': t,
        'UnderbarExtraDescender': t,
        'RadicalVerticalGap': 1.25 * t,
        'RadicalDisplayStyleVerticalGap': t + xh / 4,
        'RadicalRuleThickness': t,
        'RadicalExtraAscender': t,
        'RadicalKernBeforeDegree': 60,
        'RadicalKernAfterDegree': -330,
        'RadicalDegreeBottomRaisePercent': 60,
    }
    return {k: round(v) for k, v in c.items()}


def add(font, masters):
    default = next(i for i, o in enumerate(masters) if not normalizeLocation(_design(o), AXES).get('wght') and o.p.opsz == 14)
    per_master = [constants(o.p) for o in masters]
    _rows.clear()
    _rows.update({k: [c[k] for c in per_master] for k in per_master[0]})
    _locations[:] = [{k: v for k, v in normalizeLocation(_design(o), AXES).items() if v} for o in masters]
    fixed = [k for k in FIXED if len(set(_rows[k])) > 1]
    if fixed:
        raise ValueError(f'these constants cannot vary: {fixed}')

    o, glyf = masters[default], font['glyf']
    letters = {o.cmap[cp] for cp in [*range(0x41, 0x5B), *range(0x61, 0x7B), *range(0x391, 0x3CA)] if cp in o.cmap}
    root, arrows = o.cmap[0x221A], [o.cmap[cp] for cp in (0x2190, 0x2192, 0x2194)]
    # Phase 2 adds the taller and wider cuts. Even now neither half may be missing: a browser's sanitizer throws the whole table away over a MATH
    # without glyph info or without variants, and the page has no way to tell.
    buildMathTable(font, constants=per_master[default], topAccentAttachments={n: round(o.anchors[n]['top'][0]) for n in sorted(letters) if n in o.anchors},
                   vertGlyphVariants={root: [(root, glyf[root].yMax - glyf[root].yMin)]},
                   horizGlyphVariants={n: [(n, glyf[n].xMax - glyf[n].xMin)] for n in arrows}, extendedShapes={root}, minConnectorOverlap=20)
    vary(font)


def _design(o):
    return {'wght': o.p.wght, 'opsz': o.p.opsz}


def vary(font):
    """Append the constants' deltas to GDEF's variation store and point the constants at them."""
    if 'GDEF' not in font:
        gdef = font['GDEF'] = newTable('GDEF')
        gdef.table = ot.GDEF()
        gdef.table.GlyphClassDef = gdef.table.AttachList = gdef.table.LigCaretList = gdef.table.MarkAttachClassDef = gdef.table.MarkGlyphSetsDef = None
    gdef = font['GDEF'].table
    tags = [a.axisTag for a in font['fvar'].axes]
    model = VariationModel(_locations, axisOrder=tags)
    deltas = {k: model.getDeltas(v, round=round)[1:] for k, v in _rows.items()}
    moving = [k for k in deltas if any(deltas[k])]
    store = getattr(gdef, 'VarStore', None)
    if store is None:
        store = gdef.VarStore = vb.buildVarStore(vb.buildVarRegionList([], tags), [])
        gdef.Version = 0x00010003
    regions = store.VarRegionList
    first = len(regions.Region)
    regions.Region += [vb.buildVarRegion(s, tags) for s in model.supports[1:]]
    regions.RegionCount = len(regions.Region)
    outer = len(store.VarData)
    store.VarData.append(vb.buildVarData(list(range(first, regions.RegionCount)), [deltas[k] for k in moving], optimize=False))
    store.VarDataCount = len(store.VarData)
    for i, k in enumerate(moving):
        getattr(font['MATH'].table.MathConstants, k).DeviceTable = vb.buildVarDevTable((outer << 16) + i)
