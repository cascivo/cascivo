"""The drawings Cascivo Math adds to Sans: signs of formulas, their taller and wider cuts, the parts longer ones are assembled from, and the
math italic letters (Sans Italic's own outlines at the math code points).

Everything sits on the operators' geometry (glyphs._mathy: their width, the height they are centred on, their pen), so ∈ weighs what + does.
Names: `x.v1` is x's next larger cut; `x.top`, `.ext`, `.bot`, `.mid`, `.left`, `.right` are the parts of an assembly (math_table.py).
"""

import copy
import math

import family
import glyphs as GL
import symbols
from composites import ALIAS, is_cap
from extras import arrow_geometry, mirror_ne, shaft, turned_ne
from geom import L, Stroke, contour_bounds, expand, orient, transform_contour
from params import P, _pw
from symbols import _outline, _poly

ADDED = []  # every glyph registered here: none of them bends at Bold as a letter does (family.master)
# Cuts and parts are drawn alike at every optical size: they are big or plain, and the difference costs bytes. Not the root's: it runs into
# the browser's bar, whose thickness follows the optical size
ONE_SIZE = {'v1', 'v2', 'v3', 'v4', 'top', 'ext', 'bot', 'mid', 'left', 'right', 'bar'}
FIXED = {}  # name -> advance(p): drawn in place, origin included, where the others are spaced by their sidebearings


def sign(name, *cps, fixed=None):
    def deco(fn):
        GL.glyph(name, *cps)(one_size(fn) if '.' in name and name.split('.')[1] in ONE_SIZE and 'radical' not in name else fn)
        ADDED.append(name)
        if fixed:
            FIXED[name] = fixed
        return fn
    return deco


def _sans(name):
    """Redraw a sign of Sans's for formulas."""
    ADDED.append(name)
    return family.override(name)


def one_size(fn):
    def draw(g, p):
        g.p = q = P(p.wght, 14)
        fn(g, q)
        g.p = p
        for s in g.strokes:
            s.pen = s.pen or (q.V, q.H)
        if hasattr(fn, 'adv'):
            fn.adv[id(p)] = fn.adv[id(q)]
    return draw


def place(g, p, name):
    """family.glyph: turn a fixed advance into the sidebearings the engine spaces by."""
    if name not in FIXED:
        return
    boxes = [contour_bounds(c) for c in [c for s in g.strokes for c in expand(s, p.V, p.H)] + g.raw]
    unit = p.Sc if is_cap(name) else p.S
    adv = FIXED[name](p)
    g.sb = (min(b[0] for b in boxes) / unit, (adv - max(b[2] for b in boxes)) / unit)


def M(p):
    return GL._mathy(p)


def light(p, black=0.25):
    """The operators' pen for a sign with more strokes in the same room: lighter at Black, where its white would close."""
    return M(p)[2] * (1 - black * p.heavy)


def side(g, v=0.7):
    g.sb = (v, v)


def turned(g, f, start=0):
    """Map what was drawn since stroke `start` through f, e.g. a mirror."""
    g.strokes[start:] = [s.transformed(f) for s in g.strokes[start:]]


# ---------------------------------------------------------------------------------------------
# sets and logic
# ---------------------------------------------------------------------------------------------


def _bowl(g, p, w, h, t, cy=None, bar=False):
    """⊂: open to the right."""
    cy = M(p)[1] if cy is None else cy
    r = h / 2 - t / 2
    x = t / 2
    rx = min(r, w * 0.62)
    g.stroke([L((w, cy + r), (x + rx, cy + r))] + g.arc(x + rx, cy, rx, r, 90, 270, 0.56) + [L((x + rx, cy - r), (w, cy - r))], w=t)
    if bar:
        g.line((x, cy), (w * 0.94, cy), w=t)


def _slash(g, p, k=0.6, t=None):
    w, cy, _ = M(p)
    t = t or light(p)
    r = w * k
    g.line((w / 2 - r * 0.42, cy - r), (w / 2 + r * 0.42, cy + r), w=t, caps=('b', 'b'))


# Round 30: a cup over a bar takes ∈'s height for the cup and white under it. Both had been pressed into ⊂'s height
UNDER_CUP, UNDER_GAP = 0.92, 0.16


def _over_bar(p, t):
    """(height of the cup, its middle, the bar's middle) of ⊆ and ⊑: cup and bar together are centred on the axis."""
    w, cy, _ = M(p)
    h, gap = w * UNDER_CUP, w * UNDER_GAP
    y0 = cy - (h + gap + t) / 2
    return h, y0 + t + gap + h / 2, y0 + t / 2


def _subset(flip=False, bar=False, under=0, struck=False, cut=False):
    def draw(g, p):
        w, cy, _ = M(p)
        t = light(p, 0.3 if bar or under else 0.15)
        h, y = w * (0.92 if bar else 0.84), cy
        if under:
            h, y, yb = _over_bar(p, t)
        _bowl(g, p, w, h, t, y, bar)
        if flip:
            turned(g, lambda q: (w - q[0], q[1]))
        if under:
            if cut:  # ⊊: the bar itself is struck through
                g.hbar(0, w, yb - t / 2, h=t)
                up, low = w * 0.15, w * (0.15 + 0.15 * p.heavy)  # Black's has no room above the bar and goes on below it
                g.line((w / 2 - low * 0.67, yb - low), (w / 2 + up * 0.67, yb + up), w=light(p, 0.5), caps=('b', 'b'))
            else:
                g.hbar(0, w, yb - t / 2, h=t)
        if struck:
            _slash(g, p, 0.72 - 0.06 * p.heavy if under else 0.62, t * 0.9)
        g.tab = True
    return draw


for name, cp, kw in (
    ('element', 0x2208, dict(bar=True)), ('notelement', 0x2209, dict(bar=True, struck=True)),
    ('suchthat', 0x220B, dict(flip=True, bar=True)), ('uni220C', 0x220C, dict(flip=True, bar=True, struck=True)),
    ('propersubset', 0x2282, {}), ('propersuperset', 0x2283, dict(flip=True)),
    ('notsubset', 0x2284, dict(struck=True)), ('uni2285', 0x2285, dict(flip=True, struck=True)),
    ('reflexsubset', 0x2286, dict(under=1)), ('reflexsuperset', 0x2287, dict(flip=True, under=1)),
    ('uni2288', 0x2288, dict(under=1, struck=True)), ('uni2289', 0x2289, dict(flip=True, under=1, struck=True)),
    ('uni228A', 0x228A, dict(under=1, cut=True)), ('uni228B', 0x228B, dict(flip=True, under=1, cut=True)),
):
    sign(name, cp)(_subset(**kw))


def _cup(g, p, w, h, t, cy, down=False):
    r = (w - t) / 2
    ry = min(r, h * 0.55)
    yb, yt = cy - h / 2 + t / 2, cy + h / 2
    n = len(g.strokes)
    g.stroke([L((t / 2, yt), (t / 2, yb + ry))] + g.arc(w / 2, yb + ry, r, ry, 180, 360, 0.57) + [L((w - t / 2, yb + ry), (w - t / 2, yt))], w=t)
    if down:
        turned(g, lambda q: (q[0], 2 * cy - q[1]), n)


def _wedge(g, p, w, h, t, cy, down=False, inset=0.35):
    """∧. `inset`: how far under the top the arms meet, in pens; the flat tip stands over that."""
    s = -1 if down else 1
    tip, a, b = (w / 2, cy + s * (h / 2 - t * inset)), (t * 0.45, cy - s * h / 2), (w - t * 0.45, cy - s * h / 2)
    g.line(a, tip, w=t, caps=('h', 'b')).line(tip, b, w=t, caps=('b', 'h'))
    GL._tip(g, p, tip, (a, b), (0, s), t)


@sign('logicaland', 0x2227)
def _and(g, p):
    w, cy, t = M(p)
    _wedge(g, p, w * 0.94, w * 0.9, t, cy)
    g.tab = True


@sign('logicalor', 0x2228)
def _or(g, p):
    w, cy, t = M(p)
    _wedge(g, p, w * 0.94, w * 0.9, t, cy, True)
    g.tab = True


@sign('intersection', 0x2229)
def _cap(g, p):
    w, cy, t = M(p)
    _cup(g, p, w * 0.94, w * 0.94, t, cy, True)
    g.tab = True


@sign('union', 0x222A)
def _union(g, p):
    w, cy, t = M(p)
    _cup(g, p, w * 0.94, w * 0.94, t, cy)
    g.tab = True


def _letter_pen(p):
    return light(p, 0.12) * 1.06


@sign('universal', 0x2200)
def _forall(g, p):
    t = _letter_pen(p)
    w, h = p.cap * (0.86 + 0.06 * p.heavy), p.cap
    _wedge(g, p, w, h, t, h / 2, True)
    y = h * 0.64
    half = w / 2 * (y / h)
    g.hbar(w / 2 - half, w / 2 + half, y - t / 2, h=t * 0.92)
    g.ht = 'c'
    side(g, 0.3)


def _exists(g, p):
    t = _letter_pen(p)
    w, h = p.cap * (0.62 + 0.05 * p.heavy), p.cap
    g.line((w - t / 2, 0), (w - t / 2, h), w=t)
    for y in (0, h / 2 - t / 2, h - t):
        g.hbar(0, w - t / 2, y, h=t * (1 - 0.1 * p.heavy))
    g.ht = 'c'
    side(g, 0.9)


sign('existential', 0x2203)(_exists)


@sign('uni2204', 0x2204)
def _notexists(g, p):
    _exists(g, p)
    w, h, t = p.cap * (0.62 + 0.05 * p.heavy), p.cap, _letter_pen(p)
    g.line((w * 0.2, -h * 0.12), (w * 0.8, h * 1.12), w=t * 0.85, caps=('b', 'b'))


