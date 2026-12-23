"""Round 11 (coverage): signs every family lacked.

† ‡ ′ ″ ‰ № ≈ ∞ ≤ ≥ ≠ ✓ ✗ ⅓ ⅔ ⅛, the currencies ₩ ₫ ₴ ₹ ₺ ₽ ₿, superscript 4-9, the subscript figures and U+2011. build.py imports this right
after glyphs.py and before the family module, so a family can override any drawing (family.override) as it does Sans's own.
What repeats an existing shape is a composite (composites(), called by build.add_composites) or only a cmap entry, for size.

The signs sit on the operators' geometry (glyphs._mathy), the currencies on the figures' (glyphs.fw), so both follow later changes there,
and take the tabular advance as € and ¥ do, in proportional text too.
"""

import copy
import math

import family
import glyphs as GL
from geom import L

# Mono draws ≤ ≥ ≠ ✓ ✗ itself, after this module: registered here too, they would be in the glyph order twice
MONO = family.NAME == 'mono'

glyph = GL.glyph


# ---------------------------------------------------------------------------------------------
# marks
# ---------------------------------------------------------------------------------------------


def _dagger_shape(g, p, double):
    w = 300 + p.V * 0.55
    t, h = p.V * 0.86, p.H * 0.86
    top, bot = p.cap, -p.cap * 0.14
    g.line((w / 2, bot), (w / 2, top), w=t)
    y = top - p.cap * 0.23  # the bar's middle; the double dagger's second mirrors it about the sign's own middle
    g.hbar(0, w, y - h / 2, h=h)
    if double:
        g.hbar(0, w, bot + top - y - h / 2, h=h)
    g.ht = 'c'
    g.sb = (0.6, 0.6)


@glyph('dagger', 0x2020)
def _dagger(g, p):
    _dagger_shape(g, p, False)


@glyph('daggerdbl', 0x2021)
def _daggerdbl(g, p):
    _dagger_shape(g, p, True)


PRIME_LEAN = 0.3  # run over rise: upright, a prime was the straight ' it must differ from in 5′ 11″


@glyph('minute', 0x2032)
def _minute(g, p):
    w, ln, _ = GL._straight_quote(p)
    g.line((ln * PRIME_LEAN, p.cap), (0, p.cap - ln), w=w * 0.95, taper=(1, 0.6), caps=('h', 'h'))
    g.sb = (0.6, 0.6)
    g.ht = 'c'


@glyph('percent.ring')
def _percent_ring(g, p):
    """‰'s third ring, the percent's lower one (glyphs._percent) from x 0; placed by composites()."""
    w = p.Hw * (1.2 + GL.PCT_RING * p.heavy)
    thin = 1 - GL.thin_blend(p)
    g.oval(0, -p.ov * 0.6, w * (0.36 + GL.PCT_RING * p.heavy + GL.PCT_THIN[0] * thin), p.cap * 0.5 - p.cap * GL.PCT_THIN[1] * thin, V=p.V * 0.82, H=p.H * 0.82)
    g.mark = True


# ---------------------------------------------------------------------------------------------
# operators
# ---------------------------------------------------------------------------------------------


@glyph('infinity', 0x221E)
def _infinity(g, p):
    w, cy, t = GL._mathy(p)
    t /= 1 + GL.MATH_BLACK * p.heavy  # two closed bowls: at the operators' weight they fill in
    w, h = w * 1.42, w * (0.62 + 0.1 * p.heavy)
    t *= 1 - 0.12 * p.heavy
    x0, x1, xc, ry = t / 2, w - t / 2, w / 2, (h - t) / 2
    # Two waves from side to side, crossing in the middle, where one closed figure of eight has edges that swap sides: expand() cannot
    # orient those, and lint.py wants every contour simple. Each runs a few units past the sides, so the two overlap there.
    rx, k, e = (xc - x0) * 0.46, p.k, 12
    for d in (1, -1):
        top, low = cy + d * ry, cy - d * ry
        a, b = x0 + rx, x1 - rx
        g.stroke([
            L((x0, cy - d * e), (x0, cy)),
            ('C', (x0, cy), (x0, cy + d * ry * k), (a - rx * k, top), (a, top)),
            ('C', (a, top), (a + (b - a) * 0.36, top), (b - (b - a) * 0.36, low), (b, low)),
            ('C', (b, low), (b + rx * k, low), (x1, cy - d * ry * k), (x1, cy)),
            L((x1, cy), (x1, cy + d * e)),
        ], w=t, cut='n')
    g.sb = (0.6, 0.6)


