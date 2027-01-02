"""Build Cascivo Sans: six masters -> one variable TTF -> WOFF2 (+ Latin subset, static instances).

    python3 -I src/build.py            # from fonts/cascivo-sans/

Deterministic: same source, same bytes.
"""

import io
import json
import math
import os
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor

# Reproducible bytes: fontTools stamps head.created/modified from this when it is set.
os.environ.setdefault('SOURCE_DATE_EPOCH', '1791331200')  # 2026-10-07
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from fontTools import subset  # noqa: E402
from fontTools.misc.roundTools import otRound  # noqa: E402
from fontTools.cu2qu import curves_to_quadratic  # noqa: E402
from fontTools.designspaceLib import AxisDescriptor, DesignSpaceDocument, SourceDescriptor  # noqa: E402
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString  # noqa: E402
from fontTools.fontBuilder import FontBuilder  # noqa: E402
from fontTools.otlLib.builder import buildStatTable  # noqa: E402
from fontTools.pens.ttGlyphPen import TTGlyphPen  # noqa: E402
from fontTools.ttLib import TTFont, newTable  # noqa: E402
from fontTools.ttLib.removeOverlaps import removeOverlaps  # noqa: E402  (needs skia-pathops)
from fontTools.ttLib.tables import ttProgram  # noqa: E402
from fontTools.ttLib.tables._g_l_y_f import ROUND_XY_TO_GRID  # noqa: E402
from fontTools.ttLib.tables.O_S_2f_2 import OS2_UNICODE_RANGES  # noqa: E402
from fontTools.ttLib.tables.TupleVariation import TupleVariation  # noqa: E402
from fontTools import varLib  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402
import ttfautohint  # noqa: E402
from ttfautohint.options import StemWidthMode  # noqa: E402

import glyphs as GL  # noqa: E402
import symbols  # noqa: E402  (also registers the round-11 signs)
import extras  # noqa: E402  (also registers the round-25 signs)
import family  # noqa: E402
import cyrillic  # noqa: E402  (also registers the Cyrillic drawings)
import greek  # noqa: E402  (also registers the Greek drawings)
GEORGIAN = os.environ.get('CASCIVO_GEORGIAN') == '1'  # a draft, not yet shipped (RESEARCH.md section 27)
if GEORGIAN:
    import georgian  # noqa: E402,F401  (registers the Georgian drawings)
ARMENIAN = os.environ.get('CASCIVO_ARMENIAN') == '1'  # a draft, not yet shipped (RESEARCH.md section 33)
if ARMENIAN:
    import armenian  # noqa: E402,F401  (registers the Armenian drawings)
HEBREW = os.environ.get('CASCIVO_HEBREW') == '1'  # a draft, not yet shipped (RESEARCH.md section 34)
if HEBREW:
    import hebrew  # noqa: E402,F401  (registers the Hebrew drawings)
from composites import ALIAS, BOTTOM, CYR_EXT, CYR_LOCL, GREEK_ACCENTED, GREEK_POLY, ITALIC_ONLY, MARK_OF, POLY_MARK, SIGN_ALIAS, SPECIAL, accented_chars, glyph_name, is_cap, takes  # noqa: E402
from geom import contour_bounds, expand, flatten, transform_contour  # noqa: E402
import kern  # noqa: E402
from kern import kern_fea  # noqa: E402
from fontTools.varLib.models import VariationModel  # noqa: E402
from params import BLACK_STEM, BOLD_SQUEEZE, BOLD_SQUEEZE_CAP, MID_WGHT, ITALIC_ANGLE, ITALIC_MASTERS, MASTERS, WGHT_MAP, P, _pw as params_pw  # noqa: E402

family.load()  # sibling families override drawings once glyphs.py is loaded; a no-op for Sans
FAMILY = family.get('NAME', 'Cascivo Sans')
PS = family.get('PS', 'CascivoSans')
VERSION = family.get('VERSION', '0.6.1')
DIST = os.path.join(family.ROOT, 'fonts') if family.SAVED else os.path.join(HERE, '..', 'fonts')  # not dist/: the repo ignores dist/, and these files ship
# Glyphs the gates pin to their round-7 outlines keep the old 1.5: ae's Black counter tip and two's neck (test_quality),
# O D B's ink widths at the Regular optical sizes (test_font, against a855b5e0), r g's clearance at 900/48 (kern), and
# q and alpha's bowl joins (test_r7_cyrgreek; on q the measure jumps between two joins on a one-unit change).
MAX_ERR_GLYPH = dict.fromkeys(('ae', 'two', 'O', 'D', 'B', 'r', 'g', 'q', 'uni03B1'), 1.5)
# cu2qu tolerance in font units: 2.5/1000 em is under a quarter pixel below ~100px (round 8: 1.5 -> 2.5, Latin slice -1.1 KB). A family may
# set its own (family.MAX_ERR): set as a headline face at 136 px on a 2x screen, 2.5 units is 0.7 px, and the rounds' outer curves showed
# flats and kinks.
MAX_ERR = family.get('MAX_ERR', 2.5)
BOLD_IUP_TOLERANCE = 0.5  # the Bold master's own deltas (its counters narrowed, counter_squeeze), see exact_optimize
IUP_TOLERANCE = 2.0  # gvar deltas the rasterizer can re-infer within 2 units are dropped (section 25)


# ---------------------------------------------------------------------------------------------
# per-master drawing
# ---------------------------------------------------------------------------------------------


class Out:
    """One master's glyph data: outlines, advances, anchors, composites."""

    def __init__(self, p):
        self.p = p
        self.contours = {}
        self.adv = {}
        self.anchors = {}
        self.comps = {}
        self.cmap = {}
        self.bounds = {}
        self.topleft = {}
        self.shift = {}  # Bold only: how far each letter's outline moved from the interpolated one
        self.squeeze = {}  # Bold only: x -> how far a point at upright x moves as the letter's counters narrow (counter_squeeze)
        self.kind = {}  # name -> 'fixed' (own advance), 'mark' or 'tab': glyphs whose spacing is not sidebearings round the ink


def italicize(strokes, p):
    """Slant centerlines around mid-x-height *before* the pen expands them, with the pen's stress
    axis leaning by the same angle: a drawn italic's curves, not a sheared upright's."""
    if not p.slant:
        return strokes
    yc = p.xh / 2
    out = []
    for st in strokes:
        it = st.transformed(lambda q: (q[0] + (q[1] - yc) * p.slant, q[1]), slant=p.slant)
        # A square cut on a slanted stem dips below the baseline and pokes above the x-height
        # (7 units at Regular). Upright vertical stems are cut flat instead, as in any drawn italic.
        # Decided by segment type, never by value, so every master gets the same structure.
        if not st.closed:
            ends = (st.segs[0], st.segs[-1])
            it.caps = tuple('h' if c == 'b' and e[0] == 'L' and e[1][0] == e[-1][0] else c for c, e in zip(st.caps, ends))
        out.append(it)
    return out


def italicize_raw(contours, p):
    """Outlines drawn directly (not as strokes) are sheared around mid-x-height, like strokes."""
    if not p.slant:
        return contours
    yc = p.xh / 2
    return [transform_contour(c, lambda q: (q[0] + (q[1] - yc) * p.slant, q[1])) for c in contours]


# Round 5 (2), the upright Bold's rhythm and width ramp: the arched and round letters take BOLD_OPEN_SB of a stem sidebearing more a
# side at Bold, the straight i j t less (the h (1 - h) term is nothing at Regular and Black). Bold set n m h u o b d p q 2-8 units
# narrower than Regular (Inter's +14 to +37), so a line rich in them grew +1.2% at 700 and +4.5% at 800, a knee the eye reads on the
# weight axis, and its n gap over counter was 0.55 (Inter's 0.62). Now +1.6% at 700 and 0.586: the rhythm test's 0.59 ceiling at 700
# and the +2% cap at 600 ('Overview Activity...', 1.99%, which carries more i and t) hold it there.
BOLD_OPEN_SB = {**{n: 0.3 for n in 'nhmuobdpq'}, **{n: -0.15 for n in ('dotlessi', 'dotlessj', 't')}}


OGONEK_STEM = {'a', 'u', 'A', 'I', 'dotlessi', 'I.ss02'}  # the ogonek carries on the right side of a stem or a leg
OGONEK_ROUND = {'e', 'o', 'O', 'U', 'E', 'ae', 'AE', 'uni0259', 'uni018F'}  # it leaves the underside where that begins to climb; under E's arm, at its end


def ogonek_anchor(name, cs, p, xmax, dx, bottom):
    """Where the ogonek's right side leaves the letter (upright outlines, before the sidebearing's shift dx)."""
    if not GL.R20:
        return (xmax + dx - 70 - p.V * 0.3, 0)
    pts = [[GL.seg_point(s, i / 32) for i in range(33)] for c in cs for s in c]

    def side(y):  # the rightmost ink on a row
        return max(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for sg in pts for a, b in zip(sg, sg[1:]) if (a[1] - y) * (b[1] - y) <= 0 and a[1] != b[1])

    if name in OGONEK_STEM:  # read above any foot, serif or bar, and carried down for A's slanted leg
        lo, hi = p.xh * 0.35, p.xh * 0.55
        # Mono Italic's i turns out of its stem over a round corner: the ogonek starts where the foot lies on the line
        foot = min(q[0] for sg in pts for q in sg if q[1] <= p.H * 0.05)
        return (max(side(lo) - (side(hi) - side(lo)) * lo / (hi - lo), foot + p.V * 0.8) + dx, 0)
    if name in OGONEK_ROUND:
        return (max(q[0] for sg in pts for q in sg if q[1] <= p.H * 0.05) - (26 if name in ('E', 'AE') else 0) + dx, 0)
    return (bottom + 40, 0)  # no language sets one here; at a fixed step from the cedilla it shares that anchor's deltas


def draw_master(p, only=None):
    """`only`: draw just these glyphs, without composites (small_figures)."""
    o = Out(p)
    for name in only or GL.ORDER:
        cps, fn = GL.GLYPHS[name]
        g = GL.G(p)
        fn(g, p)
        family.glyph(g, p, name)
        if not p.italic and name in BOLD_OPEN_SB:  # Bold only: the h (1 - h) term is nothing at Regular and Black
            g.sb = tuple(sb + BOLD_OPEN_SB[name] * p.heavy * (1 - p.heavy) for sb in g.sb)
        cs = []
        for s in g.strokes:
            cs += expand(s, p.V, p.H)
        cs += g.raw
        # Spacing is measured on the upright drawing; the italic outlines replace it afterwards,
        # slanted around mid-x-height so that spacing carries over.
        italic_cs = [c for s in italicize(g.strokes, p) for c in expand(s, p.V, p.H)] + (g.raw if g.upright else italicize_raw(g.raw, p)) if p.slant else None
        for cp in cps:
            o.cmap[cp] = name
        if g.adv_fixed is not None:
            o.contours[name], o.adv[name] = [], g.adv_fixed
            o.kind[name] = 'fixed'
            continue
        bx = [contour_bounds(c) for c in cs]
        xmin, ymin = min(b[0] for b in bx), min(b[1] for b in bx)
        xmax, ymax = max(b[2] for b in bx), max(b[3] for b in bx)
        top = [q[0] for c in cs for sg in c for q in sg[1:] if q[1] > p.cap * 0.7]
        if g.mark:
            dx, adv = 0.0, 0
            o.kind[name] = 'mark'
        elif g.tab:
            o.kind[name] = 'tab'
            adv = p.fig_adv
            dx = (adv - (xmax - xmin)) / 2 - xmin + g.tab_dx
        else:
            unit = p.Sc if is_cap(name) else p.S
            l, r = g.sb[0] * unit, g.sb[1] * unit
            dx = l - xmin
            if p.heavy or (p.wght == 100 and not p.italic):
                # Thin upright too, a quarter unit over (round 5): its tighter sidebearings (THIN_OPEN_UPRIGHT) left the dots' edges on
                # half units, so the 53.6-unit dot rounded to 53 at Thin and 49 at Thin Display (test_dots_survive_thin asks 50), and
                # u's and mu's bowls a unit apart at 250 (55 px, test_eng_and_mu_share_the_arch_of_n_and_u asks 24): 54, 50 and 20 now.
                # A whole unit, so the heavy outlines round the same way whatever the spacing: a counter tip a few units
                # long moved by 6 degrees with the fraction. The italic's half unit over is the phase its s tip was fitted
                # at (27.3 / 35.8 / 47.8 / 58.4 at 750-900); the upright's ae tip would read 30.3 against 28.6 at 800 there.
                dx = round(dx) + (0.5 if p.italic else 0 if p.heavy else 0.25)
            adv = l + (xmax - xmin) + r
        upright = cs
        cs = [transform_contour(c, lambda q, dx=dx: (q[0] + dx, q[1])) for c in (italic_cs if italic_cs is not None else cs)]
        o.contours[name] = cs
        o.adv[name] = round(adv)
        o.bounds[name] = (xmin + dx, ymin, xmax + dx, ymax)
        o.topleft[name] = (min(top) if top else xmin) + dx  # leftmost ink in the top 30% (Ά's tonos)
        # capitals' accents clear the letter by 0.10 cap height, as Inter's, Geist's and Plex's (0.06 was cramped)
        top_y = {'x': p.xh, 'c': p.cap, 'a': p.asc}[g.ht] + {'x': 68, 'c': 70, 'a': 42}[g.ht]
        cx = (xmin + xmax) / 2 + dx
        a = {
            'top': (g.anchors.get('top_x', cx - dx) + dx, top_y),
            'bottom': ((g.anchors['bottom_x'] + dx) if 'bottom_x' in g.anchors else cx, 0),
            'topright': ((g.anchors['topright_x'] + dx) if 'topright_x' in g.anchors else xmax + dx + p.S * 0.35, g.anchors.get('topright_y', p.asc if g.ht == 'a' else p.cap)),
        }
        if name == 't':  # round 25: a mark stands over its stem, clear of its top, which is over the x-height (ṫ ẗ ran into it)
            tip = [q[0] + dx for c in upright for sg in c for q in sg[1:] if q[1] > ymax - 12]
            a['top'] = ((min(tip) + max(tip)) / 2, ymax + 48)
        a['ogonek'] = ogonek_anchor(name, upright, p, xmax, dx, a['bottom'][0])
        # the right edge of the stem at the ascender (or cap height): the caron of ď ľ ť Ľ stands clear of it
        a['edge'] = ((g.anchors['edge_x'] if 'edge_x' in g.anchors else max(top) if top else xmax) + dx, a['topright'][1])
        if 'stem_x' in g.anchors:  # a stem's middle: Đ's bar, ƒ's hook
            a['stem'] = (g.anchors['stem_x'] + dx, 0)
        if 'horn_x' in g.anchors:
            a['horn'] = (g.anchors['horn_x'] + dx, g.anchors['horn_y'])
        a.update({k: (v[0] + dx, v[1]) for k, v in g.anchors.items() if k.startswith('mk_')})  # traced scripts' marks
        o.anchors[name] = a
    if only:
        return o
    small_figures(o)
    add_composites(o)
    family.master(o)
    return o


family.draw_master = draw_master  # for a family that takes drawings from another master


FIGS = ('zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine')
# Round 22: the superior, inferior and fraction figures were the figures scaled to 0.6, their strokes too: 45 units beside a 76 stem at
# Regular (Inter's 70 beside 85). They are drawn at a heavier weight (master's weight -> theirs) and scaled a little less. Black's are
# lighter than Black: its fractions were 1.2-1.3x Inter's ink
SMALL_K = {'mono': 0.6}.get(family.NAME, 0.64)  # Mono's fractions have one cell
SMALL_WGHT = [(100, 170), (400, 500), (900, 880)] if family.NAME == 'serif' else [(100, 170), (400, 470), (900, 820)]  # Serif's hairlines need more

family.small = SMALL_K, SMALL_WGHT


# Round 26: ™ was T and M at half size, strokes too: 0.48 of Inter's weight at Thin (a pale scratch), 1.28 at Black. (weight, drawn from)
RING_LETTER_WGHT = [(100, 300), (400, 400), (900, 900)]  # Serif's letter in ®
TM_WGHT = [(100, 215), (400, 450), (900, 700)]