@sign('emptyset', 0x2205)
def _empty(g, p):
    w, cy, t = M(p)
    t = light(p, 0.25)
    d = w * (1.12 + 0.06 * p.heavy)
    c = d / 2
    g.oval(0, cy - c, d, cy + c, V=t, H=t, k=0.5523)
    r = d * 0.62
    g.line((c - r * 0.72, cy - r), (c + r * 0.72, cy + r), w=t * 0.95, caps=('b', 'b'))
    side(g, 0.5)


def _circle(g, cy, d, t, inner, dot):
    c, r = d / 2, d / 2 - t / 2
    g.oval(0, cy - c, d, cy + c, V=t, H=t, k=0.5523)
    if inner == '.':
        g.dot(c, cy - dot / 2, dot)
    if inner in '+-':
        g.line((c - r, cy), (c + r, cy), w=t)
    if inner == '+':
        g.line((c, cy - r), (c, cy + r), w=t)
    if inner in 'x/':
        q = r * math.sqrt(0.5)
        g.line((c - q, cy - q), (c + q, cy + q), w=t)
        if inner == 'x':
            g.line((c - q, cy + q), (c + q, cy - q), w=t)


def _circled(inner):
    def draw(g, p):
        w, cy, _ = M(p)
        t = light(p, 0.42)
        _circle(g, cy, w * (1.2 + 0.08 * p.heavy), t, inner, max(p.dot * (1 - 0.15 * p.heavy), t * 1.5))
        side(g, 0.6)
    return draw


for name, cp, inner in (('circleplus', 0x2295, '+'), ('uni2296', 0x2296, '-'), ('circlemultiply', 0x2297, 'x'), ('uni2299', 0x2299, '.')):
    sign(name, cp)(_circled(inner))


@sign('uni2218', 0x2218)
def _ring(g, p):
    w, cy, t = M(p)
    t = light(p, 0.45) * 0.95
    d = w * (0.48 + 0.1 * p.heavy)
    g.oval(0, cy - d / 2, d, cy + d / 2, V=t, H=t, k=0.5523)
    side(g, 1.2)


@sign('uni2219', 0x2219)
def _bullet(g, p):
    w, cy, t = M(p)
    d = p.dot * (1.5 - 0.15 * p.heavy)
    g.dot(d / 2, cy - d / 2, d)
    side(g, 1.2)


@sign('uni2216', 0x2216)
def _setminus(g, p):
    w, cy, t = M(p)
    g.line((0, cy + w * 0.84), (w * 0.84, cy - w * 0.84), w=t, caps=('h', 'h'))  # round 30: as tall as A and B, between which it stands
    side(g, 0.6)


@_sans('infinity')
def _infinity(g, p):
    """Sans's ∞ at 1.3 times its size with the pen it has. As low as Sans's, it was lost under a lim."""
    q = copy.copy(p)
    q.fig_adv += M(p)[0] * 0.3  # the operators' width, which the drawing is measured in
    symbols._infinity(g, q)


# ---------------------------------------------------------------------------------------------
# relations
# ---------------------------------------------------------------------------------------------


@sign('uni2213', 0x2213)
def _minusplus(g, p):
    GL._plusminus(g, p)
    w, cy, t = M(p)
    c = cy + w * 0.12 - t * (1.9 - GL.PM_CLOSE * p.heavy) / 2  # the middle of ±, which ∓ is turned about
    turned(g, lambda q: (q[0], 2 * c - q[1]))


def _stack(bars, wave=False, struck=False):
    """≃ ≅ ≡: a wave over bars, spaced as one sign round the axis."""
    def draw(g, p):
        w, cy, t = M(p)
        n = bars + wave
        t = light(p, 0.12 * n)
        step = max(t * 1.55, t * 0.6 + w * (0.21 if n == 2 else 0.19))
        ys = [cy + step * ((n - 1) / 2 - i) for i in range(n)]
        if wave:
            y, a = ys.pop(0) + t * 0.2, w * 0.11
            g.stroke([('C', (0, y - a), (w * 0.2, y + a * 2.6), (w * 0.8, y - a * 2.6), (w, y + a))], w=t)
        for y in ys:
            g.hbar(0, w, y - t / 2, h=t)
        if struck:
            _slash(g, p, 0.56, t)
        g.tab = True
    return draw


sign('uni2243', 0x2243)(_stack(1, wave=True))
sign('congruent', 0x2245)(_stack(2, wave=True))
sign('equivalence', 0x2261)(_stack(3))
sign('uni2262', 0x2262)(_stack(3, struck=True))


def _much(flip):
    def draw(g, p):
        w, cy, t = M(p)
        t = light(p, 0.25)
        h, d = w * 0.42, w * (0.46 + 0.16 * p.heavy)
        for x in (0, d):
            a, tip, b = (x + w * 0.8, cy + h), (x, cy), (x + w * 0.8, cy - h)
            n = len(g.strokes)
            g.line(a, tip, w=t, caps=('b', 'b')).line(tip, b, w=t, caps=('b', 'b'))
            if flip:
                turned(g, lambda q: (w * 0.8 + d - q[0], q[1]), n)
                a, tip, b = ((w * 0.8 + d - q[0], q[1]) for q in (a, tip, b))
            GL._tip(g, p, tip, (a, b), (1 if flip else -1, 0), t)
        side(g, 0.5)
    return draw


sign('uni226A', 0x226A)(_much(False))
sign('uni226B', 0x226B)(_much(True))


@sign('proportional', 0x221D)
def _propto(g, p):
    w, cy, t = M(p)
    t = light(p, 0.3)
    w, h = w * 1.18, w * (0.66 + 0.06 * p.heavy)
    ry, x0, e = (h - t) / 2, t / 2, 12
    rx = (w - x0) * 0.27
    a, k = x0 + rx, p.k
    for d in (1, -1):  # two strokes that cross, as ∞'s
        g.stroke([L((x0, cy - d * e), (x0, cy)), ('C', (x0, cy), (x0, cy + d * ry * k), (a - rx * k, cy + d * ry), (a, cy + d * ry)),
                  ('C', (a, cy + d * ry), (a + (w - a) * 0.42, cy + d * ry), (w * 0.62, cy - d * ry), (w, cy - d * ry))], w=t, cut='n')
    side(g, 0.6)


@sign('uni2223', 0x2223)
def _divides(g, p):
    w, cy, t = M(p)
    g.line((t / 2, cy - w * 0.78), (t / 2, cy + w * 0.78), w=t)
    side(g, 1.6)


@sign('parallel', 0x2225)
def _parallel(g, p):
    w, cy, t = M(p)
    t = light(p, 0.15)
    d = t + w * 0.24
    for x in (0, d):
        g.line((x + t / 2, cy - w * 0.78), (x + t / 2, cy + w * 0.78), w=t)
    side(g, 1.4)


def _three(dots):
    def draw(g, p):
        w, cy, t = M(p)
        d = p.dot * 0.98
        for x, y in dots:
            g.dot(d / 2 + (w * 0.9 - d) * x, cy + w * 0.34 * y - d / 2, d)
        g.tab = True
    return draw


sign('therefore', 0x2234)(_three(((0, -1), (0.5, 1), (1, -1))))
sign('uni2235', 0x2235)(_three(((0, 1), (0.5, -1), (1, 1))))


def _tack(up):
    def draw(g, p):
        w, cy, t = M(p)
        h = w * 1.16
        y0 = cy - h / 2
        g.line((w / 2, y0), (w / 2, y0 + h), w=t)
        g.hbar(0, w, y0 if up else y0 + h - t, h=t)
        g.tab = True
    return draw


sign('perpendicular', 0x22A5, 0x27C2)(_tack(True))
sign('uni22A4', 0x22A4)(_tack(False))


def _turnstile(bars):
    def draw(g, p):
        w, cy, t = M(p)
        t = light(p, 0.1 * bars)
        h = w * 1.1
        g.line((t / 2, cy - h / 2), (t / 2, cy + h / 2), w=t)
        d = t / 2 + w * 0.13
        for y in ((cy,) if bars == 1 else (cy + d, cy - d)):
            g.hbar(t / 2, w, y - t / 2, h=t)
        g.tab = True
    return draw


sign('uni22A2', 0x22A2)(_turnstile(1))
sign('uni22A8', 0x22A8)(_turnstile(2))


@sign('uni2254', 0x2254)
def _assign(g, p):
    w, cy, t = M(p)
    d = p.dot * 0.95
    gap = w * 0.17 + t / 2
    x = d + w * 0.2
    for y in (cy + gap, cy - gap):
        g.dot(d / 2, y - d / 2, d)
        g.hbar(x, x + w, y - t / 2, h=t)
    side(g, 0.7)


def _ring_poly(g, pts, t):
    """A closed outline of pen t with sharp corners, `pts` its outer edge."""
    n = len(pts)
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
    if area < 0:
        pts = pts[::-1]
    lines = []
    for a, b in zip(pts, pts[1:] + pts[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dy)
        lines.append(((a[0] - dy / ln * t, a[1] + dx / ln * t), (dx, dy)))
    inner = []
    for i in range(n):
        (a, u), (b, v) = lines[i - 1], lines[i]
        k = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0])
        inner.append((a[0] + u[0] * k, a[1] + u[1] * k))
    _poly(g, list(pts))
    _poly(g, inner, hole=True)


@sign('uni225C', 0x225C)
def _defined(g, p):
    w, cy, t = M(p)
    GL._equal(g, p)
    gap = w * 0.17 + t
    s = w * (0.5 + 0.06 * p.heavy)
    y = cy + gap + w * 0.13
    _ring_poly(g, [(w / 2 - s / 2, y), (w / 2 + s / 2, y), (w / 2, y + s * 0.95)], t * (0.72 - 0.25 * p.heavy))


@sign('uni25B3', 0x25B3)
def _triangle(g, p):
    w, cy, t = M(p)
    w *= 1.3
    _ring_poly(g, [(0, 0), (w, 0), (w / 2, w * 0.96)], light(p, 0.3))
    side(g, 0.3)


@sign('gradient', 0x2207)
def _nabla(g, p):
    t = _letter_pen(p)
    w = p.cap * (0.98 + 0.05 * p.heavy)
    _ring_poly(g, [(0, p.cap), (w, p.cap), (w / 2, 0)], t)
    g.ht = 'c'
    side(g, 0.3)


