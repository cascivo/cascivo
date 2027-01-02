"""Round 11 (coverage): signs every family lacked.

† ‡ ′ ″ ‰ № ≈ ∞ ≤ ≥ ≠ ✓ ✗ ⅓ ⅔ ⅛, the currencies ₩ ₫ ₴ ₹ ₺ ₽ ₿, superscript 4-9, the subscript figures and U+2011. build.py imports this right
after glyphs.py and before the family module, so a family can override any drawing (family.override) as it does Sans's own.
What repeats an existing shape is a composite (composites(), called by build.add_composites) or only a cmap entry, for size.

The signs sit on the operators' geometry (glyphs._mathy), the currencies on the figures' (glyphs.fw), so both follow later changes there,
and take the tabular advance as € and ¥ do, in proportional text too.

Round 14 (characters) adds the fixed spaces, ↗ ↔ ↵ (on glyphs._arrow's geometry), ▾ ★ ⌘ ⚠, ₸, and more cmap aliases.
"""

import copy
import math

import family
import glyphs as GL
from geom import L, left_normal, norm, orient, sub
from params import P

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
        if GL.R16:  # the two square ends left a notch at the tip, where < > are flat
            GL._tip(g, p, (b, cy), ((a, cy + h), (a, cy - h)), (-1 if sign < 0 else 1, 0), t)
        g.hbar(0, w, cy - h - t * 1.9, h=t)
        g.tab = True
    return draw


def _notequal(g, p):
    GL._equal(g, p)
    w, cy, t = GL._mathy(p)
    r = w * 0.5
    g.line((w / 2 - r * 0.42, cy - r), (w / 2 + r * 0.42, cy + r), w=t, caps=('b', 'b'))


CHECK_OPEN, CHECK_THIN = 0.06, 0.14


def _check(g, p):
    # round 22: wider than tall, the long arm under the cap height. Narrow and steep (0.72 by 0.94), it read as √
    w, top, tip = p.cap * 1.0, p.cap * 0.42, p.cap * 0.84
    xv = w * 0.34  # the vertex: a short left arm, a long right one
    ws, step = 0.9, 0.0
    if GL.R16:  # Black's arms filled the V: it opens a little and the short arm loses weight
        xv, ws = xv + w * CHECK_OPEN * p.heavy, 0.9 - CHECK_THIN * p.heavy
        # thinner, it no longer covered the long arm's lower left corner: its foot steps left to meet that corner
        step = p.heavy * (g.hw(xv - w, -tip, 0.9, exact=True) - g.hw(xv, -top, ws, exact=True))
    g.diag(0, top, xv - step, 0, 'l', 'c', ws=ws)
    g.diag(w, tip, xv, 0, 'r', 'c', ws=0.9)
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


# What Black takes off the pen and off the bars of ₴, ₹ and ₩. Round 20: they follow the heavier €, and Serif's, whose bars are thin, most
MONEY_DARK = 1.0 if GL.R20 else 0.0
HRYVNIA_LIGHT, HRYVNIA_BAR = 0.14, 0.28 - 0.05 * MONEY_DARK
WON_BAR = 0.2
RUPEE_LIGHT, RUPEE_BAR = 0.06 - 0.08 * MONEY_DARK, 0.27 - 0.04 * MONEY_DARK
if GL.family.NAME == 'serif':
    HRYVNIA_LIGHT, HRYVNIA_BAR, RUPEE_LIGHT, RUPEE_BAR, WON_BAR = 0.08, -0.15, -0.1, -0.15, 0.1


def _money(g):
    g.tab = True
    g.ht = 'c'


# Round 21: the W's three whites closed from Bold up, and nearly at Regular in Condensed. What its strokes lose by Regular and by Black
WON_LIGHT = (0.1, 0.45 if family.NAME == 'condensed' else 0.38)


@glyph('uni20A9', 0x20A9)
def _won(g, p):
    # one bar: at a figure's width two fill the W's upper counters from Bold on
    w = GL.fw(p) * 1.06
    ws = 0.84 - 0.28 * p.heavy
    if GL.R21:
        b = GL.black_share(p)
        ws = 0.84 - WON_LIGHT[0] * min(1.0, (p.wght - 100) / 300) * (1 - b) - WON_LIGHT[1] * b
    apex = p.cap * 0.9
    for x0, x1, a in ((0, 0.26, 'l'), (0.5, 0.26, 'c'), (0.5, 0.74, 'c'), (1, 0.74, 'r')):
        g.diag(w * x0, p.cap if x0 in (0, 1) else apex, w * x1, 0, a, 'c', ws=ws)
    hb = p.H * (0.85 - WON_BAR * p.heavy)
    g.hbar(0, w, p.cap * 0.5 - hb / 2, h=hb)
    _money(g)