def raised(o, name, letters, k, wghts, height, tail, side=0):
    """A small raised sign of full-size letters, each master drawn at a weight of its own (`wghts`): scaled, their strokes scaled too."""
    p = o.p
    d = draw_master(P(wght=params_pw(p.wght, wghts), opsz=p.opsz, italic=p.italic), only=letters)
    x, cs, boxes = side, [], []
    for n in letters:
        dy = p.cap - height(d.p) * k
        cs += [transform_contour(c, lambda q, x=x: (q[0] * k + x, q[1] * k + dy)) for c in d.contours[n]]
        x0, y0, x1, y1 = d.bounds[n]
        boxes.append((x0 * k + x, y0 * k + dy, x1 * k + x, y1 * k + dy))
        x += d.adv[n] * k
    o.comps.pop(name, None)
    o.contours[name] = cs
    o.bounds[name] = (boxes[0][0], min(b[1] for b in boxes), boxes[-1][2], max(b[3] for b in boxes))
    o.adv[name], o.topleft[name], o.kind[name], o.anchors[name] = round(x + side + tail), boxes[0][0], 'lerp', {}


def small_figures(o):
    """zero.sups to nine.sups as outlines; .sinf, .numr and .dnom are the same ones moved (add_composites)."""
    p, k = o.p, SMALL_K
    d = draw_master(P(wght=params_pw(p.wght, SMALL_WGHT), opsz=p.opsz, italic=p.italic), only=FIGS + extras.SMALL)
    y = p.cap * (1 - k)
    for f in FIGS + extras.SMALL:
        n = f + '.sups'
        # heavy, ²³ and ⁴⁵ touched (round 16). Mono's stand in its cell
        adv = d.adv[f] * k * 0.92 + (SUP_OPEN * GL.black_share(p) if family.NAME != 'mono' else 0)
        x = (adv - d.adv[f] * k) / 2
        slant = (y - p.xh / 2 + k * d.p.xh / 2) * p.slant  # the outline is slanted already, round the middle of the full-size x-height
        o.contours[n] = [transform_contour(c, lambda q: (q[0] * k + x + slant, q[1] * k + y)) for c in d.contours[f]]
        x0, y0, x1, y1 = d.bounds[f]
        o.bounds[n] = (x0 * k + x, y0 * k + y, x1 * k + x, y1 * k + y)
        o.adv[n], o.topleft[n], o.kind[n], o.anchors[n] = round(adv), d.topleft[f] * k + x, 'lerp', {}


DIALYTIKA_DOT = 'dialytikadot' if family.NAME == 'condensed' else 'dotaccentcomb'


def _dialytika_tonos(o):
    """How far ΐ's and ΰ's dots sit left and right of the tonos's centre: each clears the leaning
    tonos (greek.m_tonos: from (-28, 0) to (28, 160)) by 22 units at the dot's own height."""
    p, (x0, _, x1, _) = o.p, o.bounds[DIALYTIKA_DOT]
    d, hw = x1 - x0 if family.NAME == 'condensed' else p.dot * 0.95, p.mt * 0.55
    return 28 + hw + 22 + d / 2, -28 + 56 * d / 160 + hw + 22 + d / 2


DIALYTIKA_KEEP = ((4, 12), (8, 32))  # units kept over that, left and right, at Regular and Black: the outer dot met a λ (ΐλ)


def _dots_room(o, base, left, right):
    """What the advance of ΐ or ΰ grows by on each side, its dots reaching `left` and `right` of the top anchor: only as far as
    they pass the plain dialytika's. Round 16: the whole overhang went in, and left a hole on both sides of the letter (Μαΐου)."""
    xmin, _, xmax, _ = o.bounds[base]
    x, (d0, _, d1, _) = o.anchors[base]['top'][0], o.bounds['dieresiscomb']
    whole = max(0.0, xmin - (x - left)), max(0.0, x + right - xmax)
    if not takes('dialytika'):
        return whole
    past = min(xmin, x + d0) - (x - left), x + right - max(xmax, x + d1)
    keep = [reg + (black - reg) * GL.black_share(o.p) for reg, black in DIALYTIKA_KEEP]
    return tuple(min(w, max(0.0, n + k)) for w, n, k in zip(whole, past, keep))  # ΰ's dots barely pass ϋ's: never more than before


def _poly_group(o, p, marks):
    """Polytonic marks laid out around (0, 0), the anchor: a breathing beside an acute or grave
    (breathing first, as read), a perispomeni above a breathing or dialytika, an acute or grave
    between dialytika's dots (as ΐ), anything else alone and centred. Returns parts and bounds."""
    bd = lambda m: o.bounds[m]  # noqa: E731
    cen = lambda m: -(bd(m)[0] + bd(m)[2]) / 2  # noqa: E731
    if len(marks) == 1:
        parts = [(marks[0], cen(marks[0]), 0)]
    else:
        first, second = marks
        if first == 'dieresiscomb' and second in ('tonoscomb', 'gravecomb'):
            dl, dr = _dialytika_tonos(o)
            if second == 'gravecomb':  # it leans further than the tonos: heavy, it ran into both dots (Regular's stand clear)
                wide, b = (bd(second)[2] - bd(second)[0]) / 2 + 22 + p.dot * 0.95 / 2, GL.black_share(p)
                dl = dr = dl + (wide - dl) * b
            parts = [(DIALYTIKA_DOT, -dl, 0), (DIALYTIKA_DOT, dr, 0), (second, cen(second), 10)]
        elif second == 'perispomenicomb':
            parts = [(first, cen(first), 0), (second, cen(second), bd(first)[3] + p.mt * 0.4 - bd(second)[1])]
        else:  # breathing + acute or grave, side by side
            wf, ws, gap = bd(first)[2] - bd(first)[0], bd(second)[2] - bd(second)[0], 20 + p.mt * 0.2
            x0 = -(wf + gap + ws) / 2
            parts = [(first, x0 - bd(first)[0], 0), (second, x0 + wf + gap - bd(second)[0], 0)]
    xs = [b for g, x, y in parts for b in (o.bounds.get(g, (0, 0, 0, 0))[0] + x, o.bounds.get(g, (0, 0, 0, 0))[2] + x)]
    ys = [o.bounds.get(g, (0, 0, 0, 0))[1] + y for g, x, y in parts]
    return parts, (min(xs), min(ys), max(xs))


def _spacing_group(o, comp, name, marks, cp):
    """A spacing accent: the mark group at the x-height, with the spacing accents' sidebearings
    either side of its ink (a fixed width left ΅'s dots hanging out of it)."""
    p = o.p
    parts, (x0, _, x1) = _poly_group(o, p, marks)
    sb = p.S * 0.6
    comp(name, [(g, sb - x0 + x, p.xh + 68 + y, 1) for g, x, y in parts], sb * 2 + (x1 - x0), cp)


def add_polytonic(o, comp, at, tw):
    """Greek Extended. A lowercase takes its marks above; a capital takes them before it at the cap
    height (the letter moving right, as for the tonos). Both take the iota subscript below, as
    Inter and Plex set even the capitals (ᾼ). The spacing forms (᾿ ῾ ῀ ΅ ...) centre their marks in an accent's
    width."""
    p, S = o.p, o.p.S
    for cp in GREEK_POLY:
        ch = chr(cp)
        d = unicodedata.normalize('NFD', ch)
        name = 'uni%04X' % cp
        if len(eq := unicodedata.normalize('NFC', ch)) == 1 and 0x370 <= ord(eq) < 0x400 and ord(eq) in GREEK_ACCENTED:
            # ά έ ... ΐ ΰ with an oxia are canonically the tonos letters: the same glyph, not one that sets otherwise
            o.cmap[cp] = 'uni%04X' % ord(eq)
            continue
        if d == '\u03b9':  # ι prosgegrammeni is the iota
            comp(name, [('uni03B9', 0, 0, 1)], o.adv['uni03B9'], cp)
            continue
        if d[0] in POLY_MARK:  # a spacing accent
            _spacing_group(o, comp, name, [POLY_MARK[m] for m in d][:2], cp)
            continue
        base = ALIAS.get(ord(d[0]), 'uni%04X' % ord(d[0]))
        isub = '\u0345' in d
        ms = [POLY_MARK[m] for m in d[1:] if m != '\u0345']
        if ch.isupper() or ch.istitle():
            shift, parts = 0.0, []
            if ms:
                grp, (gx0, gy0, gx1) = _poly_group(o, p, ms)
                ox = S * 0.15 - gx0
                shift = max(0.0, S * 0.15 + (gx1 - gx0) + S * 0.55 - o.topleft.get(base, o.bounds[base][0]))
                parts = [(g, ox + x, p.cap - 150 - gy0 + y, 1) for g, x, y in grp]
            parts.insert(0, (base, shift, 0, 1))
            if isub:
                m, bx, by, a_ = at(base, 'ypogegrammenicomb', 'bottom')
                parts.append((m, bx + shift, by, a_))
            comp(name, parts, o.adv[base] + shift, cp)
            o.anchors[name] = {k: (v[0] + shift, v[1]) for k, v in o.anchors[base].items()}
            continue
        parts = [(base, 0, 0, 1)]
        if ms:
            bx, by = o.anchors[base]['top']
            grp, _ = _poly_group(o, p, ms)
            parts += [(g, bx + x, by + y, 1) for g, x, y in grp]
        if isub:
            parts.append(at(base, 'ypogegrammenicomb', 'bottom'))
        comp(name, parts, o.adv[base], cp)  # ῒ and ῢ too: a grave stands on a word's last syllable, so their dots meet no tall letter
        o.anchors[name] = o.anchors[base]


# Round 13: marks that hang out of the letter on the right (the caron of ď ľ ť, the horn of ơ ư, ł's bar) widen its advance: heavy, they
# ran through the next letter. Shares of the sidebearing unit.
CARON_CLEAR = 0.25  # between the stem and the caron, which was fused with it
CARON_RSB = 0.2  # the caron keeps this inside the advance
HORN_OUT = 0.3  # a horn may reach this far out of it at Regular, not at all at Black
LSLASH_LEFT = 0.2  # Black's bar stands this share of a stem further left, where it barely left the stem
CAP_LSLASH_LEFT = 52  # units Black's Ł moves the bar left (Sans's; the siblings' by their stem)
LSLASH_OUT = (0.5, -0.15)  # and ł's bar this far, at Regular and at Black

BAR_D_SB = 18  # Đ's bar stays this far inside its advance
OE_OPEN = 0.2


STACK_IN = 0.45  # Black's acute, grave and hook stand this share of their stroke over a small letter's circumflex (0.35 up to Regular)
STACK_IN_CASE = 0.2  # and over a capital's, which has no ascender to clear and rises only STACK_UP_CASE units
STACK_UP_CASE = 20
STACK_CLEAR = 20  # and their foot this far over the ascender
STACK_DOT_CLEAR = 15  # Condensed: their foot this far over an i's dot
STACK_DOT_CAPTION = 37  # and higher on the Caption master: Black's own rise, added to Caption's, stops short of Black Caption's dot by this
# round 15: heavier or at Display sizes the foot still dipped under the ascender (ồh ếh met: Bold and Black at opsz 48, Bold Italic).
STACK_LIFT = (60, 55)  # units higher on the Display master, and at Black


def stack_beside(o, circumflex):
    """How far a Vietnamese acute, grave or hook reaches in over the circumflex it stands beside, and how high its foot is over the
    circumflex's. Round 13: heavier, it rises until Black's passes over the next letter's ascender (ếh met), and off the circumflex. Condensed's narrow letters need all of it from Regular up."""
    p, case = o.p, circumflex.endswith('.case')
    b = GL.thin_blend(p) if family.NAME == 'condensed' and not case else GL.black_share(p)
    _, y0, _, y1 = o.bounds[circumflex]
    low = (y1 - y0) * 0.45
    high = low + STACK_UP_CASE if case else p.asc + STACK_CLEAR - p.xh - 68
    lift = 0
    if not case and family.NAME not in ('mono', 'condensed'):  # theirs clear already
        high += STACK_LIFT[1]
        lift = STACK_LIFT[0] if p.opsz == 48 else 0  # Display's lower x-height took the foot down with it
    if not case and family.NAME == 'condensed':  # and over the next i's dot, which Black and Caption raise past the ascender (rồi, tuổi)
        dot, _, dy, _ = o.comps['i'][-1]
        lift = max(0.0, dy + o.bounds[dot][3] + STACK_DOT_CLEAR - p.xh - 68 - (low + (high - low) * b)) + STACK_DOT_CAPTION * GL.caption(p)
    return p.mt * (0.35 + ((STACK_IN_CASE if case else STACK_IN) - 0.35) * b), low + (high - low) * b + lift


SUP_OPEN = 40  # units a superior or inferior figure's advance grows by at Black


def fraction_places(o):
    """Where the slash and the denominator of ¼ ½ ¾ stand from the numerator's advance on: where `frac` sets a typed 1/2. They were
    pulled together, and the numerator ran into the slash. Mono keeps them so, in its one cell."""
    fr = o.adv['fraction']
    return (-fr * 0.5 - o.p.S * 0.2, fr * 0.2) if family.NAME == 'mono' else (0, fr)