@sign('uni25A1', 0x25A1)
def _square(g, p):
    w, cy, t = M(p)
    w *= 1.12
    _ring_poly(g, [(0, 0), (w, 0), (w, w), (0, w)], light(p, 0.3))
    side(g, 0.9)


@sign('angle', 0x2220)
def _angle(g, p):
    w, cy, t = M(p)
    w *= 1.06
    h = w * 0.92
    up, lo = _outline([(w * 0.86, h), (t * 0.9, t / 2), (w, t / 2)], (t, t))
    _poly(g, up + lo[::-1])
    side(g, 0.5)


def _dots(kind):
    def draw(g, p):
        w, cy, t = M(p)
        d = p.dot * 0.98
        step = (w * 1.3 - d) / 2
        for i in range(3):
            x, y = {'h': (i, 0), 'v': (0, i - 1), 'd': (i, 1 - i)}[kind]
            k = 0.82 if kind == 'd' else 1
            g.dot(d / 2 + x * step * k, cy + y * step * k - d / 2, d)
        side(g, 1.0)
    return draw


sign('uni22EF', 0x22EF)(_dots('h'))
sign('uni22EE', 0x22EE)(_dots('v'))
sign('uni22F1', 0x22F1)(_dots('d'))


# ---------------------------------------------------------------------------------------------
# letters
# ---------------------------------------------------------------------------------------------


@sign('partialdiff', 0x2202)
def _partial(g, p):
    w, top = p.nw * 1.0, p.cap * 1.03
    V, H = p.V * (0.94 - 0.06 * p.heavy), p.H * (0.94 - 0.06 * p.heavy)
    h = p.cap * 0.64
    g.oval(0, -p.ov, w, h, V=V, H=H)
    xr, yr = w - V / 2, (h - p.ov) / 2
    yt = top - H / 2
    xt = w * 0.42
    g.stroke([L((xr, yr - 14), (xr, yr)), ('C', (xr, yr), (xr, yr + (yt - yr) * 0.62), (xt + (xr - xt) * 0.55, yt), (xt, yt)),
              ('C', (xt, yt), (xt - w * 0.13, yt), (w * 0.2, yt - p.cap * 0.02), (w * 0.1, yt - p.cap * 0.075))], pen=(V, H), cut='n')
    g.ht = 'c'
    side(g, 0.6)


@sign('uni2113', 0x2113)
def _ell(g, p):
    V, H = p.V * (0.84 - 0.06 * p.heavy), p.H * (0.84 - 0.06 * p.heavy)
    top, x0, x1 = p.asc - H / 2, p.nw * 0.3 + V / 2, p.nw * (0.66 + 0.1 * p.heavy)
    xm, yf = (x0 + x1) / 2 + 6, H / 2 - p.ov
    # two strokes that cross: up from the left and over the loop's right side, and down the stem to the foot
    g.stroke([('C', (0, p.cap * 0.2), (x0 * 0.9, p.cap * 0.36), (x1, p.cap * 0.56), (x1, p.cap * 0.82)),
              ('C', (x1, p.cap * 0.82), (x1, p.cap * 0.95), (xm + (x1 - xm) * 0.6, top), (xm, top)), L((xm, top), (xm - 8, top))], pen=(V, H), cut='n')
    g.stroke([L((xm + 8, top), (xm, top)), ('C', (xm, top), (xm - (xm - x0) * 0.7, top), (x0, p.cap * 0.92), (x0, p.cap * 0.7)),
              L((x0, p.cap * 0.7), (x0, p.cap * 0.22)), ('C', (x0, p.cap * 0.22), (x0, p.cap * 0.07), (x0 + p.nw * 0.08, yf), (x0 + p.nw * 0.22, yf)),
              ('C', (x0 + p.nw * 0.22, yf), (x0 + p.nw * 0.34, yf), (x0 + p.nw * 0.42, p.cap * 0.06), (x0 + p.nw * 0.5, p.cap * 0.14))], pen=(V, H), cut='n')
    g.ht = 'a'
    side(g, 0.4)


@sign('aleph', 0x2135)
def _aleph(g, p):
    V, h = p.V * (0.98 - 0.06 * p.heavy), p.cap
    w = p.cap * (0.84 + 0.06 * p.heavy)
    g.line((V * 0.62, h), (w - V * 0.62, 0), w=V, caps=('h', 'h'))
    # the right arm stands on the diagonal's upper half, the left leg hangs from its lower one
    for turn in (lambda q: q, lambda q: (w - q[0], h - q[1])):
        x = w - V * 0.45
        pts = [(x, h), (x, h * 0.72), (w * 0.62, h * 0.4)]
        g.stroke([L(turn(pts[0]), turn(pts[1])), ('C', turn(pts[1]), turn((x, h * 0.55)), turn((w * 0.74, h * 0.5)), turn(pts[2]))], w=V * 0.86)
    g.ht = 'c'
    side(g, 0.6)


def _blackboard(letter):
    """ℝ ℕ ℤ ℚ ℂ: one stroke of each letter doubled."""
    def draw(g, p):
        t = light(p, 0.52) * 0.86
        h, gap = p.cap, t + 62 - 12 * p.heavy
        o = p.ov
        if letter == 'N':
            w = p.cap * (0.92 + 0.04 * p.heavy)
            g.line((t / 2, 0), (t / 2, h), w=t).line((w - t / 2, 0), (w - t / 2, h), w=t)
            k = gap * 1.22
            g.line((t / 2, h - t * 0.3), (w - t / 2 - k, 0), w=t, caps=('h', 'h')).line((t / 2 + k, h), (w - t / 2, t * 0.3), w=t, caps=('h', 'h'))
            g.hbar(t / 2, t / 2 + k, h - t, h=t).hbar(w - t / 2 - k, w - t / 2, 0, h=t)
        elif letter == 'Z':
            w = p.cap * (0.84 + 0.04 * p.heavy)
            k = gap * 1.35
            g.hbar(0, w, h - t, h=t).hbar(0, w, 0, h=t)
            g.line((w - t * 0.65 - k, h - t / 2), (t * 0.65, t / 2), w=t, caps=('h', 'h')).line((w - t * 0.65, h - t / 2), (t * 0.65 + k, t / 2), w=t, caps=('h', 'h'))
        elif letter == 'R':
            w = p.cap * (0.82 + 0.05 * p.heavy)
            r = (h * 0.54 - t) / 2
            y = h - t / 2
            g.line((t / 2, 0), (t / 2, h), w=t).line((t / 2 + gap, t / 2), (t / 2 + gap, h - t / 2), w=t)
            xr = w * 0.9 - t / 2
            g.stroke([L((t / 2, y), (xr - r, y))] + g.arc(xr - r, y - r, r, r, 90, -90) + [L((xr - r, y - 2 * r), (t / 2 + gap, y - 2 * r))], w=t)
            g.hbar(t / 2, t / 2 + gap, 0, h=t)
            g.line((w * 0.52, y - 2 * r), (w - t * 0.65, 0), w=t, caps=('h', 'h'))
        else:  # C and Q: the round's left side doubled by an upright
            w = p.cap * (0.98 + 0.03 * p.heavy)
            rx, ry = w / 2 - t / 2, h / 2 + o - t / 2
            if letter == 'Q':
                g.oval(0, -o, w, h + o, V=t, H=t, k=0.5523)
                g.line((w * 0.56, h * 0.2), (w * 0.94, -h * 0.13), w=t, caps=('b', 'h'))
            else:
                g.stroke(g.arc(w / 2, h / 2, rx, ry, 46, 314, 0.5523), w=t, cut='n')
            x = t / 2 + gap
            y = ry * math.sqrt(1 - ((x - w / 2) / rx) ** 2)
            g.line((x, h / 2 - y), (x, h / 2 + y), w=t, caps=('b', 'b'))
        g.ht = 'c'
        side(g, 0.6)
    return draw


for ch, cp in (('C', 0x2102), ('N', 0x2115), ('Q', 0x211A), ('R', 0x211D), ('Z', 0x2124)):
    sign(f'uni{cp:04X}', cp)(_blackboard(ch))


# Greek letter forms Sans does not have, which LaTeX's \epsilon, \vartheta, \phi, \varrho and \varpi stand for


@sign('uni03F5', 0x3F5)
def _lunate(g, p):
    w, V, H = p.nw * 0.84, p.V, p.H
    r = p.xh / 2 + p.ov - H / 2
    cx = w * 0.56
    rx = cx - V / 2
    g.stroke([L((w, p.xh / 2 + r), (cx, p.xh / 2 + r))] + g.arc(cx, p.xh / 2, rx, r, 90, 270) + [L((cx, p.xh / 2 - r), (w, p.xh / 2 - r))], pen=(V, H))
    g.hbar(V / 2, w * 0.9, p.xh / 2 - p.bar / 2, h=p.bar * 0.96)
    g.sb = (0.5, 0.4)


@sign('uni03D5', 0x3D5)
def _phi(g, p):
    w = p.nw * 1.1
    k = 1 - 0.14 * p.heavy
    g.oval(0, -p.ov, w, p.xh + p.ov, V=p.V * k, H=p.H * k)
    g.line((w / 2, p.desc), (w / 2, p.asc), w=p.V * (k - 0.1 * p.heavy))
    g.sb = (0.5, 0.5)
    g.ht = 'a'