def _relation(sign):
    def draw(g, p):  # as Mono's (cascivo-mono/src/family.py, _math_ops)
        w, cy, t = GL._mathy(p)
        h = w * 0.36
        cy += t * 0.7  # the chevron rides above the bar, the pair centred on the axis
        w = GL.angle_width(p, w)
        g.tab_dx = GL.ANGLE_DX[sign > 0] / 2 if p.italic else 0.0
        i = t * 0.3 * p.heavy  # Black's square ends and mitred tip reached past the bar and the advance
        a, b = (w - i, i) if sign < 0 else (i, w - i)
        g.line((a, cy + h), (b, cy), w=t, caps=('b', 'b'))
        g.line((b, cy), (a, cy - h), w=t, caps=('b', 'b'))
        g.hbar(0, w, cy - h - t * 1.9, h=t)
        g.tab = True
    return draw


def _notequal(g, p):
    GL._equal(g, p)
    w, cy, t = GL._mathy(p)
    r = w * 0.5
    g.line((w / 2 - r * 0.42, cy - r), (w / 2 + r * 0.42, cy + r), w=t, caps=('b', 'b'))


def _check(g, p):
    w = p.cap * 0.72
    xv = w * 0.36  # the vertex: a short left arm, a long right one
    g.diag(0, p.cap * 0.44, xv, 0, 'l', 'c', ws=0.9)
    g.diag(w, p.cap * 0.94, xv, 0, 'r', 'c', ws=0.9)
    g.ht = 'c'
    g.sb = (0.4, 0.4)


def _ballot(g, p):
    # tilted and under the cap height, or it reads as X
    w, top, ws = p.cap * (0.58 + 0.16 * p.heavy), p.cap * 0.82, 0.9 - 0.12 * p.heavy
    g.diag(w * 0.06, top * 0.96, w, 0, 'l', 'r', ws=ws)
    g.diag(w, top * 1.04, 0, top * 0.04, 'r', 'l', ws=ws)
    g.ht = 'c'
    g.sb = (0.4, 0.4)


if not MONO:
    glyph('lessequal', 0x2264)(_relation(-1))
    glyph('greaterequal', 0x2265)(_relation(1))
    glyph('notequal', 0x2260)(_notequal)
    glyph('uni2713', 0x2713)(_check)
    glyph('uni2717', 0x2717)(_ballot)


# ---------------------------------------------------------------------------------------------
# currencies: figure width and height, the pen lighter at Black where a sign stacks bars (as the Euro's, glyphs.EURO_BAR)
# ---------------------------------------------------------------------------------------------


def _money(g):
    g.tab = True
    g.ht = 'c'


@glyph('uni20A9', 0x20A9)
def _won(g, p):
    # one bar: at a figure's width two fill the W's upper counters from Bold on
    w = GL.fw(p) * 1.06
    ws = 0.84 - 0.28 * p.heavy
    apex = p.cap * 0.9
    for x0, x1, a in ((0, 0.26, 'l'), (0.5, 0.26, 'c'), (0.5, 0.74, 'c'), (1, 0.74, 'r')):
        g.diag(w * x0, p.cap if x0 in (0, 1) else apex, w * x1, 0, a, 'c', ws=ws)
    hb = p.H * (0.85 - 0.2 * p.heavy)
    g.hbar(0, w, p.cap * 0.5 - hb / 2, h=hb)
    _money(g)