def add_composites(o):
    p = o.p
    C = o.comps

    def comp(name, parts, adv, cp=None):
        C[name] = parts  # [(glyph, dx, dy, scale)]
        o.adv[name] = round(adv)
        if cp is not None:
            o.cmap[cp] = name

    def at(base, mark, anchor):
        bx, by = o.anchors[base][anchor]
        return (mark, bx, by, 1)

    # i and j are dotless + dot so every accent on them is consistent
    # (the i and j dots keep their own height: the dot accent's lift is for ż, ė, ċ)
    # Round 5, upright 3: the Caption master lifts them I_DOT_CAP8 units (the dot's size is P.dot's): 68 units over the stem read as one
    # mark with it at 11 px, DPR 1 ("Settings" at 300 and 400), where Inter keeps 89-101. opsz 11 carries half of it (88 units).
    def dot_ij(base):
        m, bx, by, a = at(base, 'dotaccentcomb', 'top')
        return (m, bx, by - GL.lift_dots(p) + (GL.I_DOT_CAP8 * GL.caption(p) if not p.italic else 0), a)

    comp('i', [('dotlessi', 0, 0, 1), dot_ij('dotlessi')], o.adv['dotlessi'], ord('i'))
    comp('j', [('dotlessj', 0, 0, 1), dot_ij('dotlessj')], o.adv['dotlessj'], ord('j'))
    o.anchors['i'] = o.anchors['dotlessi']
    o.anchors['j'] = o.anchors['dotlessj']
    # turned comma above (ģ)
    cadv = o.adv['comma']
    comp('commaturnedabovecomb', [('commaaccentcomb', 0, -40, -1)], 0)
    # ḏ ḫ: the macron and the breve, as far under the baseline as the dot below
    for m, cp in (('macroncomb', 0x331), ('brevecomb', 0x32E)):
        comp(f'uni{cp:04X}', [(m, 0, o.bounds['dotbelowcomb'][3] - o.bounds[m][3], 1)], 0, cp)

    # Every accented I and l also gets a plain variant, so ss02 switches Í and ľ along with I
    # and l instead of leaving a mixed word.
    accents = accented_chars()
    accents += [(ch, base, marks, '.ss02') for ch, base, marks in accents if base in 'Il']
    for ch, base, marks, *alt in accents:
        sfx = alt[0] if alt else ''
        # an accent above replaces the dot; one below (į) keeps it
        above = any(m not in BOTTOM for m in marks)
        b = ({'i': 'dotlessi', 'j': 'dotlessj'}.get(base, base) if above else base) + sfx
        parts = [(b, 0, 0, 1)]
        adv = o.adv[b]
        prev = None  # the last top mark placed: (glyph, x, y)
        for m in marks:
            if m == 'caroncomb.alt':
                bx, by = o.anchors[b]['topright']
                mb = o.bounds[m]
                if family.NAME != 'mono':  # one cell: its caron keeps its place
                    edge = o.anchors[b]['edge'][0]
                    left = edge + p.S * CARON_CLEAR
                    if b == 'L':  # over the middle of the foot, inside the advance
                        left = max(left, (edge + o.bounds[b][2] - mb[2] + mb[0]) / 2)
                    bx = left - mb[0]
                    adv = max(adv, bx + mb[2] + p.S * CARON_RSB)
                parts.append((m, bx, by, 1))
            elif m == 'horncomb':
                bx, by = o.anchors[b]['horn']
                parts.append((m, bx, by, 1))
                adv = max(adv, bx + o.bounds[m][2] - p.S * HORN_OUT * (1 - GL.black_share(p)))
            elif m == 'ogonekcomb' and base in 'au' and takes('ogonek_join') and not GL.R20:  # their bowls and the neck closed a pinhole in
                parts.append(at(b, m + '.join', BOTTOM[m]))
            elif m in BOTTOM:
                parts.append(at(b, m, BOTTOM[m]))
            elif m == 'commaturnedabovecomb':
                parts.append(at(b, m, 'top'))
            else:
                mk = m + '.case' if ch.isupper() else m
                bx, by = o.anchors[b]['top']
                if prev is not None:
                    # Vietnamese stacks: acute, grave and hook sit beside a circumflex, to its
                    # right as in Inter and Plex; anything else stacks above the first mark
                    pm, px, py = prev
                    pb, mb = o.bounds[pm], o.bounds[mk]
                    if pm.startswith('circumflexcomb') and m in ('acutecomb', 'gravecomb', 'hookabovecomb'):
                        dx, dy = stack_beside(o, pm)
                        bx, by = px + pb[2] - mb[0] - dx, py + dy - mb[1]
                    else:
                        bx, by = px, py + pb[3] + p.mt * 0.45 - mb[1]
                parts.append((mk, bx, by, 1))
                prev = (mk, bx, by)
        comp(glyph_name(ch) + sfx, parts, adv, None if sfx else ord(ch))
        o.anchors[glyph_name(ch) + sfx] = o.anchors[b]

    S = p.S
    ov = lambda name: o.adv[name]  # noqa: E731
    pd = GL.period_dot(p)
    comp('colon', [('period', 0, 0, 1), ('period', 0, p.xh - pd, 1)], ov('period'), ord(':'))
    # the semicolon's dot stands over the comma's head (its flat top), not at the period's place: the comma's tail swings left of
    # its head, so the dot sat 25 units left of it at Regular (40 after round 5's longer swing)
    ctop = max(q[1] for c in o.contours['comma'] for sg in c for q in sg[1:])
    head = [q[0] for c in o.contours['comma'] for sg in c for q in sg[1:] if q[1] > ctop - 0.5]
    pb = o.bounds['period']
    comp('semicolon', [('comma', 0, 0, 1), ('period', (min(head) + max(head)) / 2 - (pb[0] + pb[2]) / 2, p.xh - pd, 1)], ov('comma'), ord(';'))
    comp('exclamdown', [('exclam', ov('exclam'), p.xh, -1)], ov('exclam'), 0xA1)
    comp('questiondown', [('question', ov('question'), p.xh + 10, -1)], ov('question'), 0xBF)
    d = p.dot
    # a turned comma: its tail tip (the comma's depth below its head) reaches the cap height
    lq = p.cap - (GL.comma_depth(p) - 0.05) * d
    comp('quoteright', [('comma', 0, p.cap - d, 1)], cadv, 0x2019)
    comp('quoteleft', [('comma', cadv, lq, -1)], cadv, 0x2018)
    comp('quotesinglbase', [('comma', 0, 0, 1)], cadv, 0x201A)
    # the marks stand apart by their own width again at Thin (Inter's double quote is 2.9 marks wide there, 2.2 at Regular and Black: gaps of 1.9, 1.24 and 1.18 marks)
    cb = o.bounds['comma']
    gap = max(d + S * 0.55, (cb[2] - cb[0]) * (1.75 - 0.55 * GL.thin_blend(p) + GL.QUOTE_GAP_HEAVY * p.heavy))  # Black: 1.28 marks, its wedges stood 35 units apart and read as one block
    comp('quotedblright', [('comma', 0, p.cap - d, 1), ('comma', gap, p.cap - d, 1)], cadv + gap, 0x201D)
    comp('quotedblleft', [('comma', cadv, lq, -1), ('comma', cadv + gap, lq, -1)], cadv + gap, 0x201C)
    comp('quotedblbase', [('comma', 0, 0, 1), ('comma', gap, 0, 1)], cadv + gap, 0x201E)

    # stroked / combined letters
    # the D moves right only where its sidebearing is too small to hold the bar's end (Black, Condensed)
    stem = o.anchors['D']['stem'][0]
    out = max(0.0, BAR_D_SB - (stem + o.bounds['barcomp.D'][0]))
    for name, cp in (('Eth', 0xD0), ('Dcroat', 0x110)):
        comp(name, [('D', out, 0, 1), ('barcomp.D', stem + out, 0, 1)], ov('D') + out, cp)
    comp('dcroat', [('d', 0, 0, 1), ('barcomp.d', o.bounds['d'][0], 0, 1)], ov('d'), 0x111)
    comp('Hbar', [('H', 0, 0, 1), ('barcomp.H', o.bounds['H'][0], 0, 1)], ov('H'), 0x126)
    comp('hbar', [('h', 0, 0, 1), ('barcomp.h', o.bounds['h'][0], 0, 1)], ov('h'), 0x127)
    b = o.bounds['T']
    comp('Tbar', [('T', 0, 0, 1), ('barcomp.T', (b[0] + b[2]) / 2, 0, 1)], ov('T'), 0x166)
    tx = o.bounds['t'][0] + p.nw * 0.6 * 0.24 + p.V * 0.12 + p.V / 2  # mirrors _t's stem position
    comp('tbar', [('t', 0, 0, 1), ('barcomp.t', tx, 0, 1)], ov('t'), 0x167)
    stem = o.bounds['L'][0] + p.V / 2
    # Round 30: the growing stem swallowed the bar's left end (round 13 shortened it for the ł): gone at Black. It keeps Regular's reach.
    comp('Lslash', [('L', S * 0.5, 0, 1), ('lslash.comp', stem + S * 0.5 - CAP_LSLASH_LEFT * p.V / BLACK_STEM * GL.black_share(p), 0, 1)], ov('L') + S * 0.5, 0x141)
    for sfx in ('', '.ss02'):
        stem = o.bounds['l' + sfx][0] + p.V / 2
        b = GL.black_share(p)
        x = stem + S * 0.6 - (p.V * LSLASH_LEFT * b if family.NAME != 'mono' else 0)  # Mono centres its bar itself
        out = LSLASH_OUT[0] + (LSLASH_OUT[1] - LSLASH_OUT[0]) * b
        comp('lslash' + sfx, [('l' + sfx, S * 0.6, 0, 1), ('lslash.comp', x, 0, 1)],
             max(ov('l' + sfx) + S * 1.2, x + o.bounds['lslash.comp'][2] - S * out), None if sfx else 0x142)
    comp('Ldot', [('L', 0, 0, 1), ('periodcentered', o.bounds['L'][0] + p.V + S * 0.5 - S * 0.9, p.cap * 0.5 - p.xh * 0.5, 1)], ov('L'), 0x13F)
    for sfx in ('', '.ss02'):
        comp('ldot' + sfx, [('l' + sfx, 0, 0, 1), ('periodcentered', ov('l' + sfx) - S * 0.6, 0, 1)], ov('l' + sfx) + ov('periodcentered') - S * 0.6, None if sfx else 0x140)
    comp('Oslash', [('O', 0, 0, 1), ('slashcomp.cap', o.bounds['O'][0], 0, 1)], ov('O'), 0xD8)
    comp('oslash', [('o', 0, 0, 1), ('slashcomp.lc', o.bounds['o'][0], 0, 1)], ov('o'), 0xF8)
    # Round 12: the E's stem covers the O's side (which stood 0.15 of a stem out of it between the arms; Serif's left slivers behind it). The
    # width that takes comes out of the sidebearings up to Regular, whose advance is pinned, and widens the heavier ones.
    b = GL.black_share(p)
    ox = o.bounds['O'][2] - p.V * 1.15 - o.bounds['E'][0]
    cap_V = p.V if family.ACTIVE else GL.cap_pen(p, 'E').V
    wider = o.bounds['O'][2] - o.anchors['E']['stem'][0] - cap_V / 2 - ox + (p.V * 0.05 if p.italic else 0)  # the italic's Bold O leans a little further out
    left = -wider / 2 * (1 - b)
    comp('OE', [('O', left, 0, 1), ('E', ox + left + wider, 0, 1)], ox + wider * b + ov('E'), 0x152)
    # Black's e stands a full stem over the o's side, not 1.2: each bit into the other's counter
    ox = o.bounds['o'][2] - p.V * (1.2 - OE_OPEN * b) - o.bounds['e'][0]
    comp('oe', [('o', 0, 0, 1), ('e', ox, 0, 1)], ox + ov('e'), 0x153)
    # ﬁ ﬂ: the two letters as typed (ccmp takes them apart again, for the kerning and the features). ƒ: the italic f, which descends, or f and
    # the j's hook
    comp('fi', [('f', 0, 0, 1), ('i', ov('f'), 0, 1)], ov('f') + ov('i'), 0xFB01)
    comp('fl', [('f', 0, 0, 1), ('l', ov('f'), 0, 1)], ov('f') + ov('l'), 0xFB02)
    own = {'mono': 'f.cv03', 'serif': 'f.hook'}.get(family.NAME)
    f = 'f' if p.italic or not own else own
    parts = [(f, 0 if f != 'f.hook' else o.anchors['f']['stem'][0] - o.anchors[f]['stem'][0], 0, 1)]
    if not own and not p.italic:
        parts.append(('dotlessj', o.anchors['f']['stem'][0] - o.anchors['dotlessj']['top'][0], 0, 1))
    comp('florin', parts, ov('f'), 0x192)
    for sfx in ('', '.ss02'):
        comp('IJ' + sfx, [('I' + sfx, 0, 0, 1), ('J', ov('I' + sfx) - S * 0.4, 0, 1)], ov('I' + sfx) + ov('J') - S * 0.4, None if sfx else 0x132)
    comp('ij', [('i', 0, 0, 1), ('j', ov('i') - S * 0.4, 0, 1)], ov('i') + ov('j') - S * 0.4, 0x133)
    # Croatian digraphs (old Yugoslav encodings): two letters set at their normal spacing
    for cp, a, b in ((0x1C4, 'D', 'uni017D'), (0x1C5, 'D', 'uni017E'), (0x1C6, 'd', 'uni017E'), (0x1C7, 'L', 'J'), (0x1C8, 'L', 'j'),
                     (0x1C9, 'l', 'j'), (0x1CA, 'N', 'J'), (0x1CB, 'N', 'j'), (0x1CC, 'n', 'j')):
        gap = S * 0.35 if a == 'l' else 0  # a composite is never kerned: the tailed l keeps clear of j itself
        comp('uni%04X' % cp, [(a, 0, 0, 1), (b, ov(a) + gap, 0, 1)], ov(a) + gap + ov(b), cp)
    comp('napostrophe', [('quoteright', 0, 0, 1), ('n', cadv - S * 0.4, 0, 1)], cadv - S * 0.4 + ov('n'), 0x149)

    # spacing accents
    for name, cp in ((n, sp) for n, _c, _f, sp in GL.MARKS if sp):
        b = name in GL.TOP_MARKS
        w = 170 + p.V * 0.5 + 2 * S * 0.6
        comp(name.replace('comb', '') if name != 'dotaccentcomb' else 'dotaccent', [(name, w / 2 - GL.MARK_DX.get(name, 0), p.xh + 68 if b else 0, 1)], w, cp)

    # figures: proportional, superior/inferior, numerator/denominator — all from the same outlines
    figs = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
    # figures keep their untightened sidebearing: Black's tighter S closed '13' into a clot (their advances are tabular-fixed)
    # Black's proportional figures open by FIG_OPEN of it a side (round 4): 34 and 45 set 0.52x the HH gap upright and 0.45x in the
    # italic, where they nearly touched (Inter's 0.80x)
    for f in figs:
        b = o.bounds[f]
        tight = {'one': 0.9}.get(f, 0.62) + FIG_OPEN * p.heavy
        l = p.Sfig * tight
        pl = GL.pnum_left(p, f)
        comp(f + '.pnum', [(f, l + pl - b[0], 0, 1)], l + pl + (b[2] - b[0]) + p.Sfig * tight)
        s, sw, down = f + '.sups', o.adv[f + '.sups'], -p.cap * (1 - SMALL_K)
        comp(f + '.sinf', [(s, 0, down - p.cap * 0.14, 1)], sw)
        comp(f + '.numr', [(s, 0, 0, 1)], sw)
        comp(f + '.dnom', [(s, 0, down, 1)], sw)
    comp('zero.zero.pnum', [('zero.slash', p.Sfig * (0.62 + FIG_OPEN * p.heavy) - o.bounds['zero.slash'][0], 0, 1)], o.adv['zero.pnum'])
    # the dotted zero (ss01): zero.dot.tf is drawn at the tabular advance, zero.dot is the proportional one, set as zero.pnum is
    comp('zero.dot', [('zero.dot.tf', p.Sfig * (0.62 + FIG_OPEN * p.heavy) - o.bounds['zero.dot.tf'][0], 0, 1)], o.adv['zero.pnum'])
    # old-style figures: 0 1 2 drawn short (glyphs.py), 3 4 5 7 9 the lining figure hung below
    # the line so its top meets the short ones', tabular and proportional
    drop = p.cap - p.xh * GL.OSF_HEIGHT
    for f in OSF:
        if f + '.osf' not in o.bounds:
            comp(f + '.osf', [(f, 0, -drop, 1)], o.adv[f])
        src, dy = (f + '.osf', 0) if f + '.osf' in o.bounds else (f, -drop)
        b = o.bounds[src]
        tight = {'one': 0.9}.get(f, 0.62) + FIG_OPEN * p.heavy
        comp(f + '.osf.pnum', [(src, p.Sfig * tight - b[0], dy, 1)], p.Sfig * tight + (b[2] - b[0]) + p.Sfig * tight)
    # 1. Proportional figures by default: running text is the common case, and a tabular "1"
    # in a sentence leaves a hole ("$1, 117"). Tables opt in with font-variant-numeric:
    # tabular-nums, which cascivo's own table components already set.
    for f in figs:
        o.cmap[ord('0') + figs.index(f)] = f + '.pnum'
    o.cmap[0xB9] = 'one.sups'
    o.cmap[0xB2] = 'two.sups'
    o.cmap[0xB3] = 'three.sups'
    fw = o.adv['one.sups']
    slash, den = fraction_places(o)
    for cp, a, b in ((0xBC, 'one', 'four'), (0xBD, 'one', 'two'), (0xBE, 'three', 'four')):
        comp(f'{a}{b}frac', [(a + '.numr', 0, 0, 1), ('fraction', fw + slash, 0, 1), (b + '.dnom', fw + den, 0, 1)], 2 * fw + den, cp)
    symbols.composites(o, comp, (slash, den))
    # ordinals larger than the superior figures, tops at the cap height: at 0.6 they were 0.75x
    # Inter's and Geist's size and sat 0.14 x-height low
    ko = 0.7
    oy = p.cap - p.xh * ko
    comp('ordfeminine', [('a', 0, oy, ko)], o.adv['a'] * ko + S * 0.3, 0xAA)
    comp('ordmasculine', [('o', 0, oy, ko)], o.adv['o'] * ko + S * 0.3, 0xBA)
    if family.NAME != 'condensed':  # which raises its own (family.TM_K)
        raised(o, 'trademark', ('T', 'M'), 0.5, TM_WGHT, lambda q: q.cap, S)
        o.cmap[0x2122] = 'trademark'
    # (R) is a raised mark, about two thirds of (C), as in Inter and Geist: drawn as large as
    # (C), it stood 1.44x their size and sat below the cap height's middle
    for name, cp, letter, ring in (('copyright', 0xA9, 'C', 'ring.circle'), ('registered', 0xAE, 'R', 'ring.circle.small')):
        if family.NAME != 'serif':  # the letters drawn for the ring (glyphs.py)
            comp(name, [(ring, 0, 0, 1), at(ring, {'C': 'copyright.c', 'R': 'registered.r'}[letter], 'top')], o.adv[ring], cp)
            continue
        # Serif keeps its serifed capitals, scaled: the C to about RING_C's height, by one scale at every weight (a component's scale can't vary)
        rb = o.bounds[ring]
        s = (0.55 if letter == 'C' else 0.5) * (rb[3] - rb[1]) / (o.bounds['ring.circle'][3] - o.bounds['ring.circle'][1])
        lw = o.bounds[letter][2] - o.bounds[letter][0]
        lx = (rb[0] + rb[2]) / 2 - (o.bounds[letter][0] + lw / 2) * s
        ly = (rb[1] + rb[3]) / 2 - p.cap * s / 2
        if letter == 'C':
            comp(name, [(ring, 0, 0, 1), (letter, lx, ly, s)], o.adv[ring], cp)
            continue
        # Round 29: scaled, a Thin R's hairlines were 3 units, and the screen dropped its stem. Drawn from a heavier master there.
        d = draw_master(P(wght=params_pw(p.wght, RING_LETTER_WGHT), opsz=p.opsz, italic=p.italic), only=(letter,))
        db = d.bounds[letter]
        lx += ((o.bounds[letter][0] + o.bounds[letter][2]) - (db[0] + db[2])) / 2 * s
        o.contours[name] = list(o.contours[ring]) + [transform_contour(c, lambda q: (q[0] * s + lx, q[1] * s + ly)) for c in d.contours[letter]]
        o.bounds[name], o.adv[name], o.topleft[name], o.kind[name], o.anchors[name] = rb, o.adv[ring], rb[0], 'lerp', {}
        o.cmap[cp] = name

    # case-sensitive forms: punctuation centred on capitals instead of lowercase
    lift = (p.cap - p.xh) / 2
    for n in ('hyphen', 'endash', 'emdash', 'guilsinglleft', 'guilsinglright', 'guillemotleft', 'guillemotright', 'periodcentered', 'bullet'):
        comp(n + '.case', [(n, 0, lift, 1)], o.adv[n])
    # each is lifted so its ink centres on the cap height (350): they were lifted a fixed 36 and sat 19 units low
    for n in ('parenleft', 'parenright', 'bracketleft', 'bracketright', 'braceleft', 'braceright'):
        comp(n + '.case', [(n, 0, p.cap / 2 - (o.bounds[n][1] + o.bounds[n][3]) / 2, 1)], o.adv[n])
    comp('at.case', [('at', 0, 50, 1)], o.adv['at'])
    o.cmap.pop(0xAD, None)  # soft hyphen should never render; leave it unmapped

    # Cyrillic and Greek letters that are a Latin shape are that glyph, by reference (ss02 included)
    comp('uni03B4', [('o', 0, 0, 1), ('deltaneck', o.bounds['o'][0] - o.anchors['deltaneck']['mk_bowl'][0], 0, 1)], o.adv['o'], 0x3B4)
    for cp, latin in ALIAS.items():
        n = 'uni%04X' % cp
        comp(n, [(latin, 0, 0, 1)], o.adv[latin], cp)
        o.anchors[n] = o.anchors.get(latin) or o.anchors.get({'hbar': 'h'}.get(latin, latin), {})  # ; and · carry none
        if latin + '.ss02' in o.adv:
            comp(n + '.ss02', [(latin + '.ss02', 0, 0, 1)], o.adv[latin + '.ss02'])
    for cp, n in SIGN_ALIAS.items():
        if cp in extras.MATH_OWN:
            continue
        comp('uni%04X' % cp, [(n, 0, 0, 1)], o.adv[n], cp)
    for cp, latin in (armenian.ALIAS if ARMENIAN else {}).items():  # ։ and ֊: the colon and hyphen
        comp('uni%04X' % cp, [(latin, 0, 0, 1)], o.adv[latin], cp)
    for cp, latin in (hebrew.ALIAS if HEBREW else {}).items():  # ׃: the colon
        comp('uni%04X' % cp, [(latin, 0, 0, 1)], o.adv[latin], cp)
    for script in ([armenian] if ARMENIAN else []) + ([hebrew] if HEBREW else []):  # pairs of letters
        for cp, pair in script.LIGATURES.items():
            a, b = ('uni%04X' % c for c in (reversed(pair) if script.RTL else pair))  # left one first
            comp('uni%04X' % cp, [(a, 0, 0, 1), (b, o.adv[a], 0, 1)], o.adv[a] + o.adv[b], cp)
    for cp, (base, piece, where) in CYR_EXT.items():
        n = 'uni%04X' % cp
        xmin, _, xmax, _ = o.bounds[base]
        unit = p.Sc if is_cap(n) else p.S
        adv, shift = o.adv[base], 0
        if where == 'bottom':
            parts = [(base, 0, 0, 1), at(base, piece, 'bottom')]
        else:
            if where == 'stem':
                x = xmax - p.V / 2
                adv += cyrillic.stem_tail_reach(p) - 0.65 * unit  # spaced as Ц
            elif where == 'left':
                # the bar reaches left of the stem; the letter moves right until 0.35 of its
                # sidebearing is left
                shift = max(0, p.V * 0.45 + 30 - 0.65 * unit)
                x = xmin
            else:
                x = {'foot': xmax, 'centre': (xmin + xmax) / 2, 'arm': xmin + (xmax - xmin) * 0.42, 'bowl': (xmin + xmax) / 2 - p.V * 0.25}[where]
            parts = [(base, shift, 0, 1), (piece, x + shift, 0, 1)]
        comp(n, parts, adv + shift, cp)
        o.anchors[n] = {k: (v[0] + shift, v[1]) for k, v in o.anchors[base].items()}
    # Greek tonos and dialytika. A lowercase takes its tonos above, between dialytika's dots when
    # it has both (ΐ ΰ); a capital takes it before the letter at the cap height, the letter moving
    # right to make room, as in Inter and Plex.
    for cp in GREEK_ACCENTED:
        ch = chr(cp)
        d = unicodedata.normalize('NFD', ch)
        base = 'uni%04X' % ord(d[0]) if ord(d[0]) not in ALIAS else ALIAS[ord(d[0])]
        tonos, dial = '\u0301' in d, '\u0308' in d
        if ch.isupper() and tonos:
            tx = S * 0.15 + 28 + p.mt / 2
            shift = max(0.0, tx + 28 + p.mt / 2 + S * 0.55 - o.topleft.get(base, o.bounds.get(base, (0,))[0]))
            parts = [(base, shift, 0, 1), ('tonoscomb', tx, p.cap - 150, 1)]
            comp('uni%04X' % cp, parts, o.adv[base] + shift, cp)
            o.anchors['uni%04X' % cp] = {k: (v[0] + shift, v[1]) for k, v in o.anchors[base].items()}
            continue
        parts = [(base, 0, 0, 1)]
        if dial and tonos:
            # ΐ ΰ: the tonos stands between two dots set wide enough to hold it, and the letter
            # widens by however far they reach past ϊ's (ι is narrower than its accents)
            m, bx, by, a_ = at(base, 'tonoscomb', 'top')
            dl, dr = _dialytika_tonos(o)
            half = p.dot / 2 if family.NAME != 'condensed' else o.bounds[DIALYTIKA_DOT][2]
            sl, sr = _dots_room(o, base, dl + half, dr + half)
            parts = [(base, sl, 0, 1), (DIALYTIKA_DOT, bx - dl + sl, by, 1), (DIALYTIKA_DOT, bx + dr + sl, by, 1), (m, bx + sl, by + 10, a_)]
            comp('uni%04X' % cp, parts, o.adv[base] + sl + sr, cp)
            o.anchors['uni%04X' % cp] = {k: (v[0] + sl, v[1]) for k, v in o.anchors[base].items()}
            continue
        elif dial:
            parts.append(at(base, 'dieresiscomb.case' if ch.isupper() else 'dieresiscomb', 'top'))
        elif tonos:
            parts.append(at(base, 'tonoscomb', 'top'))
        comp('uni%04X' % cp, parts, o.adv[base], cp)
        o.anchors['uni%04X' % cp] = o.anchors[base]
    tw = 170 + p.V * 0.5 + 2 * S * 0.6
    comp('tonos', [('tonoscomb', tw / 2, p.xh + 68, 1)], tw, 0x384)
    _spacing_group(o, comp, 'dieresistonos', ['dieresiscomb', 'tonoscomb'], 0x385)
    # ano teleia: the colon's upper dot, at the x-height as in Inter and Plex (· sat mid-height)
    comp('anoteleia', [('period', 0, p.xh - GL.period_dot(p), 1)], o.adv['period'], 0x387)

    add_polytonic(o, comp, at, tw)

    for n, (base, piece) in CYR_LOCL.items():
        if n in ITALIC_ONLY and not p.italic:
            continue
        parts = [(base, 0, 0, 1)]
        if piece == 'cyrtail.foot':
            parts.append((piece, o.bounds[base][2], 0, 1))
        elif piece:
            m, x, y, a = at(base, piece, 'top')
            if len(C.get(base, ())) > 1:  # above the mark the base has (Macedonian ѓ: the acute over г's bar)
                y += o.bounds[C[base][-1][0]][3] + p.mt * 0.45 - o.bounds[piece][1]
            parts.append((m, x, y, a))
        comp(n, parts, o.adv[base])
        o.anchors[n] = o.anchors[base]

    family.composites(o, comp)

    # flatten: a composite of composites is resolved to outline components only (some
    # rasterizers and validators reject nesting, and it saves an indirection per glyph)
    def flat(parts):
        out = []
        for g, ox, oy, a in parts:
            if g in C:
                out += [(g2, ox + a * x2, oy + a * y2, a * a2) for g2, x2, y2, a2 in flat(C[g])]
            else:
                out.append((g, ox, oy, a))
        return out

    for n in list(C):
        C[n] = flat(C[n])
    del C['commaturnedabovecomb'], o.adv['commaturnedabovecomb']  # build-time helper only