@sign('uni03C6.open')
def _varphi(g, p):
    """Sans's φ is closed, as ϕ is. In formulas the two are different letters, so the italic 𝜑 is the open one."""
    k = 1 - 0.14 * p.heavy
    V, H = p.V * k, p.H * k
    w = p.nw * 1.14
    top, low = p.xh + p.ov * 0.5 - H / 2, -p.ov + H / 2
    xl, xr, xs, yc = V / 2, w - V / 2, w * 0.5, p.xh * 0.44
    g.stroke([('C', (w * 0.3, p.xh), (w * 0.12, p.xh * 0.86), (xl, p.xh * 0.66), (xl, yc)), ('C', (xl, yc), (xl, low + (yc - low) * 0.4), (xs - (xs - xl) * 0.55, low), (xs, low)),
              ('C', (xs, low), (xs + (xr - xs) * 0.55, low), (xr, low + (yc - low) * 0.4), (xr, p.xh * 0.5))], pen=(V, H), cut='n')
    g.stroke([L((xr, p.xh * 0.5 - 10), (xr, p.xh * 0.5)), ('C', (xr, p.xh * 0.5), (xr, top - (top - p.xh * 0.5) * 0.4), (w * 0.88, top), (w * 0.73, top)),
              ('C', (w * 0.73, top), (w * 0.58, top), (xs, top - p.xh * 0.13), (xs, top - p.xh * 0.3)), L((xs, top - p.xh * 0.3), (xs, p.desc))], pen=(V, H), cut='n')
    g.sb = (0.5, 0.5)
    g.ht = 'x'


@sign('uni03D1', 0x3D1)
def _vartheta(g, p):
    V, H = p.V * (0.95 - 0.1 * p.heavy), p.H * (0.95 - 0.1 * p.heavy)
    w, top, yc = p.nw * 1.06, p.asc, p.xh * 0.46
    xl, xr = w * 0.1 + V / 2, w * 0.86 - V / 2
    xm = (xl + xr) / 2
    low = -p.ov + H / 2
    # the loop above with the right side running down into the bowl, and the bowl's left side
    g.stroke([L((xr, yc - 10), (xr, yc)), L((xr, yc), (xr, top * 0.74)), ('C', (xr, top * 0.74), (xr, top * 0.92), (xm + (xr - xm) * 0.6, top - H / 2), (xm + w * 0.03, top - H / 2)),
              ('C', (xm + w * 0.03, top - H / 2), (xl + w * 0.1, top - H / 2), (xl + w * 0.04, top * 0.86), (xl + w * 0.04, top * 0.75)),
              ('C', (xl + w * 0.04, top * 0.75), (xl + w * 0.04, yc + H * 0.9), (xm, yc + H * 0.35), (w, yc + H * 0.35))], pen=(V, H), cut='n')
    g.stroke([L((xl, p.xh * 0.62), (xl, yc)), ('C', (xl, yc), (xl, low + (yc - low) * 0.4), (xm - (xm - xl) * 0.6, low), (xm, low)),
              ('C', (xm, low), (xm + (xr - xm) * 0.6, low), (xr, low + (yc - low) * 0.4), (xr, yc)), L((xr, yc), (xr, yc + 10))], pen=(V, H), cut='n')
    g.ht = 'a'
    g.sb = (0.4, 0.4)


@sign('uni03F1', 0x3F1)
def _varrho(g, p):
    w, V, H = p.nw, p.V, p.H
    g.oval(0, -p.ov, w, p.xh + p.ov)
    r = (p.xh + 2 * p.ov) / 2
    yb = p.desc + H / 2
    g.stroke([L((V / 2, r + 10), (V / 2, r)), L((V / 2, r), (V / 2, yb + w * 0.3)), ('C', (V / 2, yb + w * 0.3), (V / 2, yb + w * 0.1), (V / 2 + w * 0.12, yb), (V / 2 + w * 0.32, yb)),
              L((V / 2 + w * 0.32, yb), (w * 0.84, yb))], pen=(V, H))
    g.sb = (0.9, 0.5)


@sign('uni03D6', 0x3D6)
def _varpi(g, p):
    k = 1 - 0.16 * p.heavy
    V, H = p.V * k, p.H * k
    w = p.nw * 1.42
    low, r = -p.ov + H / 2, (w / 2 - V / 2) / 2
    top = p.xh - H
    yc = p.xh * 0.42
    for x in (V / 2, w / 2):
        xr = x + 2 * r
        g.stroke([L((x, top if x < r else p.xh * 0.62), (x, yc)), ('C', (x, yc), (x, low + (yc - low) * 0.35), (x + r * 0.4, low), (x + r, low)),
                  ('C', (x + r, low), (x + r * 1.6, low), (xr, low + (yc - low) * 0.35), (xr, yc)), L((xr, yc), (xr, top if x > r else p.xh * 0.62))], pen=(V, H))
    g.hbar(-w * 0.07, w * 1.07, p.xh - H, h=H)
    g.sb = (0.3, 0.3)


# ---------------------------------------------------------------------------------------------
# arrows
# ---------------------------------------------------------------------------------------------


# Round 30: of a figure's width, as Sans's are, an arrow was as short as a + and read as one more operator. Lengths are in Sans's
ARROW, LONG = 1.56, 2.35


def arrow(name, cp, k=ARROW, double=False, left=False, right=True, bar=False):
    @sign(name, cp) if cp else _sans(name)
    def draw(g, p):
        _, t, w, h, _ = arrow_geometry(p, double)
        shaft(g, p, 0, w * k, double, left, right)
        if bar:
            cy = M(p)[1]
            g.line((t / 2, cy - h * 0.95), (t / 2, cy + h * 0.95), w=t)
        side(g, GL.ARROW_SB)


arrow('arrowright', None)  # ↔ is made of these two (symbols.composites)
arrow('arrowleft', None, left=True, right=False)
arrow('arrowdblright', 0x21D2, double=True)
arrow('arrowdblleft', 0x21D0, double=True, left=True, right=False)
arrow('arrowdblboth', 0x21D4, double=True, left=True)
arrow('uni21A6', 0x21A6, bar=True)
arrow('uni27F5', 0x27F5, LONG, left=True, right=False)
arrow('uni27F6', 0x27F6, LONG)
arrow('uni27F8', 0x27F8, LONG, double=True, left=True, right=False)
arrow('uni27F9', 0x27F9, LONG, double=True)
arrow('uni27FA', 0x27FA, LONG, double=True, left=True)


sign('uni2196', 0x2196)(mirror_ne(False))
sign('uni2198', 0x2198)(mirror_ne(True))


def _harpoon_length(p):  # as long as →, whose flat tip stands out past its arms
    _, t, w, _, _ = arrow_geometry(p)
    return w * ARROW + t * 0.71


def _harpoons(g, p, x0, x1, left=True, right=True):
    cy, t, w, h, _ = arrow_geometry(p)
    t *= 0.95 - 0.15 * p.heavy
    d = t / 2 + 48 - 8 * p.heavy
    for s, on in ((1, right), (-1, left)):
        y = cy + s * d
        g.line((x0, y), (x1, y), w=t)
        if on:
            tip = (x1, y - s * t / 2) if s > 0 else (x0, y - s * t / 2)
            # half a head: a slanted bar cut flat on the shaft's far edge
            q = h * 0.86
            up, run = s * (q + t / 2), -s * (q + t / 2)
            e = s * t * 1.3
            _poly(g, [tip, (tip[0] + run, tip[1] + up), (tip[0] + run - e * 0.55, tip[1] + up - s * t * 0.72), (tip[0] - e * 1.25, tip[1])])


@sign('uni21CC', 0x21CC)
def _equilibrium(g, p):
    _harpoons(g, p, 0, _harpoon_length(p))
    side(g, GL.ARROW_SB)


# The parts long arrows are made of. Each is drawn from x = 0 with no white at its ends.
PART = 420
for name, kw in (('arrow', dict(double=False)), ('arrowdbl', dict(double=True))):
    for part, ends in (('left', dict(left=True)), ('ext', {}), ('right', dict(right=True))):
        def _part(g, p, kw=kw, ends=ends):
            shaft(g, p, _tip_out(p, kw['double']) if 'left' in ends else 0, PART - (_tip_out(p, kw['double']) if 'right' in ends else 0), **kw, **ends)
        sign(f'{name}.{part}', fixed=lambda p: PART)(_part)


def _tip_out(p, double):
    return arrow_geometry(p, double)[1] * 0.355  # how far the flat tip stands out past the arms' middle


@sign('arrow.bar', fixed=lambda p: PART)
def _mapsto_tail(g, p):
    cy, t, _, h, _ = arrow_geometry(p)
    shaft(g, p, 0, PART, False)
    g.line((t / 2, cy - h * 0.95), (t / 2, cy + h * 0.95), w=t)


for part, ends in (('left', dict(right=False)), ('ext', dict(left=False, right=False)), ('right', dict(left=False))):
    sign(f'harpoon.{part}', fixed=lambda p: PART)(lambda g, p, ends=ends: _harpoons(g, p, 0, PART, **ends))


# ---------------------------------------------------------------------------------------------
# fences
# ---------------------------------------------------------------------------------------------

CUTS = (1250, 1750, 2350, 3000)  # the heights of the cuts of ( ⟨ √, at every weight; longer ones are assembled


INNER = 0.4


def _fence(p):
    """(pen, bottom, top, left sidebearing, right sidebearing) as Sans's brackets have them. The right one is for cuts, which stand before
    matrices and fractions: wider than in text."""
    y0, y1 = GL._bracket_y(p)
    sb = GL._bracket_sb(p, 1.0, 0.45, False)
    return p.V * (0.92 + 0.08 * p.heavy), y0, y1, sb[0] * p.S, sb[1] * p.S


def _flipped(draw, flip):
    """`draw` opens to the right and is drawn from its origin; its closing partner is the mirror of the whole advance."""
    def both(g, p):
        adv = draw(g, p)
        if flip:
            g.strokes[:] = [s.transformed(lambda q: (adv - q[0], q[1])) for s in g.strokes]
            g.raw[:] = [orient(transform_contour(c, lambda q: (adv - q[0], q[1])), outer=True) for c in g.raw]
        both.adv[id(p)] = adv
    both.adv = {}
    return both


def fence(stem, draw, *pairs):
    """Register `draw` and its mirror. It returns the advance it is drawn on."""
    for (name, cp), flip in zip(pairs, (False, True)):
        fn = _flipped(draw, flip)
        sign(name + stem, *([cp] if cp and not stem else []), fixed=lambda p, fn=fn: fn.adv[id(p)])(fn)


