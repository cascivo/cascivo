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

    import draw

    o, glyf, hmtx, cmap = masters[default], font['glyf'], font['hmtx'], font.getBestCmap()

    def size(name, across):
        box = glyf[name]
        box.recalcBounds(glyf)
        return box.xMax - box.xMin if across else box.yMax - box.yMin

    def variants(names, across=False):
        return [(n, size(n, across)) for n in names]

    def assembly(parts, across=False):
        """(glyph, repeats, how far its start and its end are straight). Two parts may overlap by as much as both are straight there."""
        return [(n, int(rep), start, end, hmtx[n][0] if across else size(n, False)) for n, rep, start, end in parts], 0

    E, tall, wide = draw.EXT, {}, {}
    tall_parts, wide_parts = {}, {}
    for side in ('left', 'right'):
        for stem in ('paren', 'bracket', 'brace'):
            n = stem + side
            tall[n] = [n, *(f'{n}.v{i}' for i in (1, 2, 3) if stem == 'paren')]
        straight = int(draw.HOOK * 0.2)
        tall_parts[f'paren{side}'] = [(f'paren{side}.bot', 0, 0, straight), (f'paren{side}.ext', 1, E, E), (f'paren{side}.top', 0, straight, 0)]
        tall_parts[f'bracket{side}'] = [(f'bracket{side}.bot', 0, 0, 300), (f'bracket{side}.ext', 1, E, E), (f'bracket{side}.top', 0, 300, 0)]
        tall_parts[f'brace{side}'] = [(f'brace{side}.bot', 0, 0, 150), (f'brace{side}.ext', 1, E, E), (f'brace{side}.mid', 0, 60, 60),
                                      (f'brace{side}.ext', 1, E, E), (f'brace{side}.top', 0, 150, 0)]
        for cp, top in ((0x2308, True), (0x230A, False)):
            n = f'uni{cp + (side == "right"):04X}'
            tall[n] = [n]
            ends = ((f'bracket{side}.ext', 1, E, E), (f'bracket{side}.top', 0, 300, 0))
            tall_parts[n] = list(ends) if top else [(f'bracket{side}.bot', 0, 0, 300), ends[0]]
        n = f'uni{0x27E8 + (side == "right"):04X}'
        tall[n] = [n, *(f'{n}.v{i}' for i in (1, 2, 3, 4))]
    for n, ext in (('bar', 'bar.ext'), ('uni2223', 'bar.ext'), ('uni2016', 'uni2016.ext'), ('parallel', 'uni2016.ext')):
        tall[n], tall_parts[n] = [n], [(ext, 0, 0, E), (ext, 1, E, E)]
    tall['radical'] = ['radical', *(f'radical.v{i}' for i in (1, 2, 3, 4))]
    tall_parts['radical'] = [('radical.bot', 0, 0, 500), ('radical.ext', 1, E, E), ('radical.top', 0, 300, 0)]
    large = [n for n in draw.ADDED if f'{n}.v1' in draw.ADDED and n.startswith(('summation', 'product', 'uni2210', 'uni22C', 'uni2A0', 'integral', 'contour'))]
    for n in [*large, 'uni222C', 'uni222D']:
        tall[n] = [n, n + '.v1']

    # Every arrow reaches any length. ⟵ and the like are only longer to begin with
    W, c = draw.PART, 150
    for base, left, right, parts in (
        ('→⟶', 0, 1, 'arrow'), ('←⟵', 1, 0, 'arrow'), ('↔', 1, 1, 'arrow'), ('⇒⟹', 0, 1, 'arrowdbl'), ('⇐⟸', 1, 0, 'arrowdbl'), ('⇔⟺', 1, 1, 'arrowdbl'),
        ('↦', 2, 1, 'arrow'), ('⇌', 1, 1, 'harpoon'),
    ):
        for ch in base:
            n = cmap[ord(ch)]
            wide[n] = [n]
            wide_parts[n] = [*([(parts + ('.bar' if left == 2 else '.left'), 0, 0, c)] if left else []), (parts + '.ext', 1, W, W),
                             *([(parts + '.right', 0, c, 0)] if right else [])]
    for ch, n in (('^', 'asciicircum'), ('ˆ', 'asciicircum'), ('~', 'asciitilde'), ('˜', 'asciitilde')):
        wide[cmap[ord(ch)]] = [cmap[ord(ch)], *(f'{n}.v{i}' for i in (1, 2, 3, 4))]
    for n in ('overline', 'underscore'):
        wide[n], wide_parts[n] = [n], [(n, 0, 0, 500), (n, 1, 500, 500)]
    wide['macron'], wide_parts['macron'] = ['macron'], wide_parts['overline']
    for n in ('uni23DE', 'uni23DF'):
        wide[n], wide_parts[n] = [n], [(f'{n}.left', 0, 0, 200), (f'{n}.ext', 1, draw.CURL, draw.CURL), (f'{n}.mid', 0, 60, 60), (f'{n}.ext', 1, draw.CURL, draw.CURL), (f'{n}.right', 0, 200, 0)]

    # a subscript tucks in under the top hook of ∫; ∬ and ∭ end in the same hook
    overhang = {n + cut: round(size('integral' + cut, True) * 0.3) for n in ('integral', 'contourintegral', 'uni222C', 'uni222D') for cut in ('', '.v1')}
    accents = {n: round(o.anchors[n]['top'][0]) for n in sorted({*o.cmap.values()} | set(draw.ADDED)) if n in font.getReverseGlyphMap() and _is_letter(n, cmap, o) and n in o.anchors}
    # A browser's sanitizer throws the whole table away over a MATH without glyph info or without variants, and the page has no way to tell
    buildMathTable(
        font, constants=per_master[default], topAccentAttachments=accents, italicsCorrections=overhang,
        vertGlyphVariants={n: variants(v) for n, v in tall.items()}, vertGlyphAssembly={n: assembly(v) for n, v in tall_parts.items()},
        horizGlyphVariants={n: variants(v, True) for n, v in wide.items()}, horizGlyphAssembly={n: assembly(v, True) for n, v in wide_parts.items()},
        extendedShapes={n for v in tall.values() for n in v[1:]}, minConnectorOverlap=20)
    vary(font)


def _is_letter(name, cmap, o):
    return any(chr(cp).isalpha() for cp, n in o.cmap.items() if n == name and (0x41 <= cp < 0x7B or 0x391 <= cp < 0x3CA or cp > 0x1D400))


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