# ---------------------------------------------------------------------------------------------
# slant: skew outlines, re-place composites so the skew stays affine-consistent
# ---------------------------------------------------------------------------------------------


def _lerp_contours(a, b, t):
    return [[(sa[0],) + tuple((pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t) for pa, pb in zip(sa[1:], sb[1:])) for sa, sb in zip(ca, cb)] for ca, cb in zip(a, b)]


FIG_OPEN = 0.3
BOLD_UNSQUEEZED = {'a'}  # its bowl, narrowed, met the stem in a counter tip 5 degrees sharper than quality.py's base at 750 (28 against 23)
BOLD_ADV_BLEND = 0.0  # share of the way a lowercase letter's Bold advance moves from its natural spacing toward the Regular-Black line; 0 leaves the wstep kink at 700
BOLD_ADV_BLEND_LETTERS = {'m': 0.5, 'w': 0.5, 'g': 0.5}  # round 9: per-letter BOLD_ADV_BLEND (Sans only)
BOLD_OWN = {'minus', 'T', 'V', 'W', 'X', 'Y', 'Z'}  # the minus is 0.456 em at 700 and the plus's bar at Black; the straight line would put Bold at 0.52 em, as long as the en dash. T V W X Y Z: Black's widening starts past Regular (glyphs.capw, CAPW_START), so Bold is off Regular-Black's line


def counter_squeeze(cs, p, share):
    """Bold's counters narrowed by `share` of their width, the ink round them unchanged: x (upright) -> how far it moves.
    The counters are the white between ink runs on the scanline (a third, a half or two thirds up the x-height or the
    capitals) that crosses the most of it; a point inside a counter's span moves in proportion, one outside it moves as
    the stroke beside it, so stems and bowls keep their thickness and the letter closes up round its middle. None if the
    letter has no counter (i, l, t, z) or the share is 0."""
    if not share:
        return None
    yc, s = p.xh / 2, p.slant
    polys = [[(x - (y - yc) * s, y) for x, y in flatten(c)] for c in cs]
    best = []
    for y in [h * k for h in (p.xh, p.cap) for k in (0.33, 0.5, 0.67)]:
        xs = []
        for poly in polys:
            for (xa, ya), (xb, yb) in zip(poly, poly[1:] + poly[:1]):
                if (ya <= y < yb) or (yb <= y < ya):
                    xs.append((xa + (y - ya) * (xb - xa) / (yb - ya), 1 if yb > ya else -1))
        xs.sort()
        runs, wind, start = [], 0, None
        for x, d in xs:
            was = wind
            wind += d
            if was == 0 and wind != 0:
                start = x
            elif was != 0 and wind == 0:
                if runs and x - runs[-1][1] < 1e-6:
                    runs[-1] = (runs[-1][0], x)
                else:
                    runs.append((start, x))
        whites = [(a[1], b[0]) for a, b in zip(runs, runs[1:]) if b[0] - a[1] > 20]
        if sum(b - a for a, b in whites) > sum(b - a for a, b in best):
            best = whites
    if not best:
        return None
    total = share * sum(b - a for a, b in best)

    def f(x):  # whole units, so n and the letters built on its arch (eng, the accented n) round alike
        return round(total / 2 - share * sum(max(0.0, min(x, b) - a) for a, b in best))
    return f


def mid_master(reg, black, nat):
    """The Bold master: Regular's and Black's outlines, anchors and composites interpolated, then each letter moved
    half the way its advance shortens, so the sidebearings stay as even as `nat`'s own. Interpolating Regular and
    Black puts every weight on a straight line between their sidebearings; Bold bends that line so 700 keeps its
    width (+-2% of Regular) while Black's text stays open. Every delta the master carries is a shift of a whole
    glyph and its advance (a point or two per contour, with no change of shape or kerning)."""
    p = nat.p
    t = (p.wght - reg.p.wght) / (black.p.wght - reg.p.wght)
    lerp = lambda a, b: a + (b - a) * t  # noqa: E731
    o = Out(p)
    o.cmap = dict(nat.cmap)
    o.kind = dict(nat.kind)
    # Only letters bend: a figure, mark or sign keeps the interpolated advance, which leaves no delta to store for it
    letters = {n for cp, n in nat.cmap.items() if unicodedata.category(chr(cp)).startswith('L')}
    shift = {}  # glyph -> how far its outline moved
    for name, rc in reg.contours.items():
        kind = nat.kind.get(name)
        if name.split('.')[0] not in letters:
            kind = kind or 'lerp'
        if kind == 'fixed' or name not in black.contours:
            o.contours[name], o.adv[name] = [], nat.adv[name]
            continue
        rb, bb, nb = reg.bounds[name], black.bounds[name], nat.bounds[name]
        x1, x0 = lerp(rb[2], bb[2]), lerp(rb[0], bb[0])  # the upright ink's edges, where the italic's spacing is measured too
        lerp_adv = lerp(reg.adv[name], black.adv[name])
        cs = _lerp_contours(rc, black.contours[name], t)
        sq = None
        if kind is None and name not in BOLD_OWN | BOLD_UNSQUEEZED:
            sq = counter_squeeze(cs, p, BOLD_SQUEEZE_CAP if is_cap(name) else BOLD_SQUEEZE)
        f = sq or (lambda x: 0.0)
        if kind in ('mark', 'tab'):
            adv, dx = nat.adv[name], 0.0
        elif kind == 'lerp':
            adv, dx = lerp_adv, 0.0
        else:
            x0, x1 = x0 + f(x0), x1 + f(x1)
            adv = x1 + (nat.adv[name] - nb[2]) - (x0 - nb[0])
            adv += (BOLD_ADV_BLEND_LETTERS.get(name, BOLD_ADV_BLEND) if not family.ACTIVE else BOLD_ADV_BLEND) * (lerp_adv - adv)
            dx = round((adv - lerp_adv) / 2)  # a whole unit: a half one moves a counter tip (the ae's at 750) by a degree or two
        shift[name] = dx
        o.shift[name] = dx
        if sq:
            o.squeeze[name] = sq
        yc, s = p.xh / 2, p.slant
        o.contours[name] = [transform_contour(c, lambda q, dx=dx: (q[0] + dx + f(q[0] - (q[1] - yc) * s), q[1])) for c in cs]
        if name in BOLD_OWN:  # a shape whose Bold is not on the line between Regular's and Black's
            o.contours[name] = nat.contours[name]
        o.adv[name] = round(adv)
        o.bounds[name] = tuple(lerp(a, b) for a, b in zip(rb, bb))
        o.bounds[name] = (o.bounds[name][0] + dx + f(o.bounds[name][0]), o.bounds[name][1], o.bounds[name][2] + dx + f(o.bounds[name][2]), o.bounds[name][3])
        o.topleft[name] = lerp(reg.topleft[name], black.topleft[name])
        o.topleft[name] += dx + f(o.topleft[name])
        ra, ba = reg.anchors.get(name, {}), black.anchors.get(name, {})
        o.anchors[name] = {k: (lerp(ra[k][0], ba[k][0]) + dx + f(lerp(ra[k][0], ba[k][0])), lerp(ra[k][1], ba[k][1])) for k in ra}
        if name in BOLD_OWN and name in letters:  # a letter drawn for Bold keeps its own advance, ink and anchors, and the accents on it follow
            shift[name] = o.shift[name] = 0.0
            o.adv[name], o.bounds[name], o.topleft[name], o.anchors[name] = nat.adv[name], nat.bounds[name], nat.topleft[name], dict(nat.anchors.get(name, {}))
    add_composites(o)
    for name, parts in reg.comps.items():  # offsets interpolate too: a rounded one per master would be a delta of its own
        base = shift.get(parts[0][0], 0.0)  # the letter the marks sit on moved with its outline
        sq = o.squeeze.get(parts[0][0])
        out = []
        if parts[0][0] in BOLD_OWN and parts[0][0] in letters:
            o.comps[name] = nat.comps[name]
            continue
        for i, ((g, ox, oy, a), (_, bx, by, ba_)) in enumerate(zip(parts, black.comps[name])):
            x = lerp(ox, bx)
            if i and o.kind.get(g) == 'mark':  # a mark follows its base, and the anchor it sits on
                x += base + (sq(x) if sq else 0.0)
            elif i:  # a second letter follows the first one's advance
                x += 2 * base
            out.append((g, x, lerp(oy, by), lerp(a, ba_)))
        o.comps[name] = out
    return o