PAREN = (('parenleft', None), ('parenright', None))
ANGLE = (('uni27E8', 0x27E8), ('uni27E9', 0x27E9))
CEIL = (('uni2308', 0x2308), ('uni2309', 0x2309))
FLOOR = (('uni230A', 0x230A), ('uni230B', 0x230B))
SQUARE = (('bracketleft', None), ('bracketright', None))
BRACE = (('braceleft', None), ('braceright', None))


def _paren_cut(h):
    def draw(g, p):
        t, _, _, l, r = _fence(p)
        r += INNER * p.S
        cy = M(p)[1]
        bow = 123 + (h - 908) * 0.05
        rx, ry = bow / (1 - math.cos(math.radians(58))), h / (2 * math.sin(math.radians(58)))
        g.strokes.append(Stroke(g.arc(l + t / 2 + rx, cy, rx, ry, 122, 238, k=0.56), caps=('h', 'h'), pen=(t, max(p.H, t * 0.8)), ws=1.0))
        return l + t / 2 + bow + t / 2 + r
    return draw


for i, h in enumerate(CUTS[:3], 1):
    fence(f'.v{i}', _paren_cut(h), *PAREN)

HOOK, EXT = 900, 900  # the heights of an end part and of an extender


def _paren_part(part):
    def draw(g, p):
        t, _, _, l, r = _fence(p)
        r += INNER * p.S
        bow = 123 + (CUTS[2] - 908) * 0.05
        x = l + t / 2
        if part == 'ext':
            g.line((x, 0), (x, EXT), w=t)
        else:
            s = HOOK * 0.8
            n = len(g.strokes)
            g.stroke([L((x, 0), (x, HOOK - s)), ('C', (x, HOOK - s), (x, HOOK - s * 0.5), (x + bow * 0.42, HOOK - s * 0.2), (x + bow, HOOK))], pen=(t, max(p.H, t * 0.8)), caps=('b', 'h'))
            if part == 'bot':
                turned(g, lambda q: (q[0], HOOK - q[1]), n)
        return l + t / 2 + bow + t / 2 + r
    return draw


for part in ('top', 'ext', 'bot'):
    fence(f'.{part}', _paren_part(part), *PAREN)


def _angle_cut(h):
    def draw(g, p):
        t, y0, y1, l, r = _fence(p)
        t *= 0.84 - 0.06 * p.heavy
        cy = (y0 + y1) / 2 if h is None else M(p)[1]
        half = ((y1 - y0) if h is None else h) / 2
        w = 150 + half * 0.1 + t * 0.35
        x = l + t * 0.5
        tip, a, b = (x, cy), (x + w, cy + half), (x + w, cy - half)
        g.line(a, tip, w=t, caps=('h', 'b')).line(tip, b, w=t, caps=('b', 'h'))
        GL._tip(g, p, tip, (a, b), (-1, 0), t)
        return x + w + t * 0.55 + r
    return draw


fence('', _angle_cut(None), *ANGLE)
for i, h in enumerate(CUTS, 1):
    fence(f'.v{i}', _angle_cut(h), *ANGLE)


def _square_sizes(p):
    t, y0, y1, l, _ = _fence(p)
    return p.V, p.H, y0, y1, l, GL._bracket_sb(p, 1.0, 0.55, False)[1] * p.S, 120 + p.V * 0.8  # as glyphs._bracket


def _square_cut(top, bottom):
    """⌈ and ⌊: [ with one of its feet."""
    def draw(g, p):
        V, H, y0, y1, l, r, w = _square_sizes(p)
        g.line((l + V / 2, y0), (l + V / 2, y1), w=V)
        g.hbar(l + V / 2, l + w, (y1 - H) if top else y0, h=H)
        return l + w + r
    return draw


fence('', _square_cut(True, False), *CEIL)
fence('', _square_cut(False, True), *FLOOR)


def _square_part(part):
    def draw(g, p):
        V, H, _, _, l, r, w = _square_sizes(p)
        r += INNER * p.S
        g.line((l + V / 2, 0), (l + V / 2, EXT), w=V)
        if part == 'top':
            g.hbar(l + V / 2, l + w, EXT - H, h=H)
        elif part == 'bot':
            g.hbar(l + V / 2, l + w, 0, h=H)
        return l + w + r
    return draw


for part in ('top', 'ext', 'bot'):
    fence(f'.{part}', _square_part(part), *SQUARE)


BRACE_END, BRACE_MID = 400, 560


def _brace_part(part):
    def draw(g, p):  # the curls of glyphs._brace, which stands on its own pen and radius
        V, H = p.V, p.H * (1 + 2 * GL.BRACE_BLACK * p.heavy)
        l, r_ = (k * p.S for k in GL._bracket_sb(p, 0.8, 0.6 + INNER, False))
        ws = 0.9 + GL.BRACE_BLACK * p.heavy
        r = 110 + V * 0.3
        x = l + r  # the stem's middle; the cusp reaches to l
        kw = dict(ws=ws, pen=(V, H))
        if part == 'ext':
            g.line((x, 0), (x, EXT), **kw)
        elif part == 'mid':
            c = BRACE_MID / 2
            g.stroke(g.arc(l, c + r, r, r, -90, 0) + [L((x, c + r), (x, BRACE_MID))], **kw)
            g.stroke(g.arc(l, c - r, r, r, 90, 0) + [L((x, c - r), (x, 0))], **kw)
        else:
            y = BRACE_END - H / 2 * ws
            n = len(g.strokes)
            g.stroke(g.arc(x + r, y - r, r, r, 90, 180) + [L((x, y - r), (x, 0))], **kw)
            if part == 'bot':
                turned(g, lambda q: (q[0], BRACE_END - q[1]), n)
        return l + 2 * r + r_
    return draw


for part in ('top', 'ext', 'mid', 'bot'):
    fence(f'.{part}', _brace_part(part), *BRACE)


def _bar_adv(p):
    return p.V * 0.9 + 2 * (GL.BAR_SB + GL.BAR_OPEN * p.heavy) * p.S  # glyphs._bar


def _bar_pitch(p):
    return p.V * 0.9 + 100 - 10 * p.heavy


@sign('bar.ext', fixed=_bar_adv)
def _bar_ext(g, p):
    g.line((_bar_adv(p) / 2, 0), (_bar_adv(p) / 2, EXT), w=p.V * 0.9)


def _norm(y0, y1):
    def draw(g, p):
        x = (_bar_adv(p) - p.V * 0.9) / 2 + p.V * 0.45
        for dx in (0, _bar_pitch(p)):
            g.line((x + dx, y0(p)), (x + dx, y1(p)), w=p.V * 0.9)
    return draw


sign('uni2016', 0x2016, fixed=lambda p: _bar_adv(p) + _bar_pitch(p))(_norm(lambda p: p.desc, lambda p: p.asc + 30))
sign('uni2016.ext', fixed=lambda p: _bar_adv(p) + _bar_pitch(p))(_norm(lambda p: 0, lambda p: EXT))


# ---------------------------------------------------------------------------------------------
# roots
# ---------------------------------------------------------------------------------------------

ROOT_SB = 0.3
SEAM = 28  # the bar's first units, drawn under the browser's: Chromium starts its own up to a pixel late


def _lap(t):
    """How much of the browser's bar the sign draws itself: the arm's whole width, or Black's would stand out past the end of its own bar."""
    return t * 0.62 + 10


def _root_width(p, h):
    return M(p)[0] * (1.02 + 0.1 * p.heavy) * (1 if h is None else 1 + (h - 740) * 0.00018)


def _root_shape(h):
    """√ with its top at the top of the bar, the bar's own pen at its end and no white behind it: the browser draws on from there."""
    def draw(g, p):
        cy, t = M(p)[1:]
        down = (t + p.V * 0.95) / 2
        top = p.cap * 1.06 if h is None else cy + h / 2
        bot = 0 if h is None else cy - h / 2
        H, w = top - bot, _root_width(p, h)
        y = min(H * 0.55, 330 + H * 0.14)
        pts = [(0, bot + y - t * 0.55), (w * (0.14 + 0.03 * p.heavy), bot + y), (w * (0.42 + 0.03 * p.heavy), bot), (w - _lap(t), top - t / 2), (w + SEAM, top - t / 2)]
        upper, lower = _outline(pts, (t, down, t, t))
        a, v, b = lower[1:4]
        foot = [(v[0] + (q[0] - v[0]) * (bot - v[1]) / (q[1] - v[1]), bot) for q in (a, b)]
        pts = upper + (lower[:2] + foot + lower[3:])[::-1]
        x = ROOT_SB * p.S - min(q[0] for q in pts)
        _poly(g, [(q[0] + x, q[1]) for q in pts])
        draw.adv[id(p)] = w + x
        g.ht = 'c'
    draw.adv = {}
    return draw


for i, h in enumerate((None, *CUTS)):
    fn = _root_shape(h)
    sign(f'radical.v{i}' if i else 'radical', *(() if i else (0x221A,)), fixed=lambda p, fn=fn: fn.adv[id(p)])(fn)

ROOT_FOOT = 1300


def _root_adv(p):  # of the assembled root's parts
    return ROOT_SB * p.S + 30 * p.heavy + _root_width(p, CUTS[-1])


@sign('radical.bot', fixed=_root_adv)
def _root_foot(g, p):
    t = M(p)[2]
    down = (t + p.V * 0.95) / 2
    w, x0, y = _root_adv(p), ROOT_SB * p.S + 30 * p.heavy, 620
    x = w - t / 2
    upper, lower = _outline([(x0, y - t * 0.55), (x0 + w * 0.14, y), (x - down * 0.55, 0)], (t, down))
    for edge in (upper, lower):  # both sides end on the baseline
        a, v = edge[1:3]
        edge[2:] = [(v[0] + (a[0] - v[0]) * (0 - v[1]) / (a[1] - v[1]), 0)]
    _poly(g, upper + lower[::-1])
    g.line((x, 0), (x, ROOT_FOOT), w=t)