@glyph('uni20B4', 0x20B4)
def _hryvnia(g, p):
    # a reversed S whose spine is the two bars: drawn between them as well, it filled the space that tells them apart
    w = GL.fw(p) * 0.86
    k = 1 - HRYVNIA_LIGHT * p.heavy
    V, H = p.V * k, p.H * k
    hb = p.H * (0.9 - HRYVNIA_BAR * p.heavy)  # round 12: near the euro's; it was 0.48 of a crossbar at Black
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
    k = 1 - RUPEE_LIGHT * p.heavy
    V, hb = p.V * k, p.H * (0.95 - RUPEE_BAR * p.heavy)
    y1, y2, y3 = p.cap - hb / 2, p.cap * (0.72 - 0.012 * MONEY_DARK * p.heavy), p.cap * 0.43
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
    up = GL.black_share(p) if GL.R21 else 0.0  # round 21: Black's lower bar met the bowl's tip
    ry = p.cap * (0.4 - 0.04 * up)
    g.vstem(x - V / 2, 0, p.cap, w=V)
    # the bowl leaves the stem's foot along the baseline and climbs to the right, as the sign's anchor half does
    g.stroke([L((x, H / 2), (x + rx * 0.2, H / 2)), ('C', (x + rx * 0.2, H / 2), (x + rx * 0.7, H / 2), (x + rx, H / 2 + ry * 0.4), (x + rx, H / 2 + ry))], pen=(V, H), caps=('b', 'b'))
    hb = p.H * (0.85 - 0.33 * p.heavy)
    for y in (0.36, 0.54 + 0.02 * p.heavy):
        g.line((0, p.cap * (y + 0.03 * up)), (w * 0.7, p.cap * (y + 0.17 + 0.03 * up)), w=hb, caps=('v', 'v'))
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
# round 14: spaces
# ---------------------------------------------------------------------------------------------


def _space(width):
    def draw(g, p):
        g.adv_fixed = round(width(p))
    return draw


for _cps, _width in (((0x2002,), 500), ((0x2003,), 1000), ((0x2009, 0x202F), 200), ((0x200A,), 100), ((0x200B,), 0)):
    glyph(f'uni{_cps[0]:04X}', *_cps)(_space(lambda p, w=_width: w))
glyph('uni2007', 0x2007)(_space(lambda p: p.fig_adv))


# ---------------------------------------------------------------------------------------------
# round 14: arrows, on the geometry of → (glyphs._arrow)
# ---------------------------------------------------------------------------------------------


def _shear(p):
    """The italic's run over rise, 0 upright: a tall sign gives it back from its width, to stay inside its advance."""
    return abs(p.slant)


def _one_size(fn):
    """Drawn at every optical size as at 14, for size: a sign that moves with the text size costs deltas, and these gain nothing by it."""
    def draw(g, p):
        q = P(p.wght, 14, p.italic)
        g.p = q
        fn(g, q)
        g.p = p
        for s in g.strokes:
            s.pen = s.pen or (q.V, q.H)
    return draw


def _head(t, h):
    """glyphs._arrow's head and flat tip as one side of an outline, for a tip at (0, 0) pointing left: from the shaft's upper edge round the
    tip to its lower edge. ↗ ↵ are one outline each, for size."""
    q = t * math.sqrt(0.125)  # half the flat tip
    join = t / 2 + 2 * q  # where an arm's inner edge meets the shaft's
    up = [(join, t / 2), (h + q, h - q), (h - q, h + q), (-q, q)]
    return up + [(x, -y) for x, y in reversed(up)]


@glyph('uni2197', 0x2197)
@_one_size
def _arrowne(g, p):
    cy, t, w, h = GL._arrow_size(p)
    d = (w + t * 0.71 - t) / (1 + _shear(p))  # the side of the square the shaft crosses
    k = h * (0.96 - 0.04 * p.heavy)  # the arms, level and plumb, about as long as →'s
    r = math.sqrt(0.5)
    length = d * math.sqrt(2)
    pts = [(length, -t / 2)] + _head(t, k)[::-1] + [(length, t / 2)]
    # turned to point up and right, the tip at the square's corner
    _poly(g, [(d - r * (x - y), cy + d / 2 - r * (x + y)) for x, y in pts])
    g.tab_dx = -_shear(p) * (cy - p.xh / 2)
    g.tab = True