def apply_slant(o):
    """Outlines are already slanted (draw_master); anchors and composite offsets follow here."""
    s = o.p.slant
    if not s:
        return
    yc = o.p.xh / 2
    sk = lambda q: (q[0] + (q[1] - yc) * s, q[1])  # noqa: E731
    for n, a in o.anchors.items():
        o.anchors[n] = {k: sk(v) for k, v in a.items()}
    for n, parts in o.comps.items():
        # final = Sk(a*q + off): component data is Sk(q), so off' = off + (oy - yc)s + a*yc*s
        o.comps[n] = [(g, ox + (oy - yc) * s + a * yc * s, oy, a) for g, ox, oy, a in parts]
    o.mark_origin = (-yc * s, 0)


# ---------------------------------------------------------------------------------------------
# font assembly
# ---------------------------------------------------------------------------------------------


def _black_corners(outs, wght=900):
    """The heavy corner of each optical-size master: what the variable font draws at wght 900 and
    that optical size, Black's and that master's changes from Regular added together (kern.py
    keeps opening pairs clear there). With wght=100, the light corners (traced.py's kerning)."""
    at = {(o.loc['wght'], o.loc['opsz']): o for o in outs}
    reg, black = at[400, 14], at[wght, 14]
    add = lambda b, m, r: (b[0] + m[0] - r[0], b[1] + m[1] - r[1])  # noqa: E731
    corners = {}
    for (w, z), m in at.items():
        if w != 400 or z == 14:
            continue
        c = Out(black.p)  # only its spacing units are read; P() has no Black at other sizes
        for n, cs in reg.contours.items():
            c.contours[n] = [[(sr[0],) + tuple(add(b, q, r) for b, q, r in zip(sb[1:], sm[1:], sr[1:])) for sb, sm, sr in zip(cb, cm, cr)] for cb, cm, cr in zip(black.contours[n], m.contours[n], cs)]
        for n, parts in reg.comps.items():
            c.comps[n] = [(g, bx + mx - rx, by + my - ry, a) for (g, rx, ry, a), (_, bx, by, _a), (_, mx, my, _m) in zip(parts, black.comps[n], m.comps[n])]
        c.adv = {n: black.adv[n] + m.adv[n] - reg.adv[n] for n in reg.adv}
        corners[m.name] = c
    return corners


def glyph_order(o):
    order = ['.notdef'] + [n for n in GL.ORDER] + [f + '.sups' for f in FIGS + extras.SMALL] + [n for n in o.comps if n not in GL.GLYPHS]
    return order


def build_glyf(outs, order):
    """Convert every master's cubic outlines to quadratic *jointly* so the masters stay compatible."""
    per_master = [dict() for _ in outs]
    mids = {m for m, o in enumerate(outs) if o.name.startswith('Bold')}
    black = next(m for m, o in enumerate(outs) if o.name.startswith('Black'))

    def bold_pt(m, pts, name=None):
        """Bold's point from Regular's (pts[0]) and Black's (pts[black] or pts[1]), each rounded to the unit it is stored
        at: the variable font then draws Bold from the same integers, and the delta the model stores for it is zero."""
        if name in BOLD_OWN and len(pts) == len(outs):  # drawn for Bold itself: the one shape whose delta this master stores
            return pts[m]
        t = (outs[m].p.wght - outs[0].p.wght) / (outs[black].p.wght - outs[0].p.wght)
        pr, pb = pts[0], pts[black] if len(pts) > black else pts[1]
        x, y = (round(a) + (round(b) - round(a)) * t for a, b in zip(pr, pb))
        sq = outs[m].squeeze.get(name)
        return (x + outs[m].shift.get(name, 0.0) + (sq(x - (y - outs[m].p.xh / 2) * outs[m].p.slant) if sq else 0.0), y)
    for name in order:
        if name == '.notdef':
            for m, o in enumerate(outs):
                pen = TTGlyphPen(None)
                w, h = 500, 700
                for (x0, y0, x1, y1), rev in (((50, 0, w - 50, h), False), ((100, 50, w - 100, h - 50), True)):
                    pts = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
                    if rev:
                        pts.reverse()
                    pen.moveTo(pts[0])
                    for q in pts[1:]:
                        pen.lineTo(q)
                    pen.closePath()
                per_master[m][name] = pen.glyph()
            continue
        if name in outs[0].comps:
            for m, o in enumerate(outs):
                pen = TTGlyphPen(set(order))
                for g, ox, oy, a in o.comps[name]:
                    pen.addComponent(g, (a, 0, 0, a, round(ox), round(oy)))
                per_master[m][name] = pen.glyph()
            continue
        pens = [TTGlyphPen(None) for _ in outs]
        ncont = len(outs[0].contours[name])
        for o in outs:
            assert len(o.contours[name]) == ncont, f'{name}: contour count differs between masters'
        for ci in range(ncont):
            segs_m = [o.contours[name][ci] for o in outs]
            n = len(segs_m[0])
            assert all(len(s) == n for s in segs_m), f'{name}: segment count differs'
            for m, (pen, segs) in enumerate(zip(pens, segs_m)):
                pen.moveTo(bold_pt(m, [s[0][1] for s in segs_m], name) if m in mids else segs[0][1])
            for si in range(n):
                kinds = {s[si][0] for s in segs_m}
                assert len(kinds) == 1, f'{name}: segment kind differs'
                kind = kinds.pop()
                last = si == n - 1
                if kind == 'L':
                    if last:
                        continue  # closePath draws it
                    for m, (pen, segs) in enumerate(zip(pens, segs_m)):
                        pen.lineTo(bold_pt(m, [s[si][2] for s in segs_m], name) if m in mids else segs[si][2])
                else:
                    curves = [s[si][1:] for s in segs_m]
                    if last:  # close exactly on the start point in every master
                        curves = [c[:3] + (s[0][1],) for c, s in zip(curves, segs_m)]
                    # Bold takes no part in the conversion: its quadratics are Regular's and Black's interpolated, as
                    # the variable font will draw it, so it stores no outline delta (converted on its own, it differs
                    # from that line by a unit or two, which blunts a counter tip between Bold and Black)
                    quads = curves_to_quadratic([c for m, c in enumerate(curves) if m not in mids], [min(MAX_ERR_GLYPH.get(name, MAX_ERR), MAX_ERR)] * (len(curves) - len(mids)))
                    for m in sorted(mids):
                        qr, qb = quads[0], quads[black - sum(1 for x in mids if x < black)]
                        quads.insert(m, tuple(bold_pt(m, [pr, pb], name) for pr, pb in zip(qr, qb)))
                    for pen, q in zip(pens, quads):
                        pen.qCurveTo(*q[1:])
            for pen in pens:
                pen.closePath()
        for m, pen in enumerate(pens):
            per_master[m][name] = pen.glyph()
    return per_master


def typed_marks_fea(o):
    """ccmp: a letter with a mark (ọ), before another typed one (ọ̀, ṓ), comes apart into the plain letter and its marks, which `mark` and
    `mkmk` place; only plain letters carry anchors. Round 16: the second mark lay on the baseline. Sans took a part of them, for its size,
    until round 25."""
    if not takes('typed'):
        return ''
    low, high = {}, {}
    for ch, base, marks in accented_chars():
        if len(base) > 1 or glyph_name(ch) not in o.adv or any(m not in MARK_OF.values() for m in marks):  # Cyrillic; ď ľ ť, ģ
            continue
        above = any(m not in BOTTOM for m in marks)
        b = {'i': 'dotlessi', 'j': 'dotlessj'}.get(base, base)
        (high if above else low)[glyph_name(ch)] = ' '.join([b, *marks])
    subs = ''.join(f'  sub {g} by {parts};\n' for g, parts in sorted({**low, **high}.items()))
    return (f'lookup APART {{\n{subs}}} APART;\nlookup APART_TYPED {{\n'
            f"  sub [{' '.join(sorted(low))}]' lookup APART @topmarks;\n"
            f"  sub [{' '.join(sorted(high))}]' lookup APART [@topmarks {' '.join(BOTTOM)}];\n}} APART_TYPED;\n"
            'feature ccmp { lookup APART_TYPED; } ccmp;\n')


def mark_fea(o):
    """GPOS mark attachment for decomposed text (base + combining mark)."""
    mo = getattr(o, 'mark_origin', (0, 0))
    top = sorted(GL.TOP_MARKS) + greek.GREEK_TOP_MARKS
    bot = ['cedillacomb', 'commaaccentcomb', 'dotbelowcomb', 'uni0331', 'uni032E', 'ypogegrammenicomb']
    lines = [
        f'markClass [{" ".join(top)}] <anchor {round(mo[0])} {round(mo[1])}> @MC_top;',
        f'markClass [{" ".join(bot)}] <anchor {round(mo[0])} {round(mo[1])}> @MC_bottom;',
        f'markClass [ogonekcomb] <anchor {round(mo[0])} {round(mo[1])}> @MC_ogonek;',
        f'markClass [horncomb] <anchor {round(mo[0])} {round(mo[1])}> @MC_horn;',
        'feature mark {',
    ]
    cyr = [n for n in o.anchors if n[:5] in ('uni03', 'uni04') and len(n) == 7 and 'top' in o.anchors[n]]  # Cyrillic, Greek letters
    bases = [n for n in o.anchors if n in GL.GLYPHS and not GL.GLYPHS[n][0] == [] and n.isalpha() and len(n) == 1] + ['dotlessi', 'dotlessj'] + sorted(set(cyr))
    if takes('anchors', o.p.italic):  # round 17: names of more than one letter, so an accent typed on them lay on the baseline
        o.anchors.update(Oslash=o.anchors['O'], oslash=o.anchors['o'])  # composites of O and o carry none of their own
        bases += ['Oslash', 'oslash', 'AE', 'ae', 'uni018F', 'uni0259', 'Eng', 'eng']
    for b in bases:
        a = o.anchors[b]
        horn = f' <anchor {round(a["horn"][0])} {round(a["horn"][1])}> mark @MC_horn' if 'horn' in a else ''
        lines.append(f'  pos base {b} <anchor {round(a["top"][0])} {round(a["top"][1])}> mark @MC_top <anchor {round(a["bottom"][0])} {round(a["bottom"][1])}> mark @MC_bottom <anchor {round(a["ogonek"][0])} {round(a["ogonek"][1])}> mark @MC_ogonek{horn};')
    lines.append('} mark;')
    # Mark-to-mark, so decomposed text stacks as the precomposed letters do: acute, grave and
    # hook beside a circumflex (Vietnamese), anything else above the previous mark. The side
    # lookup runs second, so its attachment replaces the stacked one.
    p, s, yc = o.p, o.p.slant, o.p.xh / 2
    sk = lambda x, y: f'<anchor {round(x + (y - yc) * s)} {round(y)}>'  # noqa: E731
    stack = [m + c for m in sorted(GL.TOP_MARKS) for c in ('', '.case')] + greek.GREEK_TOP_MARKS
    side = [m + c for m in ('acutecomb', 'gravecomb', 'hookabovecomb') for c in ('', '.case')]
    for m in stack:
        lines.append(f'markClass {m} {sk(0, o.bounds[m][1])} @MK_above;')
    for m in side:
        lines.append(f'markClass {m} {sk(o.bounds[m][0], o.bounds[m][1])} @MK_side;')
    lines.append('feature mkmk {\n  lookup MKMK_ABOVE {')
    for m in stack:
        lines.append(f'    pos mark {m} {sk(0, o.bounds[m][3] + p.mt * 0.45)} mark @MK_above;')
    lines.append('  } MKMK_ABOVE;\n  lookup MKMK_SIDE {')
    for m in ('circumflexcomb', 'circumflexcomb.case'):
        b = o.bounds[m]
        lines.append(f'    pos mark {m} {sk(b[2] - stack_beside(o, m)[0], stack_beside(o, m)[1])} mark @MK_side;')
    for m in ('psilicomb', 'dasiacomb'):  # Greek: an acute or grave beside the breathing, as ἄ
        b = o.bounds[m]
        lines.append(f'    pos mark {m} {sk(b[2] + 20 + p.mt * 0.2, b[1])} mark @MK_side;')
    lines.append('  } MKMK_SIDE;\n} mkmk;')
    return '\n'.join(lines)


OSF = ['zero', 'one', 'two', 'three', 'four', 'five', 'seven', 'nine']  # 6 and 8 are lining-height already

GSUB_FEA = """
languagesystem DFLT dflt;
languagesystem latn dflt;
languagesystem latn ROM;
languagesystem latn MOL;
languagesystem cyrl dflt;
languagesystem cyrl BGR;
languagesystem cyrl SRB;
languagesystem cyrl MKD;
languagesystem grek dflt;
{hebr}
@figs = [zero one two three four five six seven eight nine];
@pnum = [zero.pnum one.pnum two.pnum three.pnum four.pnum five.pnum six.pnum seven.pnum eight.pnum nine.pnum];
@sups = [zero.sups one.sups two.sups three.sups four.sups five.sups six.sups seven.sups eight.sups nine.sups];
@sinf = [zero.sinf one.sinf two.sinf three.sinf four.sinf five.sinf six.sinf seven.sinf eight.sinf nine.sinf];
@numr = [zero.numr one.numr two.numr three.numr four.numr five.numr six.numr seven.numr eight.numr nine.numr];
@dnom = [zero.dnom one.dnom two.dnom three.dnom four.dnom five.dnom six.dnom seven.dnom eight.dnom nine.dnom];
@topmarks = [gravecomb acutecomb circumflexcomb tildecomb macroncomb brevecomb dotaccentcomb dieresiscomb ringcomb hungarumlautcomb caroncomb hookabovecomb];
@case_in = [hyphen endash emdash guilsinglleft guilsinglright guillemotleft guillemotright periodcentered bullet parenleft parenright bracketleft bracketright braceleft braceright at];
@case_out = [hyphen.case endash.case emdash.case guilsinglleft.case guilsinglright.case guillemotleft.case guillemotright.case periodcentered.case bullet.case parenleft.case parenright.case bracketleft.case bracketright.case braceleft.case braceright.case at.case];

lookup DOTLESS { sub i by dotlessi; sub j by dotlessj; sub uni0456 by dotlessi; sub uni0458 by dotlessj; } DOTLESS;
feature ccmp { {ligs}sub [i j uni0456 uni0458]' lookup DOTLESS @topmarks; } ccmp;

feature locl {
  script latn;
  language ROM; sub uni015E by uni0218; sub uni015F by uni0219; sub uni0162 by uni021A; sub uni0163 by uni021B;
  language MOL; sub uni015E by uni0218; sub uni015F by uni0219; sub uni0162 by uni021A; sub uni0163 by uni021B;
} locl;

@osf_l = [zero one two three four five seven nine];
@osf_lp = [zero.pnum one.pnum two.pnum three.pnum four.pnum five.pnum seven.pnum nine.pnum];
@osf = [zero.osf one.osf two.osf three.osf four.osf five.osf seven.osf nine.osf];
@osf_p = [zero.osf.pnum one.osf.pnum two.osf.pnum three.osf.pnum four.osf.pnum five.osf.pnum seven.osf.pnum nine.osf.pnum];

# Before the figures' styles (round 13): these take the plain figures only, so after onum or zero they left 3, 4 or a slashed 0 full size
feature sups { sub @figs by @sups; sub @pnum by @sups; } sups;
feature sinf { sub @figs by @sinf; sub @pnum by @sinf; } sinf;
feature subs { sub @figs by @sinf; sub @pnum by @sinf; } subs;
feature numr { sub @figs by @numr; sub @pnum by @numr; } numr;
feature dnom { sub @figs by @dnom; sub @pnum by @dnom; } dnom;
feature ordn { sub [@figs @pnum] [a o]' by [ordfeminine ordmasculine]; } ordn;
feature onum { sub @osf_l by @osf; sub @osf_lp by @osf_p; } onum;
feature lnum { sub @osf by @osf_l; sub @osf_p by @osf_lp; } lnum;
feature pnum { sub @figs by @pnum; sub zero.slash by zero.zero.pnum; sub @osf by @osf_p; } pnum;
feature tnum { sub @pnum by @figs; sub zero.zero.pnum by zero.slash; sub @osf_p by @osf; } tnum;
feature zero { sub zero by zero.slash; sub zero.pnum by zero.zero.pnum; } zero;
# Only the figures either side of a slash become a fraction, as in Inter: browsers apply
# `diagonal-fractions` to a whole run, so "7/16 of 100" must leave the 100 alone.
@fdig = [@figs @pnum zero.slash zero.zero.pnum @osf @osf_p];
@fnumr = [@numr @numr zero.numr zero.numr zero.numr one.numr two.numr three.numr four.numr five.numr seven.numr nine.numr zero.numr one.numr two.numr three.numr four.numr five.numr seven.numr nine.numr];
@fdnom = [@dnom @dnom zero.dnom zero.dnom zero.dnom one.dnom two.dnom three.dnom four.dnom five.dnom seven.dnom nine.dnom zero.dnom one.dnom two.dnom three.dnom four.dnom five.dnom seven.dnom nine.dnom];
feature frac {
  lookup FRAC_SLASH { sub @fdig slash' @fdig by fraction; } FRAC_SLASH;
  lookup FRAC_NUMR { rsub @fdig' fraction by @fnumr; rsub @fdig' @numr by @fnumr; } FRAC_NUMR;
  lookup FRAC_DNOM { sub [fraction @dnom] @fdig' by @fdnom; } FRAC_DNOM;
} frac;
feature case { sub @case_in by @case_out; } case;

"""