@sign('radical.ext', fixed=_root_adv)
def _root_ext(g, p):
    t = M(p)[2]
    g.line((_root_adv(p) - t / 2, 0), (_root_adv(p) - t / 2, EXT), w=t)


@sign('radical.top', fixed=_root_adv)
def _root_top(g, p):
    _root_ext(g, p)
    t, w = M(p)[2], _root_adv(p)
    g.hbar(w - t / 2, w + SEAM, EXT - t, h=t)


# ---------------------------------------------------------------------------------------------
# large operators: a cut for running text and one for displays
# ---------------------------------------------------------------------------------------------

BIG = {'text': 960, 'display': 1400}
INTEGRAL = {'text': 1120, 'display': 1960}


def _big_pen(p, size):
    k = (0.94 if size == 'text' else 1.06) * (1 - 0.06 * p.heavy)
    return p.V * k, p.H * k


def _letter_operator(fn, size, width, flip=False):
    """Sans's Σ and Π as operators: drawn at the operator's height with a letter's pen, and centred on the axis."""
    def draw(g, p):
        q, h = copy.copy(p), BIG[size]
        k = h / p.cap * width
        q.V, q.H = _big_pen(p, size)
        q.cap = h
        q.cH, q.cHd = p.cH * k, p.cHd * k
        g.p = q
        fn(g, q)
        g.p = p
        cy = M(p)[1]
        f = (lambda c: (c[0], cy + h / 2 - c[1])) if flip else (lambda c: (c[0], c[1] + cy - h / 2))
        for s in g.strokes:
            s.pen = s.pen or (q.V, q.H)
        turned(g, f)
        g.raw = [orient(transform_contour(c, f), outer=True) for c in g.raw]
        g.sb, g.ht = (0.7, 0.7), 'x'
    return draw


def _big_cup(size, down):
    def draw(g, p):
        h = BIG[size]
        _cup(g, p, h * 0.86, h, _big_pen(p, size)[0], M(p)[1], down)
        side(g, 0.9)
    return draw


def _big_wedge(size, down):
    def draw(g, p):
        h = BIG[size]
        w, t = h * (0.84 + 0.04 * p.heavy), _big_pen(p, size)[0]
        half = w / 2 - t * 0.45
        _wedge(g, p, w, h, t, M(p)[1], down, inset=half / math.hypot(half, h) / 2)  # its tip as high as ⋃'s ends
        side(g, 0.5)
    return draw


def _big_square_cup(size):
    def draw(g, p):
        h, cy, t = BIG[size], M(p)[1], _big_pen(p, size)[0]
        w = h * 0.84
        for x in (t / 2, w - t / 2):
            g.line((x, cy - h / 2), (x, cy + h / 2), w=t)
        g.hbar(0, w, cy - h / 2, h=t)
        side(g, 0.9)
    return draw


def _big_multiset_union(size):
    def draw(g, p):
        h, cy = BIG[size], M(p)[1]
        t = _big_pen(p, size)[0] * (1 - 0.14 * p.heavy)
        w = h * (0.86 + 0.06 * p.heavy)
        _cup(g, p, w, h, t, cy)
        c, r = cy + h * 0.06, w * 0.22
        g.line((w / 2 - r, c), (w / 2 + r, c), w=t * 0.92).line((w / 2, c - r), (w / 2, c + r), w=t * 0.92)
        side(g, 0.9)
    return draw


def _big_circled(size, inner):
    def draw(g, p):  # a round or a cross in a ring has more strokes than ⋃ in the same room
        d = BIG[size]
        t = _big_pen(p, size)[0] * (0.96 - 0.22 * p.heavy)
        _circle(g, M(p)[1], d, t, inner, d * p.dot / 675)
        side(g, 0.6)
    return draw


def _integral(size, ring=False):
    def draw(g, p):
        h, cy = INTEGRAL[size], M(p)[1]
        V, H = _big_pen(p, size)
        r = h * 0.15 + V * 0.25
        x = r + V * 0.5
        lean, ry = 0.13, r * 1.15
        top, bot = cy + h / 2 - H / 2, cy - h / 2 + H / 2
        g.stroke(g.arc(x + r, top - ry, r, ry, 52, 180, 0.57) + [L((x, top - ry), (x, bot + ry))] + g.arc(x - r, bot + ry, r, ry, 0, -128, 0.57), pen=(V, H), cut='n')
        turned(g, lambda q: (q[0] + (q[1] - cy) * lean, q[1]))
        if ring:
            d = h * (0.2 if size == 'display' else 0.25) + V
            t = V * (0.7 - 0.1 * p.heavy)
            g.oval(x - d / 2, cy - d / 2, x + d / 2, cy + d / 2, V=t, H=t, k=0.5523)
        g.sb = (0.5, 0.2)
    return draw


LETTERS = {cp: name for name, (cps, _) in GL.GLYPHS.items() for cp in cps} | ALIAS | {0x3C6: 'uni03C6.open'}
for size, stem in (('text', ''), ('display', '.v1')):
    cp = lambda c: () if stem else (c,)  # noqa: B023,E731
    sigma, pi = (GL.GLYPHS[LETTERS[c]][1].plain for c in (0x3A3, 0x3A0))  # not the capitals' pen: the operators have their own
    sign('summation' + stem, *cp(0x2211))(_letter_operator(sigma, size, 0.94))
    sign('product' + stem, *cp(0x220F))(_letter_operator(pi, size, 0.92))
    sign('uni2210' + stem, *cp(0x2210))(_letter_operator(pi, size, 0.92, flip=True))
    sign('uni22C3' + stem, *cp(0x22C3))(_big_cup(size, False))
    sign('uni22C2' + stem, *cp(0x22C2))(_big_cup(size, True))
    sign('uni22C0' + stem, *cp(0x22C0))(_big_wedge(size, False))
    sign('uni22C1' + stem, *cp(0x22C1))(_big_wedge(size, True))
    sign('uni2A06' + stem, *cp(0x2A06))(_big_square_cup(size))
    sign('uni2A04' + stem, *cp(0x2A04))(_big_multiset_union(size))
    for c, inner in ((0x2A00, '.'), (0x2A01, '+'), (0x2A02, 'x')):
        sign(f'uni{c:04X}{stem}', *cp(c))(_big_circled(size, inner))
    sign('integral' + stem, *cp(0x222B))(_integral(size))
    sign('contourintegral' + stem, *cp(0x222E))(_integral(size, ring=True))


# ---------------------------------------------------------------------------------------------
# accents and braces that grow sideways
# ---------------------------------------------------------------------------------------------

WIDE = (480, 760, 1120, 1700)


def _wide_hat(w):
    def draw(g, p):
        t = light(p, 0.34) * 0.95
        h = 120 + w * 0.06
        y = p.xh + 70  # clear of the x-height, from which accents are raised
        tip, a, b = (w / 2, y + h), (0, y), (w, y)
        g.line(a, tip, w=t, caps=('h', 'b')).line(tip, b, w=t, caps=('b', 'h'))
        GL._tip(g, p, tip, (a, b), (0, 1), t)
    return draw


def _wide_tilde(w):
    def draw(g, p):
        t = light(p, 0.34) * 0.95
        a, y = 42 + w * 0.02, p.xh + 130
        g.stroke([('C', (0, y - a), (w * 0.22, y + a * 2.6), (w * 0.78, y - a * 2.6), (w, y + a))], w=t)
    return draw


for i, w in enumerate(WIDE, 1):
    sign(f'asciicircum.v{i}', fixed=lambda p, w=w: w)(_wide_hat(w))
    sign(f'asciitilde.v{i}', fixed=lambda p, w=w: w)(_wide_tilde(w))


@sign('overline', 0x203E, fixed=lambda p: 500)
def _overline(g, p):
    t = M(p)[2]
    g.hbar(0, 500, p.xh + 110, h=t)


CURL = 420  # the width of a part of ⏞


def _over_part(part, under):
    def draw(g, p):
        t = light(p, 0.28)
        r = 92 + t * 0.35
        y0 = p.asc + 40  # the foot of its ends
        y = y0 + r
        x1 = CURL
        if part == 'ext':
            g.line((0, y), (x1, y), w=t)
        elif part == 'mid':
            c = CURL / 2
            g.stroke([L((0, y), (c - r, y))] + g.arc(c - r, y + r, r, r, -90, 0), w=t)
            g.stroke([L((x1, y), (c + r, y))] + g.arc(c + r, y + r, r, r, 270, 180), w=t)
        else:
            n = len(g.strokes)
            g.stroke(g.arc(t / 2 + r, y - r, r, r, 180, 90) + [L((t / 2 + r, y), (x1, y))], w=t)
            if part == 'right':
                turned(g, lambda q: (x1 - q[0], q[1]), n)
        if under:
            turned(g, lambda q: (q[0], p.desc - 40 - (q[1] - y0)))
    return draw


def _over_whole(under):
    def draw(g, p):  # shorter than the parts together: for one or two letters
        t, w = light(p, 0.28), 640
        r, y0 = 92 + t * 0.35, p.asc + 40
        y, c = y0 + r, w / 2
        for f in (lambda q: q, lambda q: (w - q[0], q[1])):
            n = len(g.strokes)
            g.stroke(g.arc(t / 2 + r, y - r, r, r, 180, 90) + [L((t / 2 + r, y), (c - r, y))] + g.arc(c - r, y + r, r, r, -90, 0), w=t)
            turned(g, f, n)
        if under:
            turned(g, lambda q: (q[0], p.desc - 40 - (q[1] - y0)))
    return draw


for name, cp, under in (('uni23DE', 0x23DE, False), ('uni23DF', 0x23DF, True)):
    sign(name, cp, fixed=lambda p: 640)(_over_whole(under))
    for part in ('left', 'ext', 'mid', 'right'):
        sign(f'{name}.{part}', fixed=lambda p: CURL)(_over_part(part, under))


# ---------------------------------------------------------------------------------------------
# math italic letters: Sans Italic's, standing in the upright font at their own code points
# ---------------------------------------------------------------------------------------------

