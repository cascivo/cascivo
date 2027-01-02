"""Round 25: signs that came one short of a set (↗ without ↖ ↘ ↙, ⅛ without ⅜ ⅝ ⅞, ¹²³ without ⁺ ⁻ ⁿ), ⇒ ⇐ ⇔, and the shapes lists and
legends use. In every text family; the web takes them from the Symbols file (build.SYMBOLS).

Cascivo Math draws its arrows and superiors with the functions here, so a formula's ⇒ is the text's ⇒.
"""

import math

import family
import glyphs as GL
import symbols
from geom import arc, orient, transform_contour
from params import P

# Every character the round added to a text family (Sans's own ₪ √ and its maths signs, ↕ and Mono's share aside), for the tests and for
# the static web file, which keeps the size it had.
SIGNS = frozenset([*range(0x207A, 0x2080), *range(0x208A, 0x208F), *range(0x2155, 0x215B), *range(0x215C, 0x215F), 0x2195, 0x2196, 0x2198, 0x2199,
                   0x21D0, 0x21D2, 0x21D4, 0x25A0, 0x25A1, 0x25B6, 0x25C0, 0x25C6, 0x25CB, 0x25CF, 0x2606])
SANS_SIGNS = frozenset([0x20AA, 0x2202, 0x2206, 0x220F, 0x2215, 0x2219, 0x221A])
LETTERS = frozenset([*range(0x1CD, 0x1DD), *range(0x1DE, 0x1E2), *range(0x1E6, 0x1EE), 0x1F4, 0x1F5, 0x1F8, 0x1F9, *range(0x226, 0x234), 0x32E, 0x331,
                     *range(0x1E02, 0x1E12), *range(0x1E14, 0x1E18), *range(0x1E1C, 0x1E2C), *range(0x1E2E, 0x1E3C), *range(0x1E3E, 0x1E4A),
                     *range(0x1E4C, 0x1E70), *range(0x1E78, 0x1E80), *range(0x1E86, 0x1E9A)])

MONO = family.NAME == 'mono'  # draws its own ⇒ ⇐ and shapes, for the cell
ON = not family.EXTENDS  # Math has its arrows from its own draw.py
MATH_OWN = {0x25A1, 0x2202, 0x220F, 0x2219} if family.EXTENDS else frozenset()  # and these signs; the rest of Sans's are in its desktop file

# ---------------------------------------------------------------------------------------------
# arrows
# ---------------------------------------------------------------------------------------------


def arrow_geometry(p, double=False):
    cy, t, w, h = GL._arrow_size(p)
    if not double:
        return cy, t, w, h, 0.0
    t *= 0.9 - 0.04 * p.heavy
    d = t / 2 + 46 - 14 * p.heavy  # ⇒: each shaft's middle from the axis
    return cy, t, w, max(h, d + t * 0.95 + 60), d


def shaft(g, p, x0, x1, double, left=False, right=False):
    """An arrow's shaft from x0 to x1 with heads where asked, its tips at x0 and x1."""
    cy, t, _, h, d = arrow_geometry(p, double)
    a, b = x0 + (d if left else 0), x1 - (d if right else 0)
    for y in ((cy + d, cy - d) if double else (cy,)):
        g.line((a, y), (b, y), w=t)
    for on, x, s in ((left, x0, 1), (right, x1, -1)):
        if on:
            tip, ends = (x, cy), ((x + s * h, cy + h), (x + s * h, cy - h))
            g.line(ends[0], tip, w=t).line(tip, ends[1], w=t)
            GL._tip(g, p, tip, ends, (-s, 0), t)


def mirror_ne(vertical):
    def draw(g, p):  # ↖ and ↘ are ↗ in a mirror; ↙ is ↗ turned (composites)
        symbols._arrowne(g, p)
        cy = GL._mathy(p)[1]
        f = (lambda q: (q[0], 2 * cy - q[1])) if vertical else (lambda q: (-q[0], q[1]))
        g.raw = [orient(transform_contour(c, f), outer=True) for c in g.raw]
    return draw


def turned_ne(o):
    """The parts of ↙."""
    b = o.bounds['uni2197']
    return [('uni2197', b[0] + b[2], b[1] + b[3], -1)]


if ON:
    GL.glyph('uni2196', 0x2196)(mirror_ne(False))
    GL.glyph('uni2198', 0x2198)(mirror_ne(True))

if ON and not MONO:
    for _name, _cp, _k, _ends in (('arrowdblright', 0x21D2, 1.0, {'right': True}), ('arrowdblleft', 0x21D0, 1.0, {'left': True}),
                                  ('arrowdblboth', 0x21D4, 1.16, {'left': True, 'right': True})):
        @GL.glyph(_name, _cp)
        @symbols._one_size
        def _double(g, p, k=_k, ends=_ends):
            _, t, w, h, _ = arrow_geometry(p, True)
            shaft(g, p, 0, w if k == 1.0 else max(w * k, 2 * h + t * 2.2), True, **ends)  # ⇔: Condensed's two heads met
            if k == 1.0:
                g.tab = True
            else:
                g.sb = (GL.ARROW_SB, GL.ARROW_SB)