def cyrl_locl(o):
    """Bulgarian, Serbian and Macedonian forms, by the text's language."""
    have = set(o.contours) | set(o.comps)
    bgr = sorted(n for n in have if n.endswith('.loclBGR'))
    srb = sorted(n for n in have if n.endswith('.loclSRB'))
    lines = ['feature locl {', '  script cyrl;', '  language BGR;']
    lines += [f'  sub {n[:7]} by {n};' for n in bgr]
    for lang in ('SRB', 'MKD'):
        lines.append(f'  language {lang};')
        lines += [f'  sub {n[:7]} by {n};' for n in srb]
    lines.append('} locl;')
    return '\n'.join(lines)


CODE_PAGES = {1252: 0, 1250: 1, 1251: 2, 1253: 3, 1254: 4, 1257: 7, 1258: 8}  # code page: its ulCodePageRange1 bit


def _os2_ranges(font):
    """OS/2 Unicode ranges and code pages from the cmap; again after subsetting, which only ever clears bits. A range needs six
    characters (fontTools' own recalculation claims a block for one lone arrow or ornament); a code page needs every printable one."""
    cmap = set(font.getBestCmap())
    os2 = font['OS/2']
    os2.setUnicodeRanges({bit for bit, blocks in enumerate(OS2_UNICODE_RANGES)
                          if sum(lo <= c <= hi for _, (lo, hi) in blocks for c in cmap) >= 6})
    os2.ulCodePageRange1 = 0
    for page, bit in CODE_PAGES.items():
        text = bytes([*range(0x20, 0x7F), *range(0x80, 0x100)]).decode(f'cp{page}', 'ignore')
        if all(ord(c) in cmap for c in text if unicodedata.category(c) not in ('Cc', 'Cf')):  # soft hyphen is a format control
            os2.ulCodePageRange1 |= 1 << bit


def build_master_font(o, glyf, order):
    p = o.p
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(dict(o.cmap))
    fb.setupGlyf(glyf)
    gtab = fb.font['glyf']
    metrics = {}
    for n in order:
        g = gtab[n]
        g.recalcBounds(gtab)
        adv = 500 if n == '.notdef' else o.adv[n]
        metrics[n] = (adv, getattr(g, 'xMin', 0))
    fb.setupHorizontalMetrics(metrics)
    # 1.30 em default line box (Geist and Plex: 1.30). The space sits in ascent/descent rather
    # than lineGap, so it is split evenly above and below the text in every engine.
    fb.setupHorizontalHeader(ascent=1000, descent=-300, lineGap=0)
    fb.setupNameTable({
        'familyName': FAMILY,
        'styleName': 'Italic' if p.italic else 'Regular',
        'uniqueFontIdentifier': f'{VERSION};CSCV;{PS}',
        'fullName': f'{FAMILY} Italic' if p.italic else f'{FAMILY} Regular',
        'psName': f'{PS}-Italic' if p.italic else f'{PS}-Regular',
        'version': f'Version {VERSION}',
        # the Georgian centre lines are traced from Noto Sans Georgian, whose notice the OFL keeps
        'copyright': 'Copyright 2026 The Cascivo Sans Project Authors' + ('; Georgian derived from Noto Sans Georgian, Copyright 2022 The Noto Project Authors (https://github.com/notofonts/georgian)' if GEORGIAN else '')
        + ('; Armenian derived from Noto Sans Armenian, Copyright 2022 The Noto Project Authors (https://github.com/notofonts/armenian)' if ARMENIAN else '')
        + ('; Hebrew derived from Noto Sans Hebrew, Copyright 2024 The Noto Project Authors (https://github.com/notofonts/hebrew)' if HEBREW else ''),
        'licenseDescription': 'This Font Software is licensed under the SIL Open Font License, Version 1.1.',
        'licenseInfoURL': 'https://openfontlicense.org',
        'manufacturer': 'cascivo',
        'designer': 'cascivo (generated from parametric source)',
    }, mac=False)
    fb.setupOS2(version=4,
        sTypoAscender=1000, sTypoDescender=-300, sTypoLineGap=0,
        usWinAscent=1000, usWinDescent=300,  # set to the real extremes once the variable font exists
        sxHeight=round(p.xh), sCapHeight=p.cap,
        usWeightClass=p.wght, achVendID='CSCV', fsType=0, fsSelection=0x40 | 0x80,
        yStrikeoutPosition=round(p.xh * 0.5), yStrikeoutSize=round(p.H),
        ySubscriptXSize=650, ySubscriptYSize=600, ySuperscriptXSize=650, ySuperscriptYSize=600,
        ySubscriptYOffset=140, ySuperscriptYOffset=round(p.cap * 0.4),
    )
    _os2_ranges(fb.font)
    fb.setupPost(keepGlyphNames=True, underlinePosition=-110, underlineThickness=round(p.H))
    ss02 = sorted(n[:-5] for n in o.comps.keys() | o.contours.keys() if n.endswith('.ss02') and n[:-5] in o.adv)
    # a right-to-left run takes no kerning from DFLT's record in HarfBuzz, only from its own script's
    fea = GSUB_FEA.replace('{hebr}', 'languagesystem hebr dflt;\n' if HEBREW else '')
    fea = fea.replace('{ligs}', '' if family.NAME == 'mono' else 'sub fi by f i; sub fl by f l; ')  # as typed, kerning included; Mono's are one cell
    # ss01 follows `zero` and `tnum`, so the slashed zero wins when both are on and the dotted one lands on the spacing tnum chose
    fea += '\nfeature ss01 {\n  featureNames { name "Dotted zero"; };\n  sub zero by zero.dot.tf;\n  sub zero.pnum by zero.dot;\n} ss01;\n'
    fea += '\nfeature ss02 {\n  featureNames { name "Plain I and l (as in Helvetica)"; };\n'
    fea += ''.join(f'  sub {n} by {n}.ss02;\n' for n in ss02) + '} ss02;\n'
    fea = fea.replace('feature locl {', typed_marks_fea(o) + '\nfeature locl {', 1)  # after ccmp's dotless rule, before the rest
    fea += '\n' + cyrl_locl(o) + '\n' + kern_fea(o) + '\n' + mark_fea(o)
    if GEORGIAN:
        fea += '\n' + georgian.kern_fea(o)
    if ARMENIAN:
        fea += '\n' + armenian.kern_fea(o)
    if HEBREW:
        fea += '\n' + hebrew.kern_fea(o) + '\n' + hebrew.mark_fea(o)
    addOpenTypeFeaturesFromString(fb.font, family.fea(fea))
    # smart dropout control: keeps thin strokes from vanishing in unhinted rasterization (the sibling
    # families' variable fonts ship this; Cascivo Sans's are autohinted over it, _autohint_vf)
    prep = newTable('prep')
    prep.program = ttProgram.Program()
    prep.program.fromBytecode(bytes([0xB8, 0x01, 0xFF, 0x85, 0xB0, 0x04, 0x8D]))
    fb.font['prep'] = prep
    gasp = newTable('gasp')
    gasp.version = 1
    gasp.gaspRange = {0xFFFF: 0x000F}
    fb.font['gasp'] = gasp
    return fb.font




def _bold_after_black(sort_key):
    """Order the masters Regular, Black, then Bold. Black then keeps its tent from the default (a delta of
    Black minus Regular, as with no Bold at all) and Bold, which is Regular and Black interpolated plus a
    shift of each glyph, stores only that shift: a point or two per contour, where ordered the other way
    round it would store its whole distance from Regular and Black's tent would start at Bold."""
    bold = (MID_WGHT - 400) / 500

    def make(locations, axisOrder=[]):
        key = sort_key(locations, axisOrder=axisOrder)

        def after(loc):
            k = key(loc)
            if set(loc) == {'wght'} and abs(loc['wght'] - bold) < 1e-6:
                return k[:-1] + ((2.0,),)
            return k

        return after

    return make


def build(italic=False):
    os.makedirs(DIST, exist_ok=True)
    kern.reset()
    outs = []
    for name, loc in ITALIC_MASTERS if italic else MASTERS:
        p = P(**loc)
        o = draw_master(p)
        o.name, o.loc = name, loc
        outs.append(o)
    black = next(o for o in outs if o.name.startswith('Black'))
    for i, o in enumerate(outs):
        if o.name.startswith('Bold'):  # Regular's and Black's outlines, set with Bold's own spacing
            m = mid_master(outs[0], black, o)
            m.name, m.loc = o.name, o.loc
            outs[i] = m
    for o in outs:
        apply_slant(o)
    corners = _black_corners(outs)
    black = next(o for o in outs if (o.loc['wght'], o.loc['opsz']) == (900, 14))
    kern.set_corners(corners, black)
    # the optical-size masters open own-shape pairs as they did before Black's spacing tightened (Display Regular
    # kerns as it always has); the extra opening Black's tighter corner needs goes on the Black master (kern._values)
    loose = draw_master(P(wght=900, opsz=14, italic=italic, loose=True))
    loose.name, loose.loc = black.name, black.loc
    apply_slant(loose)
    kern.set_reference(loose, _black_corners([loose if o is black else o for o in outs]))
    for script in ([armenian] if ARMENIAN else []) + ([hebrew] if HEBREW else []):  # their kerning's pair sets
        script.MASTERS[:] = outs
        script.CORNERS.clear()
        script.CORNERS.update({n: (corners[n], c) for n, c in _black_corners(outs, 100).items()})
    order = glyph_order(outs[0])
    glyfs = build_glyf(outs, order)
    ds = DesignSpaceDocument()
    for tag, name, lo, df, hi in (('wght', 'Weight', 100, 400, 900), ('opsz', 'Optical size', 8, 14, 48)):
        a = AxisDescriptor()
        a.tag, a.name, a.minimum, a.default, a.maximum = tag, name, lo, df, hi
        if tag == 'wght':
            a.map = family.get('WGHT_MAP', WGHT_MAP)  # a family may space its named weights differently (serif); Sans: params'
        ds.addAxis(a)
    for o, glyf in zip(outs, glyfs):
        s = SourceDescriptor()
        s.font = build_master_font(o, glyf, order)
        if not family.ACTIVE:  # hinted below: Font Bakery's transformed_components (each master alike, so they stay compatible)
            _flatten_transformed(s.font)
        s.location = {'Weight': o.loc['wght'], 'Optical size': o.loc['opsz']}
        s.name = o.name
        ds.addSource(s)
    add_gvar, optimize = varLib._add_gvar, TupleVariation.optimize

    def exact_optimize(self, orig, end_pts, tolerance=0.5, **k):
        """IUP may drop what a rasterizer re-infers within the tolerance, but two kinds of delta must stay exact:
        a composite's component offsets (a dropped one moved a mark by up to the tolerance, so the decomposed
        stack stood 3 units off its mkmk anchors; fontTools gives each component a one-point contour) and every
        glyph's four phantom points (a dropped advance delta left Gcircumflex a unit off G in the static Bold,
        and gvar off HVAR). Bold's own deltas (its counters narrowed, counter_squeeze) keep BOLD_IUP_TOLERANCE: at 2 units the
        rasterizer re-inferred n's and eng's right stems 2 units apart, which the shared arch must not be."""
        phantoms = list(self.coordinates)[-4:]
        composite = list(end_pts) == list(range(len(end_pts)))
        bold = abs(self.axes.get('wght', (0, 0, 0))[1] - (MID_WGHT - 400) / 500) < 1e-3
        optimize(self, orig, end_pts, 0 if composite else min(tolerance, BOLD_IUP_TOLERANCE) if bold else tolerance, **k)
        self.coordinates = list(self.coordinates)[:-4] + phantoms

    varLib._add_gvar = lambda *a, **k: add_gvar(*a, **{**k, 'tolerance': IUP_TOLERANCE})
    TupleVariation.optimize = exact_optimize
    sort_key = VariationModel.getMasterLocationsSortKeyFunc
    VariationModel.getMasterLocationsSortKeyFunc = staticmethod(_bold_after_black(sort_key))
    try:
        vf, _, _ = varLib.build(ds, exclude=['STAT'], optimize=True)
    finally:
        varLib._add_gvar, TupleVariation.optimize = add_gvar, optimize
        VariationModel.getMasterLocationsSortKeyFunc = staticmethod(sort_key)
    _sparse_zero_deltas(vf)
    finish(vf, italic)
    if not family.ACTIVE:  # the sibling families keep their unhinted v1 files (and their size budgets)
        _autohint_vf(vf, ds)
    return vf


# Natural stem widths: a stem keeps its own width (rounded) at every instance rather than snapping to the
# default master's standard width, which would draw Thin and Black stems at Regular's pixel count. No x-height
# increase: rounding the x-height up scales the whole glyph, which set Display's capitals at 11 px a row tall.
HINT_OPTS = dict(no_info=True, increase_x_height=0, gray_stem_width_mode=StemWidthMode.NATURAL, gdi_cleartype_stem_width_mode=StemWidthMode.NATURAL,
                 dw_cleartype_stem_width_mode=StemWidthMode.NATURAL)


def _autohint(font):
    buf = io.BytesIO()
    font.save(buf)
    # no_info keeps ttfautohint's own version out of the name table, so builds stay reproducible
    return TTFont(io.BytesIO(ttfautohint.ttfautohint(in_buffer=buf.getvalue(), **HINT_OPTS)))