ITALIC = {}  # math code point -> the letter's own
ITALIC |= {0x1D434 + i: 0x41 + i for i in range(26)}
ITALIC |= {0x1D44E + i: 0x61 + i for i in range(26) if i != 7}
ITALIC[0x210E] = 0x68  # ℎ has stood here since before the others were added
ITALIC |= {0x1D6A4: 0x131, 0x1D6A5: 0x237}
ITALIC |= {0x1D6E2 + i: cp for i, cp in enumerate([*range(0x391, 0x3A2), 0x398, *range(0x3A3, 0x3AA), 0x2207])}
ITALIC |= {0x1D6FC + i: cp for i, cp in enumerate([*range(0x3B1, 0x3CA), 0x2202, 0x3F5, 0x3D1, 0x3BA, 0x3D5, 0x3F1, 0x3D6])}
del ITALIC[0x1D6F3], ITALIC[0x1D718]  # ϴ and ϰ are not drawn: a Θ and a κ in their place would be other letters
# the least white a letter keeps at its sides, in sidebearings. In a formula each letter is a box of its own, and no browser adds an italic
# correction behind it: f) and V_i would touch where running text kerns
ROOM = (0.3, 0.45)
ROOM_MIN = 12  # units: Black's sidebearings are small


_masters = {}


def italic_master(p):
    key = p.wght, p.opsz
    if key not in _masters:
        _masters[key] = family.draw_master(P(p.wght, p.opsz, italic=True), only=ITALIC_NAMES)
    return _masters[key]


def _italic(name, *more):
    """`more`: (glyph, (o) -> where it stands on the upright letter), as build.add_composites puts i, j and δ together."""
    def draw(g, p):
        o = italic_master(p)
        contours = list(o.contours[name])
        slant = o.p.slant
        for part, at in more:
            dx, dy = at(o)
            contours += [transform_contour(c, lambda q: (q[0] + dx + dy * slant, q[1] + dy)) for c in o.contours[part]]
        boxes = [contour_bounds(c) for c in contours]
        x0, x1 = min(b[0] for b in boxes), max(b[2] for b in boxes)
        l, r = (max(k * p.S, ROOM_MIN) for k in ROOM)
        left = max(0.0, l - x0)
        g.raw = [transform_contour(c, lambda q: (q[0] + left, q[1])) for c in contours]
        draw.adv[id(p)] = max(o.adv[name] + left, x1 + left + r)
        ax, ay = o.anchors[name]['top']  # where an accent goes: over the top of the slanted letter
        g.anchors['top_x'] = ax + left + (ay - o.p.xh / 2) * slant
    draw.adv = {}
    return draw


def _dot_over(name):
    def at(o):
        x, y = o.anchors[name]['top']
        return x, y - GL.lift_dots(o.p)
    return 'dotaccentcomb', at


BUILT = {
    0x69: ('dotlessi', _dot_over('dotlessi')),
    0x6A: ('dotlessj', _dot_over('dotlessj')),
    0x3B4: ('o', ('deltaneck', lambda o: (o.bounds['o'][0] - o.anchors['deltaneck']['mk_bowl'][0], 0))),
}
GL.ORDER.remove('uni03C6.open')  # only its italic is in the font
ITALIC_NAMES = sorted({LETTERS[base] for base in ITALIC.values() if base not in BUILT} | {'dotlessi', 'dotlessj', 'dotaccentcomb', 'deltaneck', 'o'})
for cp, base in sorted(ITALIC.items()):
    fn = _italic(*BUILT[base]) if base in BUILT else _italic(LETTERS[base])
    sign(f'u{cp:04X}' if cp > 0xFFFF else f'uni{cp:04X}', cp, fixed=lambda p, fn=fn: fn.adv[id(p)])(fn)


@sign('uni210F', 0x210F, fixed=lambda p: _h.adv[id(p)])
def _hbar(g, p):
    _h(g, p)
    o = italic_master(p)
    t, y = p.H * (0.78 - 0.1 * p.heavy), p.cap * 0.87
    x = min(contour_bounds(c)[0] for c in g.raw) + p.V / 2 + y * o.p.slant  # the stem's middle
    g.hbar(x - p.nw * 0.25, x + p.nw * 0.36, y - t / 2, h=t)


_h = _italic('h')


# ---------------------------------------------------------------------------------------------
# round 29: orders, lattices, boxes, categories and semantics
# ---------------------------------------------------------------------------------------------


def _square_subset(flip=False, under=False):
    """⊏ ⊐ ⊑ ⊒: ⊂ with corners."""
    def draw(g, p):
        w, cy, _ = M(p)
        t = light(p, 0.3 if under else 0.15)
        h, y, yb = _over_bar(p, t) if under else (w * 0.84, cy, 0)
        n = len(g.strokes)
        g.line((t / 2, y - h / 2), (t / 2, y + h / 2), w=t)
        g.hbar(0, w * 0.96, y + h / 2 - t, h=t).hbar(0, w * 0.96, y - h / 2, h=t)
        if flip:
            turned(g, lambda q: (w - q[0], q[1]), n)
        if under:
            g.hbar(0, w, yb - t / 2, h=t)
        g.tab = True
    return draw


for name, cp, kw in (('uni228F', 0x228F, {}), ('uni2290', 0x2290, dict(flip=True)), ('uni2291', 0x2291, dict(under=True)), ('uni2292', 0x2292, dict(flip=True, under=True))):
    sign(name, cp)(_square_subset(**kw))


def _square_cup(down):
    """⊔ ⊓, as tall as ∪ ∩."""
    def draw(g, p):
        w, cy, t = M(p)
        t = light(p, 0.1)
        W, h = w * 0.96, w * 1.08
        for x in (t / 2, W - t / 2):
            g.line((x, cy - h / 2), (x, cy + h / 2), w=t)
        g.hbar(0, W, cy + h / 2 - t if down else cy - h / 2, h=t)
        side(g, 0.7)
    return draw


sign('uni2294', 0x2294)(_square_cup(False))
sign('uni2293', 0x2293)(_square_cup(True))


@sign('uni228E', 0x228E)
def _multiset_union(g, p):
    w, cy, _ = M(p)
    t = light(p, 0.45)
    W, h = w * (1.06 + 0.1 * p.heavy), w * 1.1
    _cup(g, p, W, h, t, cy)
    c, r = cy + h * 0.1, W * 0.19
    g.line((W / 2 - r, c), (W / 2 + r, c), w=t * 0.9).line((W / 2, c - r), (W / 2, c + r), w=t * 0.9)
    side(g, 0.7)


def _boxed(inner):
    """⊞ ⊟ ⊠ ⊡: ⊕'s family in a square."""
    def draw(g, p):
        w, cy, t = M(p)
        t = light(p, 0.42)
        d = w * (1.06 + 0.08 * p.heavy)
        a, b, c = t / 2, d - t / 2, d / 2
        g.hbar(0, d, cy + c - t, h=t).hbar(0, d, cy - c, h=t)
        g.line((a, cy - c), (a, cy + c), w=t).line((b, cy - c), (b, cy + c), w=t)
        if inner == '.':
            e = max(p.dot * (1 - 0.15 * p.heavy), t * 1.5)
            g.dot(c, cy - e / 2, e)
        if inner in '+-':
            g.line((a, cy), (b, cy), w=t)
        if inner == '+':
            g.line((c, cy - c + a), (c, cy + c - a), w=t)
        if inner == 'x':
            q = c - a
            g.line((c - q, cy - q), (c + q, cy + q), w=t, caps=('b', 'b')).line((c - q, cy + q), (c + q, cy - q), w=t, caps=('b', 'b'))
        side(g, 0.6)
    return draw


for name, cp, inner in (('uni229E', 0x229E, '+'), ('uni229F', 0x229F, '-'), ('uni22A0', 0x22A0, 'x'), ('uni22A1', 0x22A1, '.')):
    sign(name, cp)(_boxed(inner))
sign('uni2298', 0x2298)(_circled('/'))


@sign('uni22A3', 0x22A3)
def _left_tack(g, p):
    _turnstile(1)(g, p)
    w = M(p)[0]
    turned(g, lambda q: (w - q[0], q[1]))


@sign('uni22A9', 0x22A9)
def _forces(g, p):
    w, cy, t = M(p)
    t = light(p, 0.25)
    h, d = w * 1.1, t + w * (0.17 + 0.04 * p.heavy)
    for x in (t / 2, t / 2 + d):
        g.line((x, cy - h / 2), (x, cy + h / 2), w=t)
    g.hbar(t / 2 + d, w * 1.08, cy - t / 2, h=t)
    side(g, 0.6)


@sign('uni2226', 0x2226)
def _not_parallel(g, p):
    _parallel(g, p)
    t = light(p, 0.15)
    c, cy, r = t + M(p)[0] * 0.12, M(p)[1], M(p)[0] * 0.44
    g.line((c - r, cy - r * 0.62), (c + r, cy + r * 0.62), w=t * 0.9, caps=('b', 'b'))
    side(g, 0.8)


def _under(g, p, kind, flip, pen):
    """The chevron's box and middle when a bar or a wave stands under it, and that bar or wave. Returns (height, middle)."""
    w, cy, _ = M(p)
    if not kind:
        return w * 0.86, cy
    h, y = w * 0.7, cy + w * 0.17 + pen * 0.2
    low = y - h / 2 - w * 0.15 - pen * 0.5
    if kind == 'bar':
        g.hbar(0, w, low - pen / 2, h=pen)
    elif kind == 'wave':
        a = w * 0.09
        g.stroke([('C', (0, low - a), (w * 0.2, low + a * 2.6), (w * 0.8, low - a * 2.6), (w, low + a))], w=pen)
    elif kind == 'slant':
        rise = h / 2
        g.line((w * 0.04, low + (0 if flip else rise)), (w * 0.96, low + (rise if flip else 0)), w=pen, caps=('b', 'b'))
    return h, y