@glyph('uni21B5', 0x21B5)
@_one_size
def _return(g, p):
    cy, t, w, h = GL._arrow_size(p)
    y0, top = cy - h * 0.45, cy + h * 1.5
    x = w + t * 0.71 - t - _shear(p) * (top - y0)  # the stem's middle
    stem = [(x + t / 2, -t / 2), (x + t / 2, top - y0), (x - t / 2, top - y0), (x - t / 2, t / 2)]
    _poly(g, [(px, y0 + py) for px, py in _head(t, h)[::-1] + stem[::-1]])
    g.tab_dx = -_shear(p) * ((top + y0) / 2 - p.xh / 2)
    g.tab = True


# ---------------------------------------------------------------------------------------------
# round 14: solid and outlined signs
# ---------------------------------------------------------------------------------------------


def _poly(g, pts, hole=False):
    g.raw.append(orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=not hole))


@glyph('uni25BE', 0x25BE)
@_one_size
def _triangle_down(g, p):
    _, cy, _ = GL._mathy(p)
    w = GL.fw(p) * (0.7 + 0.06 * p.heavy)
    h = w * 0.68
    _poly(g, [(0, cy + h / 2), (w, cy + h / 2), (w / 2, cy - h / 2)])
    g.upright = True
    g.tab = True


# Round 19: the signs cascivo's own components print. ✕ closes every dialog, toast and tag; ▲ ▼ are Stat's rise and fall, set small. All
# are near the size system fonts draw them, on the capitals' middle: × and ▾ in their place were 6 and 4 px in a 14 and 12 px line.
# Sans takes the ones named in SANS_UI: they fit its limits, but for the italic slices and the static Regular WOFF2 (build.py)
UI_SIDE = 40  # units of white each side
SANS_UI = ('uni2715', 'uni25B2', 'uni25BC')


def has_ui(name):
    return family.ACTIVE or name in SANS_UI


def _close(g, p):
    w, t = 540, P(p.wght, 14, p.italic).V * (0.9 - 0.1 * p.heavy)  # one drawing at every optical size, as _one_size's
    w -= _shear(p) * w / 2
    if MONO:
        w = min(w, 470)
    cy, h, d = p.cap / 2, w / 2, t * math.sqrt(0.5)  # d: from an arm's middle to its corner, level and plumb; the ends are cut square
    e = h - d / 2
    quarter = [(d, 0), (e + d / 2, e - d / 2), (e - d / 2, e + d / 2)]
    turn = [(1, 0, 0, 1), (0, -1, 1, 0), (-1, 0, 0, -1), (0, 1, -1, 0)]
    _poly(g, [(h + a * x + b * y, cy + c * x + k * y) for a, b, c, k in turn for x, y in quarter])
    g.sb = (UI_SIDE / p.S,) * 2


def _big_triangle(up):
    def draw(g, p):
        w = 580  # one size at every weight, so ▲ ▼ carry next to no deltas
        h, cy, s = 460, p.cap / 2, 1 if up else -1
        _poly(g, [(0, cy - s * h / 2), (w / 2, cy + s * h / 2), (w, cy - s * h / 2)])
        g.upright = True
        g.sb = (UI_SIDE / p.S,) * 2
    return draw


if has_ui('uni2715'):
    glyph('uni2715', 0x2715)(_close)
if not MONO:  # Mono draws ▲ ▼ as box shapes
    for _name, _cp, _up in (('uni25B2', 0x25B2, True), ('uni25BC', 0x25BC, False)):
        if has_ui(_name):
            glyph(_name, _cp)(_big_triangle(_up))


@glyph('uni2605', 0x2605)
@_one_size
def _star(g, p):
    top, bot = p.cap + p.ov, -p.ov
    r = (top - bot) / (1 + math.cos(math.radians(36)))
    if MONO:  # the cell is narrower than a cap-high star: smaller, on the capitals' middle
        r = 270
        bot = (p.cap - r * 1.809) / 2
        top = bot + r * 1.809
    inner = r * (0.42 + 0.05 * p.heavy)
    cy = top - r
    pts = [(rr * math.sin(math.radians(36 * i)), cy + rr * math.cos(math.radians(36 * i))) for i, rr in zip(range(10), (r, inner) * 5)]
    _poly(g, pts)
    g.upright = True
    g.ht = 'c'
    g.sb = (0.5, 0.5)