def _autohint_vf(vf, ds):
    """TrueType hinting for the variable font. ttfautohint reads no gvar, so each master is hinted as a static
    font: the default master's fpgm, prep and glyph programs go into the variable font as they are, and the
    masters' CVTs (blue zones and stem widths, in the same layout at every master) become a cvar. The glyph
    programs only address points by index and measure stems from the outline the rasterizer has at the
    instance, so the default master's programs fit every instance; the cvar moves the zones they align to."""
    from fontTools.misc.vector import Vector
    from fontTools.varLib.models import normalizeLocation

    axes = {a.tag: (a.minimum, a.default, a.maximum) for a in ds.axes}
    tags = {a.name: a.tag for a in ds.axes}
    locs, hinted = [], []
    for s in ds.sources:
        locs.append({k: v for k, v in normalizeLocation({tags[n]: v for n, v in s.location.items()}, axes).items() if v})
        s.font['OS/2'].usWeightClass = round(s.font['OS/2'].usWeightClass)  # Bold's is its design coordinate
        hinted.append(_autohint(s.font))
    base = hinted[locs.index({})]
    glyf, hglyf = vf['glyf'], base['glyf']
    for name in vf.getGlyphOrder():
        g, h = glyf[name], hglyf[name]
        # ttfautohint must not have moved, added or dropped a point: gvar's deltas are by point index
        if g.isComposite():
            assert [(c.glyphName, c.x, c.y) for c in g.components] == [(c.glyphName, c.x, c.y) for c in h.components], name
        else:
            assert (g.getCoordinates(glyf)[0] if g.numberOfContours else []) == (h.getCoordinates(hglyf)[0] if h.numberOfContours else []), name
        if getattr(h, 'program', None) is not None and h.program.getBytecode():
            g.program = h.program
    for tag in ('fpgm', 'prep', 'cvt ', 'gasp'):
        vf[tag] = base[tag]
    for k in ('maxZones', 'maxTwilightPoints', 'maxStorage', 'maxFunctionDefs', 'maxInstructionDefs', 'maxStackElements', 'maxSizeOfInstructions'):
        setattr(vf['maxp'], k, getattr(base['maxp'], k))
    vf['head'].flags |= base['head'].flags & 0b11111  # ttfautohint's: instructions depend on the size
    cvts = [Vector(h['cvt '].values) for h in hinted]
    assert len({len(c) for c in cvts}) == 1, 'masters hinted to different CVT layouts'
    assert all(h['fpgm'].program == base['fpgm'].program and h['prep'].program == base['prep'].program for h in hinted)
    deltas, supports = VariationModel(locs, axisOrder=[a.tag for a in ds.axes]).getDeltasAndSupports(cvts, round=round)
    cvar = vf['cvar'] = newTable('cvar')
    cvar.version = 1
    cvar.variations = [TupleVariation(sup, [d or None for d in delta]) for delta, sup in zip(deltas[1:], supports[1:]) if any(delta)]
    _keep_marks_clear(vf, [s.font for s in ds.sources])


def _keep_marks_clear(font, masters):
    """ttfautohint hints a composite's components apart: the base's top snaps to its blue zone and the mark's
    offset is only rounded, so at text sizes the i's dot could land on the stem (an i read as an l at 14 px, in
    11 of 32 weight and size cases). Each mark that clears the glyph below it in every master gets a few
    instructions after ttfautohint's: when the grid-fitted gap is under a pixel, the mark moves up to one.

    The sibling families' marks below move down the same way (round 18): Mono's desktop Bold set ạ ẹ ọ's dot against the bowl at
    13-14 px. Sans's stand clear at every text size, and have no bytes for it."""
    glyf, maxp = font['glyf'], font['maxp']
    fn = maxp.maxFunctionDefs  # ttfautohint numbers its functions from 0
    amount, counter = maxp.maxStorage, maxp.maxStorage + 1  # two storage slots past ttfautohint's
    # args: the mark's first point, their count, the mark's bottom point, the top point below (a mark's points are
    # consecutive, so only the first is stored: listing every point cost more than the loop that walks them). d = bottom - top
    # (grid-fitted, MD[0] in FreeType's reading); under 64 (a pixel) the points move up by 64 - d, one SHPIX each, the
    # helper (fn + 1) taking the next point from the counter; otherwise the arguments are dropped
    clear = ['PUSH[ ] 1', 'SZPS[ ]', 'SVTCA[0]', 'MD[0]', 'DUP[ ]', 'PUSH[ ] 64', 'LT[ ]', 'IF[ ]',
             'PUSH[ ] 64', 'SWAP[ ]', 'SUB[ ]', f'PUSH[ ] {amount}', 'SWAP[ ]', 'WS[ ]',
             'SWAP[ ]', f'PUSH[ ] {counter}', 'SWAP[ ]', 'WS[ ]', f'PUSH[ ] {fn + 1}', 'LOOPCALL[ ]', 'ELSE[ ]', 'CLEAR[ ]', 'EIF[ ]']
    clear_below = [x for op in clear for x in ((op, 'NEG[ ]') if op == 'SUB[ ]' else (op,))]  # d = bottom of the letter - top of the mark
    step = [f'PUSH[ ] {counter}', 'RS[ ]', 'DUP[ ]', 'PUSH[ ] 1', 'ADD[ ]', f'PUSH[ ] {counter}', 'SWAP[ ]', 'WS[ ]', f'PUSH[ ] {amount}', 'RS[ ]', 'SHPIX[ ]']
    deepest, used = 0, False
    for name in font.getGlyphOrder():
        g = glyf[name]
        if not g.isComposite() or len(g.components) < 2:
            continue
        ranges, start = [], 0
        for c in g.components:
            n = len(glyf[c.glyphName].getCoordinates(glyf)[0])
            ranges.append(range(start, start + n))
            start += n
        program = []
        for k in range(1, len(ranges)):
            below, mark = [i for r in ranges[:k] for i in r], list(ranges[k])
            if not below or not mark:
                continue
            gaps, ends, under, under_ends = [], None, [], None
            for m in masters:
                ys = [y for _, y in m['glyf'][name].getCoordinates(m['glyf'])[0]]
                bottom, top = min(mark, key=lambda i: ys[i]), max(below, key=lambda i: ys[i])
                ends = ends or (bottom, top)
                gaps.append(ys[bottom] - ys[top] if (bottom, top) == ends else 0)
                foot, head = min(below, key=lambda i: ys[i]), max(mark, key=lambda i: ys[i])
                under_ends = under_ends or (foot, head)
                under.append(ys[foot] - ys[head] if (foot, head) == under_ends else 0)
            if family.ACTIVE and min(under) > 0:
                deepest = max(deepest, 8)
                program += [f'PUSH[ ] {mark[0]} {len(mark)} {under_ends[0]} {under_ends[1]} {fn + 2}', 'CALL[ ]']
                continue
            if min(gaps) <= 0:  # touching or attached marks (cedilla, ogonek) and stacks that change order stay as drawn
                continue
            deepest = max(deepest, 8)
            program += [f'PUSH[ ] {mark[0]} {len(mark)} {ends[0]} {ends[1]} {fn}', 'CALL[ ]']
        if program:
            used = True
            p = ttProgram.Program()
            p.fromAssembly(program)
            own = g.program.getBytecode() if getattr(g, 'program', None) is not None else b''
            g.program = ttProgram.Program()
            g.program.fromBytecode(own + p.getBytecode())
    if not used:
        return
    p = ttProgram.Program()
    helpers = [clear, step] + ([clear_below] if family.ACTIVE else [])
    p.fromAssembly([x for i, body in enumerate(helpers) for x in (f'PUSH[ ] {fn + i}', 'FDEF[ ]', *body, 'ENDF[ ]')])
    font['fpgm'].program.fromBytecode(font['fpgm'].program.getBytecode() + p.getBytecode())
    maxp.maxFunctionDefs, maxp.maxStorage = fn + len(helpers), counter + 1
    maxp.maxStackElements = max(maxp.maxStackElements, deepest)
    maxp.maxSizeOfInstructions = max([maxp.maxSizeOfInstructions, len(font['fpgm'].program.getBytecode())] + [len(glyf[n].program.getBytecode()) for n in font.getGlyphOrder() if getattr(glyf[n], 'program', None) is not None])


WEIGHTS = [(100, 'Thin'), (200, 'ExtraLight'), (300, 'Light'), (400, 'Regular'), (500, 'Medium'), (600, 'SemiBold'), (700, 'Bold'), (800, 'ExtraBold'), (900, 'Black')]


def _sparse_zero_deltas(vf):
    """Store zero deltas as absent where absent already means zero: every point of a composite,
    and the four phantom (advance) points of any glyph. IUP infers only a simple glyph's outline
    points, so those zeros stay. Lossless: the gvar writer then picks sparse point lists where
    they are smaller (9,400 zeros were stored explicitly), and a variation left empty is dropped."""
    glyf, gvar = vf['glyf'], vf['gvar']
    for name, variations in gvar.variations.items():
        composite = glyf[name].isComposite()
        kept = []
        for v in variations:
            n = len(v.coordinates)
            # a variation whose outline points are all zero (Bold's, which only moves advances) keeps none of them:
            # a contour with no touched point moves nothing
            flat = not composite and all(d is None or d == (0, 0) for d in v.coordinates[:n - 4])
            v.coordinates = [None if d is not None and d == (0, 0) and (composite or flat or i >= n - 4) else d for i, d in enumerate(v.coordinates)]
            if any(d is not None for d in v.coordinates):
                kept.append(v)
        gvar.variations[name] = kept


def finish(vf, italic=False):
    from fontTools.ttLib.tables._f_v_a_r import NamedInstance
    from fontTools.ttLib.tables._g_l_y_f import OVERLAP_COMPOUND, flagOverlapSimple

    # Stroke-built glyphs overlap by design. These flags tell rasterizers so (CoreText needs them
    # to anti-alias overlaps without seams); fontmake sets them on variable fonts for the same reason.
    glyf = vf['glyf']
    for gn in vf.getGlyphOrder():
        g = glyf[gn]
        if g.isComposite():
            g.components[0].flags |= OVERLAP_COMPOUND
        elif g.numberOfContours > 0:
            g.flags[0] |= flagOverlapSimple

    name = vf['name']
    fvar = vf['fvar']
    fvar.instances = []
    for w, wn in WEIGHTS:
        if italic:
            sub = 'Italic' if wn == 'Regular' else f'{wn} Italic'
        else:
            sub = wn
        inst = NamedInstance()
        inst.subfamilyNameID = name.addMultilingualName({'en': sub}, minNameID=256, mac=False)
        inst.postscriptNameID = name.addMultilingualName({'en': f'{PS}-{sub.replace(" ", "")}'}, minNameID=256, mac=False)
        inst.coordinates = {'wght': w, 'opsz': 14}
        fvar.instances.append(inst)
    buildStatTable(vf, [
        dict(tag='wght', name='Weight', values=[dict(value=w, name=n, flags=0x2 if w == 400 else 0, **({'linkedValue': 700} if w == 400 else {})) for w, n in WEIGHTS]),
        # opsz is applied automatically by CSS (font-optical-sizing: auto), so it never needs
        # to be part of a style name: every value is elidable
        dict(tag='opsz', name='Optical size', values=[dict(value=8, name='Caption', flags=0x2), dict(value=14, name='Text', flags=0x2), dict(value=48, name='Display', flags=0x2)]),
        # ital is a STAT-only axis: it links the two files so apps group them as one family
        dict(tag='ital', name='Italic', values=[dict(value=1, name='Italic')] if italic else [dict(value=0, name='Roman', flags=0x2, linkedValue=1)]),
    ], elidedFallbackName='Regular', macNames=False)
    name.removeNames(platformID=1)
    # post v3: glyph names are build-time only; dropping them saves ~2 KB in the shipped file
    vf['post'].formatType = 3.0
    vf['head'].fontRevision = float(VERSION.rsplit('.', 1)[0])
    vf['head'].flags |= 1 << 3  # integer ppem scaling
    vf['OS/2'].fsSelection |= 1 << 7  # USE_TYPO_METRICS
    # (usWinAscent/Descent are set in save_all, once for the family: Windows clips to them, so they
    # cover the tallest and deepest instance of either font. Line spacing comes from the typo metrics.)
    if italic:
        vf['OS/2'].fsSelection = (vf['OS/2'].fsSelection | 1) & ~(1 << 6)  # ITALIC, not REGULAR
        vf['head'].macStyle |= 1 << 1
        vf['post'].italicAngle = -float(ITALIC_ANGLE)
        vf['hhea'].caretSlopeRise, vf['hhea'].caretSlopeRun = 1000, round(1000 * math.tan(math.radians(ITALIC_ANGLE)))


LATIN = 'U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2011,U+2013-2014,U+2018-201A,U+201C-201E,U+2020-2022,U+2026,U+2032-2033,U+2039-203A,U+2044,U+20AC,U+2122,U+2190-2193,U+2212,U+2260,U+2264-2265,U+2713'
LATIN_ITALIC = LATIN  # Sans's italic slice has no bytes for ✕ ▲ ▼ (76 over), which no one sets in italic
LATIN += ''.join(f',U+{n[3:]}' for n in ('uni2715', 'uni25B2', 'uni25BC') if symbols.has_ui(n))
if family.ACTIVE:  # round 19, the other signs an interface prints: ↔ ↕ ↗ ↵ ⌘ ▾ ⚠. Sans's slices have no bytes for them
    LATIN += ',U+2194-2195,U+2197,U+21B5,U+2318,U+25BE,U+26A0'


# Round 25: a web page splits its text over three files. LETTERS come from the full file, the Latin slice has what most pages use, and the
# Symbols file has every sign that is in neither: before it, a page's ∞ or ‰ came from a system font though Cascivo draws it. Its range is
# exact, so a page that uses none of them never loads it.
LETTERS = frozenset([*range(0x100, 0x2000), *range(0x20A0, 0x20C0), 0xFB01, 0xFB02])


def _ranges(cps):
    runs = []
    for cp in sorted(cps):
        if runs and cp == runs[-1][1] + 1:
            runs[-1][1] = cp
        else:
            runs.append([cp, cp])
    return ', '.join(f'U+{a:X}' + (f'-{b:X}' if b > a else '') for a, b in runs)


def _save_symbols(path, stem, latin):
    """The Symbols WOFF2; returns its name and its unicode-range."""
    have = set(TTFont(path).getBestCmap())
    # by the Latin file's published range, not its contents: Mono's ligatures take ✗ along there, where no rule would load it for a ✗
    signs = have - LETTERS - set(subset.parse_unicodes(latin)) - {0x200B}  # nothing to draw
    name = f'{stem}-Symbols[opsz,wght].woff2'
    _save_woff2(_subset_latin(TTFont(path), ','.join(f'U+{c:04X}' for c in sorted(signs))), name)
    return name, _ranges(signs)


def _save_ranges(ranges):
    with open(os.path.join(DIST, 'web-ranges.json'), 'w', encoding='utf-8') as fh:  # read by the site and the READMEs' check
        json.dump(dict(ranges), fh, indent=2)
        fh.write('\n')


def _roundtrip(font):
    """Instancer output keeps lazy tables the subsetter trips over; a save/load normalizes it."""
    buf = io.BytesIO()
    font.save(buf)
    buf.seek(0)
    return TTFont(buf)


# the Georgian and Armenian slices, for a page to load only where its text has them (Google
# Fonts' ranges)
GEORGIAN_RANGE = 'U+10A0-10FF,U+1C90-1CBF,U+2D00-2D2F'
ARMENIAN_RANGE = 'U+0530-058F,U+FB13-FB17'
HEBREW_RANGE = 'U+0590-05FF,U+20AA,U+FB1D-FB4F'


def _drop_typed_marks(font):
    """Take typed_marks_fea's rules out of ccmp: the slices carry no combining marks, yet the subsetter kept 450-600 bytes of them."""
    gsub = font['GSUB'].table
    kinds = [{st.ExtSubTable.LookupType if st.LookupType == 7 else st.LookupType for st in lk.SubTable} for lk in gsub.LookupList.Lookup]

    def takes_apart(i):
        subtables = [getattr(st, 'ExtSubTable', st) for st in gsub.LookupList.Lookup[i].SubTable]
        return any(2 in kinds[r.LookupListIndex] for st in subtables for r in _chained(st))

    for rec in gsub.FeatureList.FeatureRecord:
        if rec.FeatureTag == 'ccmp':
            f = rec.Feature
            f.LookupListIndex = [i for i in f.LookupListIndex if not takes_apart(i)]
            f.LookupCount = len(f.LookupListIndex)


def _chained(st):
    """The substitution records of a chaining context subtable, whatever its format."""
    if getattr(st, 'Format', 0) == 3 and hasattr(st, 'SubstLookupRecord'):
        return st.SubstLookupRecord
    sets = getattr(st, 'ChainSubRuleSet', None) or getattr(st, 'ChainSubClassSet', None) or []
    return [r for s in sets if s for rule in (getattr(s, 'ChainSubRule', None) or getattr(s, 'ChainSubClassRule', None)) for r in rule.SubstLookupRecord]


def _subset_latin(font, unicodes=LATIN):
    font = _roundtrip(font)
    _drop_typed_marks(font)
    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    s = subset.Subsetter(opts)
    s.populate(unicodes=subset.parse_unicodes(unicodes))
    s.subset(font)
    _os2_ranges(font)
    return font