def _precedes(flip=False, kind=''):
    """≺ ≼: < with arms that bend."""
    def draw(g, p):
        w, _, _ = M(p)
        t = light(p, 0.3 if kind else 0.15)
        h, y = _under(g, p, kind, flip, t)
        r, n = h / 2 - t * 0.35, len(g.strokes)
        for s in (1, -1):
            g.stroke([('C', (0, y - s * t * 0.12), (w * 0.46, y), (w * 0.8, y + s * r * 0.34), (w * 0.94, y + s * r))], w=t, caps=('b', 'b'))
        if flip:
            turned(g, lambda q: (w - q[0], q[1]), n)
        g.tab = True
    return draw


for name, cp, kw in (('uni227A', 0x227A, {}), ('uni227B', 0x227B, dict(flip=True)), ('uni227C', 0x227C, dict(kind='bar')), ('uni227D', 0x227D, dict(flip=True, kind='bar'))):
    sign(name, cp)(_precedes(**kw))


def _less_over(kind, flip=False):
    """≲ and ⩽: < over a wave, or over a bar that follows its lower arm."""
    def draw(g, p):
        w, _, _ = M(p)
        t = light(p, 0.3)
        h, y = _under(g, p, kind, flip, t)
        r = h / 2 - t * 0.3
        at = (lambda x: w - x) if flip else (lambda x: x)
        a, tip, b = (at(w * 0.96), y + r), (at(w * 0.04), y), (at(w * 0.96), y - r)
        g.line(a, tip, w=t, caps=('b', 'b')).line(tip, b, w=t, caps=('b', 'b'))
        GL._tip(g, p, tip, (a, b), (1 if flip else -1, 0), t)
        g.tab = True
    return draw


for name, cp, kind, flip in (('uni2272', 0x2272, 'wave', False), ('uni2273', 0x2273, 'wave', True), ('uni2A7D', 0x2A7D, 'slant', False), ('uni2A7E', 0x2A7E, 'slant', True)):
    sign(name, cp)(_less_over(kind, flip))


@sign('uni2250', 0x2250)
def _approaches(g, p):
    GL._equal(g, p)
    w, cy, t = M(p)
    g.dot(w / 2, cy + w * 0.29 + t, p.dot * 0.9)
    g.tab = True


@sign('uni2255', 0x2255)
def _assigned(g, p):
    _assign(g, p)
    w = max(b[2] for b in [contour_bounds(c) for c in [c for s in g.strokes for c in expand(s, p.V, p.H)] + g.raw])
    turned(g, lambda q: (w - q[0], q[1]))


def _ratio(columns):
    def draw(g, p):
        w, cy, t = M(p)
        d, gap = p.dot * 0.95, M(p)[0] * 0.17 + M(p)[2] / 2
        for i in range(columns):
            for s in (1, -1):
                g.dot(d / 2 + i * (d + w * 0.22), cy + s * (gap + t * 0.1) - d / 2, d)
        side(g, 1.2)
    return draw


sign('uni2236', 0x2236)(_ratio(1))
sign('uni2237', 0x2237)(_ratio(2))


def _diamond(k, pen):
    def draw(g, p):
        w, cy, _ = M(p)
        t = light(p, pen)
        r = w * k
        _ring_poly(g, [(r, cy + r), (2 * r, cy), (r, cy - r), (0, cy)], t)
        side(g, 0.7)
    return draw


sign('uni22C4', 0x22C4)(_diamond(0.38, 0.35))
sign('uni25C7', 0x25C7)(_diamond(0.62, 0.2))


@sign('uni22C6', 0x22C6)
def _star_operator(g, p):
    w, cy, _ = M(p)
    r = w * (0.36 + 0.06 * p.heavy)
    pts = [(r + (r if i % 2 == 0 else r * 0.42) * math.sin(math.pi * i / 5), cy + (r if i % 2 == 0 else r * 0.42) * math.cos(math.pi * i / 5)) for i in range(10)]
    _poly(g, pts)
    side(g, 0.9)


@sign('uni22C8', 0x22C8)
def _bowtie(g, p):
    w, cy, _ = M(p)
    t = light(p, 0.35)
    W, r = w * 1.2, w * 0.4
    for x in (t / 2, W - t / 2):
        g.line((x, cy - r), (x, cy + r), w=t)
    g.line((t / 2, cy - r + t * 0.5), (W - t / 2, cy + r - t * 0.5), w=t, caps=('v', 'v')).line((t / 2, cy + r - t * 0.5), (W - t / 2, cy - r + t * 0.5), w=t, caps=('v', 'v'))
    side(g, 0.6)


def _normal(flip):
    """⊲ ⊳: a normal subgroup."""
    def draw(g, p):
        w, cy, _ = M(p)
        t = light(p, 0.45)
        r, W = w * (0.48 + 0.06 * p.heavy), w * (0.96 + 0.1 * p.heavy)
        x = (lambda v: W - v) if flip else (lambda v: v)
        pts = [(x(0), cy), (x(W), cy + r), (x(W), cy - r)]
        _ring_poly(g, pts[::-1] if flip else pts, t)
        side(g, 0.6)
    return draw


sign('uni22B2', 0x22B2)(_normal(False))
sign('uni22B3', 0x22B3)(_normal(True))


def _lone_harpoon(s):
    """⇀ ⇁: one of ⇌'s, on the axis."""
    def draw(g, p):
        cy, t, w, h, _ = arrow_geometry(p)
        w = _harpoon_length(p)
        q = h * 0.86
        g.line((0, cy), (w, cy), w=t)
        up, run, e = s * (q + t / 2), -(q + t / 2), t * 1.3
        tip = (w, cy - s * t / 2)
        pts = [tip, (tip[0] + run, tip[1] + up), (tip[0] + run - e * 0.55, tip[1] + up - s * t * 0.72), (tip[0] - e * 1.25, tip[1])]
        _poly(g, pts if s > 0 else pts[::-1])
        side(g, GL.ARROW_SB)
    return draw


sign('uni21C0', 0x21C0)(_lone_harpoon(1))
sign('uni21C1', 0x21C1)(_lone_harpoon(-1))
arrow('uni27F7', 0x27F7, LONG, left=True)


def _mirrored(g, w):
    f = lambda q: (w - q[0], q[1])  # noqa: E731
    turned(g, f)
    g.raw = [orient(transform_contour(c, f), outer=True) for c in g.raw]


def _hooked(left):
    """↪ ↩: an arrow whose tail turns back over itself."""
    def draw(g, p):
        cy, t, w, h, _ = arrow_geometry(p)
        w *= ARROW
        r = h * (0.36 + 0.08 * p.heavy)
        x0 = r + t / 2
        shaft(g, p, x0, w, False, False, True)
        g.stroke([L((x0 + r * 0.35, cy + 2 * r), (x0, cy + 2 * r))] + g.arc(x0, cy + r, r, r, 90, 270, 0.5523) + [L((x0, cy), (x0 + t, cy))], w=t)
        if left:
            _mirrored(g, w)
        side(g, GL.ARROW_SB)
    return draw


sign('uni21AA', 0x21AA)(_hooked(False))
sign('uni21A9', 0x21A9)(_hooked(True))


@sign('uni21CB', 0x21CB)
def _equilibrium_left(g, p):
    _equilibrium(g, p)
    _mirrored(g, _harpoon_length(p))


def _double_bracket(flip):
    def draw(g, p):
        V, H, y0, y1, l, r, w = _square_sizes(p)
        V *= 1 - 0.3 * p.heavy
        d = V + 46 + 14 * p.heavy
        W = w + d * 0.8
        x = (lambda v: W - v) if flip else (lambda v: v)
        for v in (V / 2, V / 2 + d):
            g.line((x(v), y0), (x(v), y1), w=V)
        for y in (y1 - H, y0):
            g.hbar(min(x(V / 2), x(W)), max(x(V / 2), x(W)), y, h=H)
        g.sb = (0.55, 1.0) if flip else (1.0, 0.55)
    return draw


sign('uni27E6', 0x27E6)(_double_bracket(False))
sign('uni27E7', 0x27E7)(_double_bracket(True))


# ---------------------------------------------------------------------------------------------
# what repeats a drawing
# ---------------------------------------------------------------------------------------------

ALIASES = {0x223C: 'asciitilde', 0x22C5: 'periodcentered', 0x2061: 'invisible', 0x2062: 'invisible', 0x2063: 'invisible', 0x2064: 'invisible', 0xFE0E: 'invisible'}


@sign('invisible')
def _invisible(g, p):
    g.adv_fixed = 0


def composites(o, comp):
    p = o.p
    for cp, name in ALIASES.items():
        o.cmap[cp] = name
    # ∬ ∭: integrals standing closer than two in a row would
    for cut in ('', '.v1'):
        step = o.adv['integral' + cut] * (0.56 if cut else 0.6) + p.V * 0.25
        for n, cp, k in (('uni222C', 0x222C, 2), ('uni222D', 0x222D, 3)):
            comp(n + cut, [('integral' + cut, i * step, 0, 1) for i in range(k)], o.adv['integral' + cut] + (k - 1) * step, None if cut else cp)
    for n, cp, fig in (('uni221B', 0x221B, 'three'), ('uni221C', 0x221C, 'four')):
        # the degree stands over the tick, as far left of the arm as the root has room
        k, b = 0.82, o.bounds[fig + '.sups']
        x = max(0.0, k * b[2] - o.adv['radical'] * (0.36 - 0.04 * p.heavy))
        comp(n, [('radical', x, 0, 1), (fig + '.sups', p.S * 0.1, p.cap * 0.18, k)], o.adv['radical'] + x, cp)
    a = o.bounds['asterisk']
    comp('uni2217', [('asterisk', 0, M(p)[1] - (a[1] + a[3]) / 2, 1)], o.adv['asterisk'], 0x2217)
    gap = o.adv['second'] - o.adv['minute']
    comp('uni2034', [('minute', i * gap, 0, 1) for i in range(3)], o.adv['second'] + gap, 0x2034)
    comp('uni2199', turned_ne(o), o.adv['uni2197'], 0x2199)