# ---------------------------------------------------------------------------------------------
# superiors and inferiors
# ---------------------------------------------------------------------------------------------

SMALL = ('plus', 'minus', 'equal', 'parenleft', 'parenright', 'n')
SUPER = dict(zip((0x207A, 0x207B, 0x207C, 0x207D, 0x207E, 0x207F), SMALL))
INFERIOR = dict(zip((0x208A, 0x208B, 0x208C, 0x208D, 0x208E), SMALL))


def small_signs(o, comp, drop):
    """build.small_figures has drawn them as it draws ¹ ² ³."""
    for cp, n in SUPER.items():
        o.cmap[cp] = n + '.sups'
    for cp, n in INFERIOR.items():
        comp(f'uni{cp:04X}', [(n + '.sups', 0, drop, 1)], o.adv[n + '.sups'], cp)


# ---------------------------------------------------------------------------------------------
# shapes: one size at every weight, so they carry next to no deltas
# ---------------------------------------------------------------------------------------------

SIDE = 40  # units of white each side, as ▲ ▼
SIZE = 540  # a circle's width; a square of the same look is smaller, a diamond larger


def _circle(g, cx, cy, r, hole=False):
    g.raw.append(orient(arc(cx, cy, r, r, 0, 360), outer=not hole))


def _ring_pen(p):
    q = P(p.wght, 14)
    return max(q.H, 0.62 * q.V) * (0.9 - 0.25 * p.heavy)  # Serif's own hairline is too thin for an outline


def _shape(name, cp):
    def deco(fn):
        def draw(g, p):
            fn(g, p, p.cap / 2)
            g.sb = (SIDE / p.S,) * 2
            g.upright = True  # a bullet or a legend's square does not lean
        if cp not in MATH_OWN and not MONO:
            GL.glyph(name, cp)(draw)
        return fn
    return deco


@_shape('uni25CF', 0x25CF)
def _disc(g, p, cy):
    _circle(g, SIZE / 2, cy, SIZE / 2)


@_shape('uni25CB', 0x25CB)
def _ring(g, p, cy):
    _circle(g, SIZE / 2, cy, SIZE / 2)
    _circle(g, SIZE / 2, cy, SIZE / 2 - _ring_pen(p), hole=True)


def _box(g, cy, w, inset=0.0, hole=False):
    a, b = inset, w - inset
    symbols._poly(g, [(a, cy - w / 2 + inset), (b, cy - w / 2 + inset), (b, cy + w / 2 - inset), (a, cy + w / 2 - inset)], hole=hole)


@_shape('uni25A0', 0x25A0)
def _square(g, p, cy):
    _box(g, cy, SIZE * 0.9)


@_shape('uni25A1', 0x25A1)
def _open_square(g, p, cy):
    _box(g, cy, SIZE * 0.9)
    _box(g, cy, SIZE * 0.9, _ring_pen(p), hole=True)


@_shape('uni25C6', 0x25C6)
def _diamond(g, p, cy):
    r = SIZE * 0.56
    symbols._poly(g, [(r, cy - r), (2 * r, cy), (r, cy + r), (0, cy)])


def _play(right):
    def draw(g, p, cy):
        w, h = 460, 580  # ▲ turned
        x0, x1 = (0, w) if right else (w, 0)
        symbols._poly(g, [(x0, cy - h / 2), (x1, cy), (x0, cy + h / 2)])
    return draw


_shape('uni25B6', 0x25B6)(_play(True))
_shape('uni25C0', 0x25C0)(_play(False))


@_shape('uni2606', 0x2606)
def _open_star(g, p, cy):
    top = p.cap + p.ov
    r = (top + p.ov) / (1 + math.cos(math.radians(36)))  # ★'s size
    inner, mid = r * 0.44, top - r

    def ring(k):
        return [(x * k * math.sin(math.radians(36 * i)), mid + x * k * math.cos(math.radians(36 * i))) for i, x in zip(range(10), (r, inner) * 5)]

    # the same star, smaller: as far in as the pen, measured square to an edge
    a, b = ring(1)[:2]
    edge = abs(a[0] * (b[1] - mid) - b[0] * (a[1] - mid)) / math.hypot(b[0] - a[0], b[1] - a[1])
    symbols._poly(g, ring(1))
    symbols._poly(g, ring(1 - _ring_pen(p) * 0.85 / edge), hole=True)


def composites(o, comp, fraction):
    """Called by symbols.composites. fraction(cp, a, b) composes a/b."""
    small_signs(o, comp, -o.p.cap * (1 - family.small[0]) - o.p.cap * 0.14)  # as ₀ to ₉
    if ON:
        comp('uni2199', turned_ne(o), o.adv['uni2197'], 0x2199)
    for cp, a, b in ((0x2155, 'one', 'five'), (0x2156, 'two', 'five'), (0x2157, 'three', 'five'), (0x2158, 'four', 'five'),
                     (0x2159, 'one', 'six'), (0x215A, 'five', 'six'), (0x215C, 'three', 'eight'), (0x215D, 'five', 'eight'), (0x215E, 'seven', 'eight')):
        fraction(cp, a, b)