@glyph('uni2318', 0x2318)
@_one_size
def _command(g, p):
    # the loops' centre line is one radius at every weight, so a weight moves points by half the pen only (for size)
    r = 74 if MONO else 108
    t = min(p.H * (1 - 0.28 * p.heavy), r * 0.95)
    size = 6.2 * r + t
    a = 1.1 * r
    e = a + r
    c, m = size / 2, p.cap / 2
    h = t / 2

    def loop(x, y, rr, a0, turns):
        """Quarter turns of a circle, each one quadratic: a third of cu2qu's points, and a few units squarer, as the family's rounds."""
        out = []
        for i in range(abs(turns)):
            u, v = (math.radians(a0 + 90 * math.copysign(j, turns)) for j in (i, i + 1))
            p0, p3 = ((x + rr * round(math.cos(w)), y + rr * round(math.sin(w))) for w in (u, v))
            c = (p0[0] + p3[0] - x, p0[1] + p3[1] - y)
            out.append(('C', p0, *((q[0] + (c[0] - q[0]) * 2 / 3, q[1] + (c[1] - q[1]) * 2 / 3) for q in (p0, p3)), p3))
        return out

    # one outline: each loop's outer three quarters, then in to the middle square's side and out to the next loop
    quarter = loop(e, e, r + h, -90, 3)
    path = [(a - h, e), (a - h, a + h), (h - a, a + h), (h - a, e)]
    quarter += [L(u, v) for u, v in zip(path, path[1:])]
    outline, holes = [], []
    turn = lambda q: q  # noqa: E731
    for _ in range(4):
        outline += [(s[0],) + tuple((c + x, m + y) for x, y in map(turn, s[1:])) for s in quarter]
        hx, hy = turn((e, e))
        holes.append(loop(c + hx, m + hy, r - h, 90, 4))
        turn = lambda q, f=turn: (-f(q)[1], f(q)[0])  # noqa: E731
    g.raw.append(orient(outline, outer=True))
    g.raw += [orient(s, outer=False) for s in holes]
    i = a - h
    _poly(g, [(c - i, m - i), (c + i, m - i), (c + i, m + i), (c - i, m + i)], hole=True)
    g.ht = 'c'
    g.sb = (0.5, 0.5)


@glyph('uni26A0', 0x26A0)
@_one_size
def _warning(g, p):
    w, top = (530, p.cap * 0.9) if MONO else (p.cap * 1.14, p.cap)
    t = p.H * (1 - (0.45 if MONO else 0.3) * p.heavy)
    side = math.hypot(w / 2, top)
    rin = w * top / (w + 2 * side)  # the incircle's radius: the counter is the outline shrunk about its centre
    k = (rin - t) / rin
    corners = [(0, 0), (w / 2, top), (w, 0)]
    _poly(g, corners)
    _poly(g, [(w / 2 + (x - w / 2) * k, rin + (y - rin) * k) for x, y in corners], hole=True)
    hin, x = top * k, w / 2
    base = rin * (1 - k)  # the counter's floor
    d = t * (0.95 - 0.12 * p.heavy)
    foot = base + max(t * 0.4, hin * 0.08)
    y0, y1 = foot + d + max(t * 0.35, hin * 0.07), base + hin * 0.68
    _poly(g, [(x - d / 2, foot), (x + d / 2, foot), (x + d / 2, foot + d), (x - d / 2, foot + d)])
    _poly(g, [(x - d * 0.36, y0), (x + d * 0.36, y0), (x + d / 2, y1), (x - d / 2, y1)])
    g.ht = 'c'
    g.sb = (0.4, 0.4)


# ---------------------------------------------------------------------------------------------
# round 14: currencies
# ---------------------------------------------------------------------------------------------


@glyph('uni20B8', 0x20B8)
@_one_size
def _tenge(g, p):
    w = GL.fw(p) * 0.95
    hb = p.H * (1 - 0.2 * p.heavy)
    y = p.cap - hb * 1.5 - max(hb * 0.75, p.cap * 0.09)  # the lower bar's middle
    _poly(g, [(0, p.cap - hb), (0, p.cap), (w, p.cap), (w, p.cap - hb)])  # not hbar: its ends stay upright in the italic
    a, b, t = (w - p.V) / 2, (w + p.V) / 2, y + hb / 2
    _poly(g, [(a, 0), (a, y - hb / 2), (0, y - hb / 2), (0, t), (w, t), (w, y - hb / 2), (b, y - hb / 2), (b, 0)])
    _money(g)