@glyph('uni20B4', 0x20B4)
def _hryvnia(g, p):
    # a reversed S whose spine is the two bars: drawn between them as well, it filled the space that tells them apart
    w = GL.fw(p) * 0.86
    k = 1 - 0.14 * p.heavy
    V, H = p.V * k, p.H * k
    hb = p.H * (0.9 - 0.28 * p.heavy)  # round 12: near the euro's; it was 0.48 of a crossbar at Black
    d = p.cap * (0.085 + 0.03 * p.heavy)  # half the distance between the bars' middles
    m = p.cap / 2
    for s in (1, -1):  # the upper hook, and the same turned half round
        yo = p.cap + p.ov - H / 2 - m  # the bowl's crown, from the middle
        ry = (yo - d) / 2
        rx = w / 2 - V / 2
        # straight into the bar from 28 degrees below the side, cut level on its middle: a curved end stood out of the bar as a spur
        segs = g.arc(0, d + ry, rx, ry, 152, -28)
        ex, ey = segs[-1][-1]
        segs.append(L((ex, ey), (ex - (ey - d) * math.tan(math.radians(28)) * rx / ry, d)))
        g.stroke([(q[0],) + tuple((w / 2 + s * x, m + s * y) for x, y in q[1:]) for q in segs], caps=('b', 'h'), pen=(V, H), cut='t')
    ext = w * 0.09
    for s in (1, -1):
        g.hbar(-ext, w + ext, m + s * d - hb / 2, h=hb)
    _money(g)


@glyph('uni20B9', 0x20B9)
def _rupee(g, p):
    w = GL.fw(p) * 0.94
    k = 1 - 0.06 * p.heavy
    V, hb = p.V * k, p.H * (0.95 - 0.27 * p.heavy)
    y1, y2, y3 = p.cap - hb / 2, p.cap * 0.72, p.cap * 0.43
    ry = (y1 - y3) / 2
    rx = min(ry * 1.05, w * 0.4)
    cx = w * 0.8 - V / 2 - rx
    g.hbar(0, w, y1 - hb / 2, h=hb)
    g.hbar(0, w, y2 - hb / 2, h=hb)
    g.stroke([L((w * 0.1, y1), (cx, y1))] + g.arc(cx, y1 - ry, rx, ry, 90, -90) + [L((cx, y3), (0, y3))], pen=(V, hb))
    g.diag(w * 0.2, y3, w * 0.86, 0, 'c', 'r', ws=0.92 * k, caps=('h', 'h'))
    _money(g)


@glyph('uni20BA', 0x20BA)
def _lira(g, p):
    w = GL.fw(p) * 0.94
    k = 1 - 0.14 * p.heavy
    V, H = p.V * k, p.H * k
    x = w * 0.26 + V * 0.1
    rx = w - V / 2 - x
    ry = p.cap * 0.4
    g.vstem(x - V / 2, 0, p.cap, w=V)
    # the bowl leaves the stem's foot along the baseline and climbs to the right, as the sign's anchor half does
    g.stroke([L((x, H / 2), (x + rx * 0.2, H / 2)), ('C', (x + rx * 0.2, H / 2), (x + rx * 0.7, H / 2), (x + rx, H / 2 + ry * 0.4), (x + rx, H / 2 + ry))], pen=(V, H), caps=('b', 'b'))
    hb = p.H * (0.85 - 0.33 * p.heavy)
    for y in (0.36, 0.54 + 0.02 * p.heavy):
        g.line((0, p.cap * y), (w * 0.7, p.cap * (y + 0.17)), w=hb, caps=('v', 'v'))
    _money(g)


@glyph('uni20BD', 0x20BD)
def _ruble(g, p):
    w = GL.fw(p)
    V, H = p.V * (1 - 0.08 * p.heavy), p.H * (1 - 0.2 * p.heavy)
    xs = w * 0.17
    hb = p.H * (0.92 - 0.38 * p.heavy)
    yb = p.cap * 0.39
    g.vstem(xs, 0, p.cap, w=V)
    x0, y0 = xs + V / 2, p.cap - H / 2
    ry = (y0 - yb) / 2
    rx = min(ry * 1.05, (w - x0) * 0.6)
    cx = w - V / 2 - rx
    g.stroke([L((x0, y0), (cx, y0))] + g.arc(cx, y0 - ry, rx, ry, 90, -90) + [L((cx, yb), (0, yb))], pen=(V, H))
    g.hbar(0, w * 0.7, p.cap * 0.2 - hb / 2, h=hb)
    _money(g)