def _without_ui(font):
    """Take the signs of symbols.SANS_UI and round 25's characters out: a file that has no bytes for them."""
    opts = subset.Options()
    opts.layout_features, opts.name_IDs, opts.name_languages, opts.notdef_outline, opts.glyph_names = ['*'], ['*'], ['*'], True, True
    s = subset.Subsetter(opts)
    s.populate(unicodes=set(font.getBestCmap()) - {int(n[3:], 16) for n in symbols.SANS_UI} - extras.SIGNS - extras.SANS_SIGNS - extras.LETTERS)
    font = _roundtrip(font)
    s.subset(font)
    _os2_ranges(font)
    return font


# Brotli's block splitting is chaotic: the same bytes compress up to 0.3% apart for a different window or block size,
# so the compressor is tried a few ways and the smallest stream kept. Every setting is a valid stream any decoder reads
# (the window stays within RFC 7932's 24 bits).
# Round 16 tries every block size, two windows and both of brotli's modes that suit a font (its FONT, the default, and GENERIC): the full files
# pack 100-400 bytes smaller at the same content.
BROTLI_TRIES = ({}, {'lgwin': 24}, {'lgwin': 24, 'lgblock': 16},
                *({'lgblock': b, 'lgwin': w, 'mode': m} for m in (2, 0) for w in (18, 22) for b in (0, 16, 17, 18, 19, 20)))


def _save_woff2(font, fn):
    from fontTools.ttLib import woff2
    font.flavor = 'woff2'
    if not family.ACTIVE:  # round 31: a left sidebearing that is the glyph's xMin is not stored, the decoder puts it back (WOFF2 5.4): 200-700 bytes a file
        font.flavorData = woff2.WOFF2FlavorData(transformedTables={'glyf', 'loca', 'hmtx'})
    family.woff2(font)  # a no-op for Sans
    compress = woff2.brotli.compress
    if not family.ACTIVE or family.get('BROTLI_TRIES', False):  # the sibling families keep the stream they have unless they opt in
        def smallest(data, **kw):
            with ThreadPoolExecutor() as pool:  # brotli lets go of the interpreter lock; map keeps the order, so ties fall the same way
                return min(pool.map(lambda t: compress(data, **{**kw, **t}), BROTLI_TRIES), key=len)
        woff2.brotli.compress = smallest
    try:
        font.save(os.path.join(DIST, fn))
    finally:
        woff2.brotli.compress = compress


def _win_extent(vf):
    """(usWinAscent, usWinDescent) covering every corner of the design space."""
    buf = io.BytesIO()
    vf.save(buf)
    hi, lo = 1000, 300
    # interpolation is piecewise linear between masters, so the extremes sit at master locations
    for w in (100, 400, 900):
        for o in (8, 14, 48):
            buf.seek(0)
            glyf = instancer.instantiateVariableFont(TTFont(buf), {'wght': w, 'opsz': o})['glyf']
            for name in glyf.keys():
                g = glyf[name]
                if g.numberOfContours:
                    g.recalcBounds(glyf)
                    hi, lo = max(hi, math.ceil(g.yMax)), max(lo, math.ceil(-g.yMin))
    return hi, lo


def _flatten_transformed(font):
    """Hinted fonts must not carry scaled, rotated or flipped components (TM, turned commas, superiors):
    a hint program runs on the component untransformed. Draw those glyphs out as plain outlines (a flipped
    component's contours reversed back to clockwise); plain-offset components stay. A glyph made of one
    transformed component is drawn out once, and every other use of that component at that transform (a
    figure's sups, sinf, numr and dnom; the fractions; the double quote's two commas) becomes a plain-offset
    component of it, so each scaled figure's outline and deltas are stored once, not four or five times."""
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    glyf, gs = font['glyf'], font.getGlyphSet()

    def transformed(c):
        return getattr(c, 'transform', None) is not None and [list(r) for r in c.transform] != [[1, 0], [0, 1]]

    def key(c):
        return c.glyphName, tuple(tuple(r) for r in c.transform)

    order = font.getGlyphOrder()
    owners = {}  # (component, transform) -> (glyph drawn out, its offset); first in glyph order, so every master picks alike
    for name in order:
        g = glyf[name]
        if g.isComposite() and len(g.components) == 1 and transformed(g.components[0]):
            owners.setdefault(key(g.components[0]), (name, g.components[0].x, g.components[0].y))
    flat = {o for o, _, _ in owners.values()}
    for name in order:
        g = glyf[name]
        if not (g.isComposite() and any(transformed(c) for c in g.components)):
            continue
        if name not in flat and all(key(c) in owners for c in g.components if transformed(c)):
            for c in g.components:
                if transformed(c):
                    owner, ox, oy = owners[key(c)]
                    c.glyphName, c.x, c.y = owner, c.x - ox, c.y - oy
                    del c.transform
            continue
        rec = DecomposingRecordingPen(gs, reverseFlipped=True)
        gs[name].draw(rec)
        pen = TTGlyphPen(None)
        rec.replay(pen)
        glyf[name] = pen.glyph()
    return font


def _drop_idle_kerning(font):
    """Leave out the kerning lookups that are 0 throughout at this one weight and size: rules for the smallest size or for Black do
    nothing in the static Regular."""
    gpos = font['GPOS']
    lookups = gpos.table.LookupList.Lookup

    def idle(i):
        records = []
        for st in lookups[i].SubTable:
            st = getattr(st, 'ExtSubTable', st)
            if st.LookupType != 2:
                return False
            if st.Format == 1:
                records += [r for ps in st.PairSet for r in ps.PairValueRecord]
            else:
                records += [r for c in st.Class1Record for r in c.Class2Record]
        return not any(v for r in records for value in (r.Value1, r.Value2) if value for v in vars(value).values())

    for rec in gpos.table.FeatureList.FeatureRecord:
        if rec.FeatureTag == 'kern':
            rec.Feature.LookupListIndex = [i for i in rec.Feature.LookupListIndex if not idle(i)]
            rec.Feature.LookupCount = len(rec.Feature.LookupListIndex)
    gpos.prune_lookups()
    return font


def _round_parts(font, on):
    """Whether a composite's parts snap to whole pixels (ROUND_XY_TO_GRID). Hinted outlines need it. In a font without hints only the parts
    would snap, where a rasterizer runs TrueType hinting: an i's dot or an accent jumped a whole pixel onto its letter at 10-16 px."""
    for name in font.getGlyphOrder():
        g = font['glyf'][name]
        for c in g.components if g.isComposite() else ():
            c.flags = c.flags | ROUND_XY_TO_GRID if on else c.flags & ~ROUND_XY_TO_GRID


def _own_stat_names(font):
    """STAT names its Regular and its Italic by name ID 2, which a static style is about to overwrite: the Bold Italic's italic value
    read "Bold Italic". Give them IDs of their own."""
    name, stat = font['name'], font['STAT'].table
    own = lambda nid: nid if nid > 255 else name.addMultilingualName({'en': name.getDebugName(nid)}, minNameID=256, mac=False)  # noqa: E731
    stat.ElidedFallbackNameID = own(stat.ElidedFallbackNameID)
    for rec in [*stat.DesignAxisRecord.Axis, *stat.AxisValueArray.AxisValue]:
        attr = 'AxisNameID' if hasattr(rec, 'AxisNameID') else 'ValueNameID'
        setattr(rec, attr, own(getattr(rec, attr)))


def _save_static(vf, style, wght):
    under = (vf['post'].underlinePosition, vf['post'].underlineThickness)  # one underline for the family
    font = instancer.instantiateVariableFont(vf, {'wght': wght, 'opsz': 14})
    # off a master (a sibling's Medium, Light) the instancer leaves fractional points, which glyf cannot store
    glyf = font['glyf']
    for gn in font.getGlyphOrder():
        g = glyf[gn]
        if g.isComposite():
            for c in g.components:
                c.x, c.y = otRound(c.x), otRound(c.y)
        elif g.numberOfContours > 0:
            g.coordinates.toInt()
    # S is three strokes that overlap by a few units, and ttfautohint pulls them apart into a slit at text sizes. Its accented
    # forms and Cyrillic Ѕ are built from it. Bold only: the other desktop styles hint whole and keep their outlines.
    if 'Bold' in style:
        removeOverlaps(font, [font.getBestCmap()[ord('S')]])
    font['post'].underlinePosition, font['post'].underlineThickness = under
    _round_parts(font, True)  # a sibling's variable font has the flag off
    _own_stat_names(font)
    bold, italic = 'Bold' in style, 'Italic' in style
    ps = f'{PS}-{style.replace(" ", "")}'
    name = font['name']
    for nid in (16, 17, 25):
        name.removeNames(nameID=nid)
    # RIBBI styles share the legacy family; any other weight (Thin, Medium...) is its own legacy family
    # with a Regular/Italic subfamily, grouped back by the typographic family (16/17)
    ribbi = style in ('Regular', 'Bold', 'Italic', 'Bold Italic')
    legacy = (FAMILY, style) if ribbi else (f'{FAMILY} {style.replace(" Italic", "")}', 'Italic' if italic else 'Regular')
    for nid, value in ((1, legacy[0]), (2, legacy[1]), (3, f'{VERSION};CSCV;{ps}'), (4, f'{FAMILY} {style}' if style != 'Regular' else f'{FAMILY} Regular'), (6, ps)):
        name.setName(value, nid, 3, 1, 0x409)
    if not ribbi:
        name.setName(FAMILY, 16, 3, 1, 0x409)
        name.setName(style, 17, 3, 1, 0x409)
    font['OS/2'].usWeightClass = wght
    font['OS/2'].fsSelection = (font['OS/2'].fsSelection & ~0b1100001) | (0x20 if bold else 0) | (0x01 if italic else 0) | (0x40 if not (bold or italic) else 0)
    font['head'].macStyle = (1 if bold else 0) | (2 if italic else 0)
    _flatten_transformed(font)
    # drop the component-only glyphs flattening left unreferenced (the (R) ring)
    opts = subset.Options()
    opts.layout_features, opts.name_IDs, opts.name_languages, opts.notdef_outline = ['*'], ['*'], ['*'], True
    opts.glyph_names, opts.hinting, opts.legacy_kern = True, False, True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=font.getBestCmap().keys())
    sub.subset(font)
    font.flavor = None
    path = os.path.join(DIST, f'{ps}.ttf')
    font.save(path)
    # Static desktop files are hinted (ttfautohint): Windows at 100% scaling snaps unhinted stems
    # unevenly. The variable fonts are hinted too (_autohint_vf); the subset above dropped their
    # programs, so this instance is hinted afresh, with ttfautohint's default stem snapping.
    # no_info keeps ttfautohint's own version out of the name table, so builds stay reproducible.
    ttfautohint.ttfautohint(in_file=path, out_file=path, no_info=True)
    font = TTFont(path)
    _keep_marks_clear(font, [font])
    font.save(path)


def save_all(upright, italic):
    # one clipping extent for the whole family (Windows checks it across styles)
    win = tuple(max(a, b) for a, b in zip(_win_extent(upright), _win_extent(italic)))
    for vf in (upright, italic):
        vf['OS/2'].usWinAscent, vf['OS/2'].usWinDescent = win
    for fn in os.listdir(DIST):  # outputs are fully regenerated; stale names must not linger
        os.remove(os.path.join(DIST, fn))
    ranges = []
    for vf, stem in ((upright, PS), (italic, f'{PS}-Italic')):
        path = os.path.join(DIST, f'{stem}[opsz,wght].ttf')
        vf.flavor = None
        vf.save(path)
        load = lambda path=path: TTFont(path)  # noqa: E731
        _save_woff2(load(), f'{stem}[opsz,wght].woff2')
        # Latin slices: the files a website actually serves (unicode-range splits the rest off)
        latin = LATIN if vf is upright else LATIN_ITALIC
        _save_woff2(_subset_latin(load(), latin), f'{stem}-Latin[opsz,wght].woff2')
        _save_woff2(_subset_latin(instancer.instantiateVariableFont(load(), {'opsz': 14}), latin), f'{stem}-Latin[wght].woff2')
        ranges.append(_save_symbols(path, stem, latin))
        if GEORGIAN:
            _save_woff2(_subset_latin(load(), GEORGIAN_RANGE), f'{stem}-Georgian[opsz,wght].woff2')
        if ARMENIAN:
            _save_woff2(_subset_latin(load(), ARMENIAN_RANGE), f'{stem}-Armenian[opsz,wght].woff2')
        if HEBREW:
            _save_woff2(_subset_latin(load(), HEBREW_RANGE), f'{stem}-Hebrew[opsz,wght].woff2')
    _save_ranges(ranges)
    # static Regular, full character set: the static-vs-static comparison. Without ✕ ▲ ▼, 86 bytes over its limit
    _save_woff2(_drop_idle_kerning(instancer.instantiateVariableFont(_without_ui(TTFont(os.path.join(DIST, f'{PS}[opsz,wght].ttf'))), {'wght': 400, 'opsz': 14})), f'{PS}-Regular.woff2')
    # static desktop styles: the four that style-linking apps (word processors) expect
    for style, src, wght in (('Regular', PS, 400), ('Bold', PS, 700), ('Italic', f'{PS}-Italic', 400), ('Bold Italic', f'{PS}-Italic', 700)):
        _save_static(TTFont(os.path.join(DIST, f'{src}[opsz,wght].ttf')), style, wght)
    for fn in sorted(os.listdir(DIST)):
        print(f'{os.path.getsize(os.path.join(DIST, fn)):>8}  {fn}')


def _coverage(font):
    """Counts the docs quote, from the cmap (fonts/COMPARISON-openmono.md C4: hand-counted numbers drift)."""
    from fontTools import unicodedata

    blocks = {}
    for cp in sorted(font.getBestCmap()):
        b = unicodedata.block(chr(cp))
        blocks[b] = blocks.get(b, 0) + 1
    return {'characters': len(font.getBestCmap()), 'glyphs': len(font.getGlyphOrder()), 'blocks': blocks}


def save_family(upright, italic=None):
    """A sibling family's outputs: the variable TTF, its WOFF2, the Latin WOFF2, the family's STATICS and Mono's coverage.json."""
    for fn in os.listdir(DIST):
        if fn.endswith(('.ttf', '.woff2')):
            os.remove(os.path.join(DIST, fn))
    ranges = []
    faces = [(vf, stem) for vf, stem in ((upright, PS), (italic, f'{PS}-Italic')) if vf is not None]
    for vf, _ in faces:
        family.vf(vf)
    win = tuple(max(v) for v in zip(*(_win_extent(vf) for vf, _ in faces)))  # as save_all: one clipping extent for both styles
    for vf, stem in faces:
        vf['OS/2'].usWinAscent, vf['OS/2'].usWinDescent = win
        path = os.path.join(DIST, f'{stem}[opsz,wght].ttf')
        vf.flavor = None
        if 'fpgm' not in vf:  # Serif, Condensed and Mono have no hints (Sans's variable fonts do)
            _round_parts(vf, False)
        vf.save(path)
        if family.get('WEB'):
            web = _subset_latin(TTFont(path), ','.join(f'U+{c:04X}' for c in sorted(family.get('WEB'))))
            family.web(web)
            _save_woff2(web, f'{stem}[opsz,wght].woff2')
            continue
        _save_woff2(TTFont(path), f'{stem}[opsz,wght].woff2')
        _save_woff2(_subset_latin(TTFont(path)), f'{stem}-Latin[opsz,wght].woff2')
        ranges.append(_save_symbols(path, stem, LATIN))
    if ranges:
        _save_ranges(ranges)
    for style, wght in family.get('STATICS', ()):
        src = f'{PS}-Italic' if 'Italic' in style else PS
        _save_static(TTFont(os.path.join(DIST, f'{src}[opsz,wght].ttf')), style, wght)
    if family.NAME == 'mono':  # its NOTES.md quotes the counts
        with open(os.path.join(family.ROOT, 'coverage.json'), 'w') as f:
            json.dump(_coverage(TTFont(os.path.join(DIST, f'{PS}[opsz,wght].ttf'))), f, indent=2, ensure_ascii=False)
            f.write('\n')
    for fn in sorted(os.listdir(DIST)):
        print(f'{os.path.getsize(os.path.join(DIST, fn)):>8}  {fn}')


if __name__ == '__main__':
    if family.SAVED:
        save_family(build(), build(italic=True) if family.get('ITALIC', False) else None)
    else:
        save_all(build(), build(italic=True))