# ---------------------------------------------------------------------------------------------
# round 16: ₱ ₦ √ ₪ ∑
# ---------------------------------------------------------------------------------------------

# What Sans takes of these, the most wanted first, while glyphs.R16 is on. Its size limits decide: √ (157 bytes over) and ₪ have no room.
SANS_SIGNS = ('uni20B1', 'uni20A6', 'uni2211', 'uni221A', 'uni20AA')  # round 25: √ ₪ too


def _in_family(name):
    return GL.R16 and (family.ACTIVE or name in SANS_SIGNS) and not (family.EXTENDS and name == 'uni221A')  # Math's √ grows


def _sign(name, cp):
    return lambda fn: glyph(name, cp)(_one_size(fn)) if _in_family(name) else fn


@_sign('uni20B1', 0x20B1)
def _peso(g, p):
    w = GL.fw(p)
    V, H = p.V * (1 - 0.14 * p.heavy), p.H * (1 - 0.3 * p.heavy)
    hb = p.H * (0.85 - 0.33 * p.heavy)
    e = w * 0.08  # how far the bars reach past the letter
    x0, y0, yb = e + V / 2, p.cap - H / 2, p.cap * 0.31  # a deeper bowl than P's, to hold both bars
    g.line((x0, 0), (x0, p.cap), w=V)
    ry = (y0 - yb) / 2
    rx = min(ry * 1.05, (w - x0) * 0.6)
    cx = w - e - V / 2 - rx
    g.stroke([L((x0, y0), (cx, y0))] + g.arc(cx, y0 - ry, rx, ry, 90, -90) + [L((cx, yb), (x0, yb))], pen=(V, H))
    gap = (y0 - yb - H - 2 * hb) / 3  # the same white over, between and under the bars
    for i in (1, 2):
        g.hbar(0, w, yb + H / 2 + i * gap + (i - 1) * hb, h=hb)
    _money(g)


@_sign('uni20A6', 0x20A6)
def _naira(g, p):
    w = GL.fw(p) * 1.04
    k = 0.92 - (0.42 * GL.black_share(p) if family.NAME == 'condensed' else 0.35 * p.heavy)  # near the ₩'s: heavier, the bars' white closes against the diagonal
    V, e = p.V * k, w * 0.07
    for x in (e + V / 2, w - e - V / 2):
        g.line((x, 0), (x, p.cap), w=V)
    g.diag(e, p.cap, w - e, 0, 'l', 'r', ws=0.95 * k)
    hb = p.H * (0.85 - 0.35 * p.heavy)
    d = p.cap * (0.085 + 0.02 * p.heavy)
    for s in (1, -1):
        g.hbar(0, w, p.cap / 2 + s * d - hb / 2, h=hb)
    _money(g)


def _outline(pts, pens):
    """One outline round an open path of straight strokes, each on its own pen, mitred where they meet and cut square at the ends."""
    n = len(pens)
    dirs = [norm(sub(b, a)) for a, b in zip(pts, pts[1:])]
    sides = []
    for s in (1, -1):
        edge = lambda i: tuple(c + s * pens[i] / 2 * v for c, v in zip(pts[i], left_normal(dirs[i])))  # noqa: B023,E731
        side = [edge(0)]
        for i in range(1, n):
            (ax, ay), (bx, by), (dx, dy), (ex, ey) = edge(i - 1), edge(i), dirs[i - 1], dirs[i]
            t = ((bx - ax) * ey - (by - ay) * ex) / (dx * ey - dy * ex)
            side.append((ax + dx * t, ay + dy * t))
        end = edge(n - 1)
        side.append((end[0] + pts[n][0] - pts[n - 1][0], end[1] + pts[n][1] - pts[n - 1][1]))
        sides.append(side)
    return sides