def _letter(g, p, name, k, w):
    """The letter drawn with k of the pen, only its centrelines narrowed to put its ink in 0..w."""
    q = copy.copy(p)
    q.V, q.H = p.V * k, p.H * k
    g.p = q
    GL.GLYPHS[name][1](g, q)
    g.p = p
    for s in g.strokes:
        s.pen = s.pen or (q.V, q.H)
    xs = [c[0] for s in g.strokes for seg in s.segs for c in seg[1:]]
    x0 = min(xs)
    n = min(1.0, (w - q.V) / (max(xs) - x0))
    g.strokes = [s.transformed(lambda c: (q.V / 2 + (c[0] - x0) * n, c[1])) for s in g.strokes]
    return q, q.V + (max(xs) - x0) * n


@glyph('dong', 0x20AB)
def _dong(g, p):
    q, w = _letter(g, p, 'd', 1 - 0.12 * p.heavy, GL.fw(p) * 0.94)
    hb = p.H * (0.9 - 0.32 * p.heavy)
    g.hbar(w * 0.44, w + 34, p.asc * 0.84 - hb / 2, h=hb)
    g.hbar(0, w, -72 - hb, h=hb)
    _money(g)


@glyph('uni20BF', 0x20BF)
def _bitcoin(g, p):
    q, w = _letter(g, p, 'B', 1 - 0.16 * p.heavy, GL.fw(p) * 0.98)
    t, r = p.V * (0.8 - 0.24 * p.heavy), 84  # two ticks through the top and the bottom
    for x in (0.31, 0.62):
        g.line((w * x, p.cap - q.H * 0.6), (w * x, p.cap + r), w=t)
        g.line((w * x, q.H * 0.6), (w * x, -r), w=t)
    _money(g)


# ---------------------------------------------------------------------------------------------
# composites and cmap entries
# ---------------------------------------------------------------------------------------------

SUPERS = {0x2070: 'zero', **{0x2070 + i: n for i, n in enumerate(('four', 'five', 'six', 'seven', 'eight', 'nine'), 4)}}
SUBS = {0x2080 + i: n for i, n in enumerate(('zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'))}
FRACTION_OPEN = 24  # Black's 3 and 8 are wider at the foot than ¼'s 4 and ran into the slash
FRACTIONS = ((0x2153, 'one', 'three'), (0x2154, 'two', 'three'), (0x215B, 'one', 'eight'))


def composites(o, comp, fraction_places):
    """Called by build.add_composites once the figures' superiors and the ordinals are in place."""
    p, S = o.p, o.p.S
    for cp, n in SUPERS.items():
        o.cmap[cp] = n + '.sups'
    for cp, n in SUBS.items():
        o.cmap[cp] = n + '.sinf'
    o.cmap[0x2011] = 'hyphen'

    _, _, gap = GL._straight_quote(p)
    comp('second', [('minute', 0, 0, 1), ('minute', gap, 0, 1)], o.adv['minute'] + gap, 0x2033)

    # ≈: the distance keeps white between the waves where they rise, which brings them closer than their middles are
    w, cy, t = GL._mathy(p)
    d = t * 1.3 + w * 0.2
    comp('approxequal', [('asciitilde', 0, d / 2, 1), ('asciitilde', 0, -d / 2, 1)], o.adv['asciitilde'], 0x2248)

    pb, rb = o.bounds['percent'], o.bounds['percent.ring']
    x = pb[2] + p.V * 0.3 + 26
    comp('perthousand', [('percent', 0, 0, 1), ('percent.ring', x, 0, 1)], x + rb[2] + o.adv['percent'] - pb[2], 0x2030)

    # №: the ordinal's raised o over the hyphen
    n, k = o.adv['N'] - S * 0.35, 0.7
    oy = p.cap - p.xh * k
    ob, hb = o.bounds['o'], o.bounds['hyphen']
    mid = n + k * (ob[0] + ob[2]) / 2
    comp('uni2116', [('N', 0, 0, 1), ('o', n, oy, k), ('hyphen', mid - (hb[0] + hb[2]) / 2, oy - 62 - hb[3], 1)], n + o.adv['o'] * k + S * 0.3, 0x2116)

    fw, (slash, den) = o.adv['one.sups'], fraction_places  # as ¼ ½ ¾
    if slash < 0:  # Mono's, pulled together
        den += FRACTION_OPEN * p.heavy
    for cp, a, b in FRACTIONS:
        comp(f'uni{cp:04X}', [(a + '.numr', 0, 0, 1), ('fraction', fw + slash, 0, 1), (b + '.dnom', fw + den, 0, 1)], 2 * fw + den, cp)