@_sign('uni221A', 0x221A)
def _root(g, p):
    w, _, t = GL._mathy(p)
    t *= 1 - 0.18 * p.heavy
    down = (t + p.V * 0.9) / 2
    w *= 1.04 - 0.06 * p.heavy if MONO else 1.17 + 0.07 * p.heavy  # Mono's stays inside the cell: squeezed into it, its strokes thinned
    top = p.cap * 1.04
    xt = w * (0.15 + 0.05 * p.heavy)  # the entry tick, long enough at Black to show an underside
    xv = w * (0.36 + 0.04 * p.heavy)
    upper, lower = _outline([(0, p.cap * 0.42), (xt, p.cap * 0.48), (xv, 0), (w * (0.7 + 0.02 * p.heavy), top - t / 2), (w, top - t / 2)], (t, down, t, t))
    # the vertex is cut flat on the baseline, or its mitre hangs under it as a spike
    a, v, b = lower[1:4]
    foot = [(v[0] + (q[0] - v[0]) * v[1] / (v[1] - q[1]), 0) for q in (a, b)]
    _poly(g, upper + (lower[:2] + foot + lower[3:])[::-1])
    g.ht = 'c'
    # the italic's arm leans over what it covers: room for most of the lean, or it runs into √8
    g.sb = (0.3, 0.4 + 0.7 * _shear(p) * (top - p.xh / 2) / p.S)


@_sign('uni20AA', 0x20AA)
def _shekel(g, p):
    w = GL.fw(p) * 0.99
    V = min(p.V * (1 - 0.18 * GL.thin_blend(p)), w / 5.2)  # four stems: at Black the white between them stays near half a stem
    H = min(p.H * (1 - 0.1 * GL.thin_blend(p)), V)
    step = (w - V) / 3
    r = step * 0.95
    y = p.cap - H / 2
    for turn in (lambda x, y: (x, y), lambda x, y: (w - x, p.cap - y)):  # the right hook is the left one turned half round
        g.line(turn(V / 2, 0), turn(V / 2, p.cap), w=V)
        x = V / 2 + 2 * step
        arc = [(s[0],) + tuple(turn(*q) for q in s[1:]) for s in g.arc(x - r, y - r, r, r, 90, 0)]
        g.stroke([L(turn(V / 2, y), turn(x - r, y))] + arc + [L(turn(x, y - r), turn(x, p.cap * 0.33))], pen=(V, H))
    g.tab_dx = -_shear(p) * (p.cap - p.xh) / 2  # upright stems to both edges: the italic sits on its own middle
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
    for cp, n in ((0x2010, 'hyphen'), (0x2011, 'hyphen'), (0x2015, 'emdash')):
        o.cmap[cp] = n
    if _in_family('uni2211'):
        o.cmap[0x2211] = 'uni03A3'  # ∑ is Σ: the same height, and no bytes
    # composites, not cmap entries: names come from the cmap, and U+02BB/C would take the quotes' name from U+2018/9
    for cp, n in ((0x02BB, 'quoteleft'), (0x02BC, 'quoteright')):
        comp(f'uni{cp:04X}', [(n, 0, 0, 1)], o.adv[n], cp)

    _, _, gap = GL._straight_quote(p)
    # ↔ is ← and → laid over each other, the two tips as far out as each arrow's own
    d = GL._arrow_size(p)[1] * math.sqrt(0.125) / (4 if p.italic else 2)  # the italic's right tip reached its advance
    comp('uni2194', [('arrowleft', -d, 0, 1), ('arrowright', d, 0, 1)], o.adv['arrowright'], 0x2194)
    if not MONO:  # ↕, a sortable column (round 19): ↑ and ↓ as ↔ is ← and →. Mono draws its own
        comp('uni2195', [('arrowup', 0, d, 1), ('arrowdown', 0, -d, 1)], o.adv['arrowup'], 0x2195)

    comp('second', [('minute', 0, 0, 1), ('minute', gap, 0, 1)], o.adv['minute'] + gap, 0x2033)

    # ≈: the distance keeps white between the waves where they rise, which brings them closer than their middles are
    w, cy, t = GL._mathy(p)
    d = t * 1.3 + w * (0.23 if family.NAME == 'serif' else 0.2)  # Serif's wave is the taller one (round 26)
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

    def fraction(cp, a, b):
        comp(f'uni{cp:04X}', [(a + '.numr', 0, 0, 1), ('fraction', fw + slash, 0, 1), (b + '.dnom', fw + den, 0, 1)], 2 * fw + den, cp)

    for cp, a, b in FRACTIONS:
        fraction(cp, a, b)
    import extras  # it draws with this module's functions

    extras.composites(o, comp, fraction)
