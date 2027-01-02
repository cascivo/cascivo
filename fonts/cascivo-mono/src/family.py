"""Cascivo Mono v1: Cascivo Sans's engine, every spacing glyph on one advance (fonts/PLAN-families.md).

Loaded by fonts/cascivo-sans/src/family.py when CASCIVO_FAMILY=mono. The engine is not edited: the hooks
below narrow the counters (tune), add slabs to i j l (glyph), centre every glyph in one cell (master),
and, because the Bold master's outlines are re-derived from Regular's and Black's points plus o.shift in
build_glyf, a few build.py functions are wrapped on the first master() call (see _patch).
"""

import copy
import importlib.util
import math
import os
import re
import sys
import unicodedata

import family as _hooks  # fonts/cascivo-sans/src/family.py: the override decorator
import glyphs as _GL

NAME = 'Cascivo Mono'
PS = 'CascivoMono'
MAX_ERR = 1.0  # cu2qu tolerance (build.MAX_ERR, Sans 2.5): at 2.5 units the Black rounds showed flats and kinks in 136 px headlines
ITALIC = True
# static TTFs beside the variable font, for apps that ignore variable fonts (COMPARISON-openmono.md C3; test_qa.STATICS)
STATICS = (('Thin', 100), ('Light', 300), ('Regular', 400), ('Medium', 500), ('Bold', 700), ('Black', 900), ('Thin Italic', 100),
           ('Light Italic', 300), ('Italic', 400), ('Medium Italic', 500), ('Bold Italic', 700), ('Black Italic', 900))


def vf(font):
    """Monospace metadata: Windows' font mapper and terminals' font pickers read these, not the advances."""
    font['post'].isFixedPitch = 1
    panose = font['OS/2'].panose
    panose.bFamilyType, panose.bProportion = 2, 9  # Latin text, monospaced

W = 600  # the one advance, at every weight and optical size
MARGIN = 35  # ink wider than W - 2 MARGIN is squeezed horizontally to fit (m, w, M, W, dashes)
MAXW = W - 2 * MARGIN


# Black's stem in a 600 cell: Sans's 190 left Black's capitals, figures and m w at 530-940 units of ink, squeezed into the cell,
# so their verticals thinned and the 5 6 9 counters closed. Mono's Black draws BLACK_LIGHT lighter (stem 175; 0.06-0.10 swept
# against JetBrains Mono and Geist Mono, 0.08 scored best) and keeps every Black-only shape decision (p.heavy frozen at Sans's).
BLACK_LIGHT = 0.08
# Round 6: Black still read a step darker than JetBrains Mono ExtraBold (a e g s 8 @ & filled at 14 px, the 800-900 step the
# ramp's largest): a further BLACK_EXTRA lighter, on the stem only, so the horizontals and joins keep their opening
BLACK_EXTRA = 0.07
# Thin's 100 stem was a hairline at 12-14 px, greyer than JetBrains Mono Thin: THIN_UP heavier at Thin, fading out by Regular.
# Round 9: 0.15 -> 0.5, and on the horizontals too: Thin's ink was 0.45x JetBrains Mono Thin's (| 21 units, theirs 50), grey at
# 12-14 px; on the stem alone the horizontals would go lighter than the verticals
THIN_UP = 0.5
CAP_HEAVY = 0.16  # the capitals' extra counter narrowing at Black (H 611 -> about 530 of ink)
FIG_HEAVY = 45  # units Black's figure width gives up (0 ink 598 -> about 520)
_frozen = {}
# Terminal legibility at 12-14 px: JetBrains Mono's x-height is 550, Geist Mono's 530, Sans's 528. Units added to every master's.
XH_UP = 22
# Dots (. , : ; ! ? i j): at least DOT_MIN + DOT_K stems; round at Thin, squarer (DOT_SQ more handle) toward Black, as JetBrains
# Mono's. Sans's square dot, enlarged for the cell, read as a block beside Thin's hairlines.
DOT_MIN, DOT_K, DOT_SQ = 124, 0.46, 0.2  # round 6: more floor, less stem: . , : read small at 400-700, Black's i j dots big
COMMA_DEPTH = 230  # units the comma's tail may hang under its head


def _freeze(p):
    """p.heavy as Sans computes it, held while V moves (a property on params.P, so the instance gets a subclass)."""
    cls = type(p)
    if cls not in _frozen:
        _frozen[cls] = type(cls.__name__, (cls,), {'heavy': property(lambda s: s._heavy)})
    h = p.heavy
    p.__class__ = _frozen[cls]
    p._heavy = h
    return h


_style = {'italic': False, 'left_out': [], 'hold': False}


def _for_style(italic):
    """build.py draws the upright's masters and then the italic's: start the second without what was collected for the first."""
    if italic == _style['italic'] or _style['hold']:
        return
    _style['italic'] = italic
    _OVER.clear()
    _CV_PAIRS.clear()
    if italic:
        _style['left_out'] = [(_GL.ORDER.index(n), n, _GL.GLYPHS[n]) for n in _italic.NOT_IN_ITALIC]
        for _, n, _ in _style['left_out']:
            _GL.ORDER.remove(n)
            del _GL.GLYPHS[n]
    else:
        for i, n, drawing in _style['left_out']:
            _GL.ORDER.insert(i, n)
            _GL.GLYPHS[n] = drawing


def _at_14(wght):
    """The upright's parameters at opsz 14, for a sign drawn alike at every optical size; asking for them amid the italic changes no style."""
    from params import P

    _style['hold'] = True
    try:
        return P(wght, 14)
    finally:
        _style['hold'] = False


def tune(p):
    _for_style(p.italic)
    h = _freeze(p)
    f = 1 - BLACK_LIGHT * h
    thin = 1 + THIN_UP * max(0.0, (400 - p.wght) / 300)
    p.V *= f * (1 - BLACK_EXTRA * h) * thin
    p.H *= f * thin
    p.bar *= f * thin
    # narrower counters so the typical letter fits a 600 cell (Sans n 578, H 748, O 775 at Regular)
    p.cn *= 0.92
    p.cH *= 0.76 * (1 - CAP_HEAVY * h)
    p.cHd *= 0.76 * (1 - CAP_HEAVY * h)
    p.fig_adv -= FIG_HEAVY * h
    p.xh += XH_UP
    # a code font's dots carry the punctuation: Sans's Thin period was 54 units (JetBrains Mono's 146), a speck at 12 px
    p.dot = max(p.dot, p.V * DOT_K + DOT_MIN)


# Mono major: l and I were the closest pair of all look-alikes at 12-13 px (13 % of their ink differed; JetBrains Mono, Fira Code and
# Cascadia Code 34-42 %), both a stem on a full foot. The l now turns into a tail and the 1 stands on the foot instead. The slabbed l is cv05.
L_SLAB, L_REACH = 165, 200  # the l's top slab left of the stem, and its tail right of it


def _tail(g, p, top):
    """A stem that turns into a tail along the baseline: the l's, and the italic i's."""
    from geom import L

    a, y = p.V / 2, p.H / 2 - p.ov * 0.4
    rx = 96 + p.V * 0.36
    ry = rx * 1.06
    g.stroke([L((a, top), (a, y + ry))] + g.arc(a + rx, y + ry, rx, ry, 180, 270) + [L((a + rx, y), (p.V + L_REACH - 0.1 * p.V * p.heavy, y))], caps=('b', 'v'))


def _slabs(g, p, name):
    h = p.H * (1 - 0.26 * p.heavy)
    V = getattr(g, 'stem_v', p.V)  # the r draws its own lighter stem (_lighter)
    e = max(70.0, (420 - V) / 2)  # serif reach a side of the stem: the foot is ~420 units at every weight
    if name == 'dotlessi' and p.italic:  # the l's tail: i and l are the italic's own shapes, not the slabs leaning
        g.strokes = []
        _tail(g, p, p.xh)
        g.hbar(-L_SLAB, V / 2, p.xh - h, h)
    elif name == 'dotlessi':
        g.hbar(-e, V + e, 0, h)
        g.hbar(-e * 0.85, V / 2, p.xh - h, h)
    elif name == 'l':
        g.strokes = []
        _tail(g, p, p.asc)
        g.hbar(-L_SLAB, V / 2, p.asc - h, h)
        g.anchors.pop('top_x', None)
    elif name == 'l.cv05':
        g.vstem(0, 0, p.asc)
        g.hbar(-e, V + e, 0, h)
        g.hbar(-e * 0.85, V / 2, p.asc - h, h)
    elif name == 'dotlessj':
        x = g.anchors.get('top_x', V * 0.5 + 70)
        g.hbar(x - V / 2 - e * 0.85, x, p.xh - h, h)


def glyph(g, p, name):
    _slabs(g, p, name)


def _round_dot(self, xc, yb, d=None):
    from geom import arc, orient

    d = self.p.dot if d is None else d
    self.raw.append(orient(arc(xc, yb + d / 2, d / 2, d / 2, 0, 360, k=0.5523 + DOT_SQ * self.p.heavy), outer=True))
    return self


def _install_dot():
    import glyphs as GL

    GL.G.dot = _round_dot
    orig = GL.comma_shape

    def comma_shape(g, d, x, top, depth, *a, **k):
        # the tail follows the dot's size in Sans: with Thin's dot doubled it ran under the line box (-335 at opsz 8)
        return orig(g, d, x, top, min(depth, COMMA_DEPTH), *a, **k)

    GL.comma_shape = comma_shape


_install_dot()


def _wider(name, attr, k):
    """Redraw Sans's `name` with p.<attr> k times p's: f and t are drawn from the n's counter (cn) or width (nw), and Sans's narrow
    f and t (ink 0.5 of the cell, JetBrains Mono's 0.8) left holes either side of them in `fn`, `let`, `for`."""
    import glyphs as GL

    orig = GL.GLYPHS[name][1]

    @_hooks.override(name)
    def draw(g, p):
        q = copy.copy(p)
        setattr(q, attr, getattr(p, attr) * k)
        _drawn_with(g, q, lambda: orig(g, q))


SEC_WIDE = 1.2  # round 20: § was 0.64x JetBrains Mono's ink at 400, a narrow sign in the cell
F_WIDE, T_WIDE = 2.2, 1.6  # t's foot curve folds (a kink) past 1.6
_wider('f', 'cn', F_WIDE)
_wider('t', 'cn', T_WIDE)
_wider('section', 'cn', SEC_WIDE)
# Round 10: the f's crossbar ran 120 units left of the stem and 176 right at Regular (76 / 144 at Black); JetBrains Mono's is about
# even, and the short left arm read as a hook-heavy f leaning right in `fn`, `if`. F_BAR_LEFT more units on the left.
F_BAR_LEFT = 60


def _f_bar():
    import glyphs as GL

    wide = GL.GLYPHS['f'][1]

    @_hooks.override('f')
    def draw(g, p):
        wide(g, p)
        q = copy.copy(p)
        q.cn = p.cn * F_WIDE
        _, xs, _, _ = GL._f_hook(q)
        arm = GL.F_ARM * p.V * p.heavy  # where Sans's crossbar starts
        g.hbar(arm - F_BAR_LEFT, xs + p.V, p.xh - p.H)


_f_bar()


# ------------------------------------------------------------------------------------------------
# redrawn for the cell: m w M W fit in their own strokes (lighter pen, lower middle apex) instead of being squeezed


def _pen(p, k):
    """A copy of p whose stem and contrast pen are k of p's (p.heavy unchanged): glyphs that carry more strokes than the cell holds."""
    q = copy.copy(p)
    q.V, q.H, q.bar = p.V * k, p.H * k, p.bar * k
    return q


def _drawn_with(g, q, draw):
    """Draw with q's metrics and pen: every stroke without its own pen or width gets q's."""
    old, n0 = g.p, len(g.strokes)
    g.p = q
    try:
        draw()
    finally:
        g.p = old
    for st in g.strokes[n0:]:
        if st.pen is None and st.w is None:
            st.pen = (q.V, q.H)


# Round 12: Y's arms and stem as one outline (glyphs.Y_DRAWN_JOIN, as Condensed). Drawn as strokes, an arm's upright end cut turned
# horizontal at Black Display (geom._open_sides) while the other masters' stayed: past opsz 14 two spikes grew either side of the stem.
_GL.Y_DRAWN_JOIN = True
# Round 12: & at Black, on the engine's knobs (all of them nothing at Regular). Its loop's sides stood 0.52 of H's stem, its leg and bowl
# 0.86, and the wide drawing was squeezed into the cell on top. Drawn to the cell's width with a heavier pen.
_GL.AMP_LOOP, _GL.AMP_LOOP_PEN, _GL.AMP_LEG, _GL.AMP_BOWL, _GL.AMP_WIDE, _GL.AMP_LOW = 0.09, -0.03, 0.08, 0.02, -0.02, 0.08
# Round 20: € $ % § went pale beside bold figures (€ 0.85 / 0.78 of JetBrains Mono's ink at 700 / 900, $ 0.90 / 0.89, % 0.82 / 0.80, § 0.64
# at 400). The € takes a heavier C and keeps its bars. Mono sets its own values, whatever the engine's are for the other families.
_GL.EURO_LIGHT, _GL.EURO_BAR, _GL.EURO_SPREAD = -0.07, 0.4, 0.04
_GL.DOLLAR_LIGHT = 0.05  # no heavier: at -0.08 Black's counters closed in the cell
_GL.SEC_PEN = 0.95
AMP_LEG_IN = 0.3  # stems the leg starts further down its own line at Black: a corner of its square start stood in the loop's counter
_amp = _GL.GLYPHS['ampersand'][1]


@_hooks.override('ampersand')
def _ampersand(g, p):
    _amp(g, p)
    leg = g.strokes[1]
    (x0, y0), (x1, y1) = leg.segs[0][1:]
    k = AMP_LEG_IN * p.V * p.heavy / math.hypot(x1 - x0, y1 - y0)
    leg.segs = [('L', (x0 + (x1 - x0) * k, y0 + (y1 - y0) * k), (x1, y1))]


# Round 12: the rings of (C) and (R). The engine's are circles 790 and 537 units wide: the first was squeezed into the cell, an oval with
# thin sides (0.67 of its top), the second fitted and stayed a round, even, heavy ring. Both are now drawn for the cell: one shape
# (RING_ASPECT, height over width), one pen all round, the small one's a little lighter. Centred where the engine puts the letters.
RING_W, RING_SMALL, RING_ASPECT = 530, 0.8, 1.27
RING_PEN, RING_PEN_SMALL = 0.82, 0.86  # of the engine's pen at the full circle; of that for the small ring


def _cell_ring(g, p, k, yc):
    w, h = RING_W * k, RING_W * k * RING_ASPECT
    t = (p.V * (0.62 + 0.25 * (1 - p.heavy)) + 6) * RING_PEN * (1 if k == 1 else RING_PEN_SMALL)
    g.oval(0, yc - h / 2, w, yc + h / 2, V=t, H=t)
    g.sb = (0.6, 0.6)
    g.ht = 'c'


@_hooks.override('ring.circle')
def _ring(g, p):
    _cell_ring(g, p, 1, p.cap / 2 - 4)


@_hooks.override('ring.circle.small')
def _ring_small(g, p):
    _cell_ring(g, p, RING_SMALL, p.cap + 8 - (p.cap + 90) * 0.34)


INK_LC, INK_CAP = 520, 530  # m w and M W ink width, every weight


@_hooks.override('m')
def _m(g, p):
    import glyphs as GL

    # three stems in 600 units: a lighter pen (JetBrains Mono's m stems are about 0.8 of its n's), the counters what is left
    q = _pen(p, 0.86 - 0.06 * p.heavy)
    c = (INK_LC + 20 * p.heavy - 3 * q.V) / 2  # Black's m takes 20 more units of the cell: its counters were slots
    top = p.xh + p.ov * 0.4

    def draw():
        g.vstem(0, 0, p.xh)
        GL.shoulder(g, 0, c + q.V, top, ry_k=1.12)
        GL.shoulder(g, c + q.V, 2 * c + 2 * q.V, top, ry_k=1.12)

    _drawn_with(g, q, draw)


def _lighter(name, k, wider=0.0, base=0.0):
    """Redraw Sans's `name` with a pen k (at Black; 1 at Regular) of the stem, its n counter `base` (Regular) to `wider` (Black) wider."""
    import glyphs as GL

    orig = GL.GLYPHS[name][1]

    @_hooks.override(name)
    def draw(g, p):
        q = _pen(p, 1 - (1 - k) * p.heavy)
        q.cn = p.cn * (1 + base + (wider - base) * p.heavy)
        _drawn_with(g, q, lambda: orig(g, q))
        g.stem_v = q.V


# Black's 5 6 9 closed their counters in the cell and the r's arm was a stub: a lighter pen, and at every weight a longer arm (R_WIDE
# of the n's counter more; Sans's narrow r left a wide white beside it in the cell)
R_WIDE = 0.75  # round 10: 0.6 -> 0.75, the r was 0.72x JetBrains Mono's ink at 400 with white after it in `return`, `err`
for _n in ('five', 'six', 'nine'):
    _lighter(_n, 0.94)
_lighter('r', 0.94, wider=R_WIDE + 0.15, base=R_WIDE)
# Round 8: Sans's Black brace runs a heavier pen than its stem (BRACE_BLACK), and round 7 widened it: at 700-900 `{}` was the
# darkest pair on a line of code (ink 1.4-1.55x JetBrains Mono's, ( ) [ ] about 1.0x). BRACE_PEN of the pen at Black.
# Round 20: 0.7 overshot, { } were the thinnest signs of bold code (0.86 / 0.80 of theirs at 700 / 900, beside [ ] at 1.09).
BRACE_PEN = 0.85
for _n in ('braceleft', 'braceright'):
    _lighter(_n, BRACE_PEN)


def _vee(g, q, w, top, apex, ws):
    """w and W: four diagonals, outer feet at w/4 and 3w/4, the middle apex at `apex` (under `top`, so the two inner strokes end
    clear of the outer ones and the counters stay open)."""
    import glyphs as GL

    def draw():
        wj = 1 - (1 - GL.W_JOIN) * q.heavy
        g.diag(0, top, w * 0.25, 0, 'l', 'c', ws=ws, taper=(1, wj))
        g.diag(w / 2, apex, w * 0.25, 0, 'c', 'c', ws=ws, taper=(1, wj))
        g.diag(w / 2, apex, w * 0.75, 0, 'c', 'c', ws=ws, taper=(1, wj))
        g.diag(w, top, w * 0.75, 0, 'r', 'c', ws=ws, taper=(1, wj))

    _drawn_with(g, q, draw)


@_hooks.override('w')
def _w(g, p):
    _vee(g, _pen(p, 0.97 - 0.04 * p.heavy), INK_LC, p.xh, p.xh * (0.74 - 0.04 * p.heavy), 0.86)


@_hooks.override('W')
def _W(g, p):
    _vee(g, _pen(p, 1.05 - 0.1 * p.heavy), INK_CAP, p.cap, p.cap * (0.66 - 0.04 * p.heavy), 0.9)
    g.ht = 'c'


@_hooks.override('M')
def _M(g, p):
    q = _pen(p, 1.0 - 0.12 * p.heavy)
    w = INK_CAP
    yv = p.cap * (0.3 + 0.04 * p.heavy)  # the vertex stands off the baseline, so the diagonals stay steep and the counters open

    def draw():
        g.vstem(0, 0, p.cap).vstem(w - q.V, 0, p.cap)
        g.diag(0, p.cap, w / 2, yv, 'l', 'c', ws=0.9)
        g.diag(w, p.cap, w / 2, yv, 'r', 'c', ws=0.9)

    _drawn_with(g, q, draw)
    g.ht = 'c'


# Round 28: the operators were Sans's, drawn with its crossbar: + = < > ~ at 0.80-0.88 of JetBrains Mono's stroke from Regular up, pale between
# the names they join. OPS_PEN over Sans's weight. The ligatures and ≤ ≥ ≠ are built on the same numbers and follow.
OPS_PEN = [(100, 1.06), (400, 1.14), (700, 1.16), (900, 1.15)]


def _heavier_ops():
    import glyphs as GL

    sans = GL._mathy

    def mathy(p):
        w, cy, t = sans(p)
        pts = OPS_PEN
        for (a, x), (b, y) in zip(pts, pts[1:]):
            if p.wght <= b:
                return w, cy, t * (x + (y - x) * (p.wght - a) / (b - a))
        return w, cy, t * pts[-1][1]

    GL._mathy = mathy


_heavier_ops()

# Round 8: the 1 l I j / # read lost or blotted in the cell beside JetBrains Mono (ink at Regular: I 299 units wide, theirs 390;
# 1 265, theirs 450; j 256, theirs 366; / 0.63 of their ink, # at Black 1.52 of theirs)
# Round 10: ~ was 0.69-0.73x JetBrains Mono's ink at every weight (0.46x at Thin): a thin wave beside heavier operators in `~z`,
# `~/.config`. TILDE_PEN x the pen (less TILDE_BLACK at Black). The straight quotes were 0.75x at Regular and 0.44x at Thin (Black already 0.96x): QUOTE_PEN x
# the pen, fading to none at Black.
TILDE_PEN = 1.0
TILDE_BLACK = 0.0  # Black's wave at the full 1.3 swelled into a bow tie with spiked ends
QUOTE_PEN = 1.2


def _heavier(name, k):
    import glyphs as GL

    orig = GL.GLYPHS[name][1]

    @_hooks.override(name)
    def draw(g, p):
        q = _pen(p, k(p))
        _drawn_with(g, q, lambda: orig(g, q))


_heavier('section', lambda p: 1 - 0.14 * p.heavy)  # round 20: Black keeps about the pen it had, a heavier one folds in the hooks
_heavier('asciitilde', lambda p: TILDE_PEN - TILDE_BLACK * p.heavy)
_heavier('asciicircum', lambda p: 0.88)  # the one operator that was heavy enough
for _n in ('quotesingle', 'quotedbl'):
    _heavier(_n, lambda p: 1 + (QUOTE_PEN - 1) * (1 - p.heavy))

# Round 20: % drawn for the cell. Sans's, squeezed into it, kept narrow rings, and G.oval holds their pen under a third of their width.
PCT_RING, PCT_PEN, PCT_SLASH = (0.385, 0.05), (0.78, 0.25), (0.8, 0.26)  # ring width (of the ink), its pen and the slash's (stems): at Regular, and Black's change


@_hooks.override('percent')
def _percent(g, p):
    h, thin = p.heavy, max(0.0, (400 - p.wght) / 300)
    w, y = INK_CAP, p.cap * 0.5
    r, gap = w * (PCT_RING[0] + PCT_RING[1] * h), p.cap * 0.085 * thin  # Thin's rings are shorter, as Sans's (glyphs.PCT_THIN)
    pen = (p.V * (PCT_PEN[0] - PCT_PEN[1] * h), p.H * (PCT_PEN[0] - (PCT_PEN[1] - 0.04) * h))
    _ring_stroke(g, 0, r, y + gap, p.cap + p.ov * 0.6, pen, p.k)
    _ring_stroke(g, w - r, w, -p.ov * 0.6, y - gap, pen, p.k)
    g.diag(w * 0.89, p.cap, w * 0.11, 0, 'c', 'c', ws=PCT_SLASH[0] - PCT_SLASH[1] * h)
    g.sb = (0.5, 0.5)
    g.ht = 'c'


I_INK = 380  # I's slabs: the serifs both sides make it the I beside l (one-sided top slab) at 12 px, and it no longer floats in the cell
ONE_FLAG = 1.35  # the 1's flag stretched this much leftward of its stem: a stub flag read as l's slab at 12 px
J_TAIL = 1.6  # the j's hook radius x Sans's: its tail reaches under the left half of the cell, as i's slab does
HASH_LIGHT = 0.18  # # at Black: four strokes at the full pen filled it into a block


ONE_FOOT = 400  # with the l tailed, the 1 can stand on a foot as in every reference: its flag slopes, the l's slab is level


def _footed_one():
    plain = _GL.GLYPHS['one'][1]

    def draw(g, p):
        plain(g, p)
        x, w = _GL.fw(p) * 0.55, ONE_FOOT + 30 * p.heavy  # x: where Sans's 1 has its stem
        g.hbar(x - w / 2, x + w / 2, 0, p.H * (1 - 0.26 * p.heavy))

    _hooks.override('one')(draw)
    _hooks.override('one.osf')(_GL._osf(draw))


_footed_one()


@_hooks.override('I')
def _I(g, p):
    w = I_INK + 20 * p.heavy
    h = p.H * (1 - 0.26 * p.heavy)
    g.vstem((w - p.V) / 2, 0, p.cap)
    g.hbar(0, w, 0, h).hbar(0, w, p.cap - h, h)
    g.ht = 'c'
    g.sb = (0.6, 0.6)


@_hooks.override('dotlessj')
def _dotlessj(g, p):
    from geom import L

    x = p.V * 0.5 + 70
    rx = (70 + p.V * 0.3) * J_TAIL
    ry = (70 + p.V * 0.3) * 1.15 * (1 + (J_TAIL - 1) / 2)  # the hook deepens half as much as it widens: it stays under the baseline
    cy = p.desc + p.H / 2 + ry
    g.stroke([L((x, p.xh), (x, cy))] + g.arc(x - rx, cy, rx, ry, 0, -90) + [L((x - rx, p.desc + p.H / 2), (x - rx - 12, p.desc + p.H / 2))])
    g.sb = (0.5, 1)
    g.anchors['top_x'] = x  # glyph() adds the top slab


@_hooks.override('numbersign')
def _numbersign(g, p):
    k = 1 - HASH_LIGHT * p.heavy
    w, t, top = 480, p.H * 0.95 * k, p.cap
    for x in (w * 0.3, w * 0.68):
        g.line((x + 30, top), (x - 30, 0), w=p.V * 0.85 * k, caps=('h', 'h'))
    g.hbar(0, w, p.cap * 0.63 - t / 2, h=t).hbar(0, w, p.cap * 0.32 - t / 2, h=t)
    g.tab = True
    g.ht = 'c'


ZERO_DOT = 1.3  # the oval a little larger than the bar it replaced: an oval of the same box carries ~0.8 of its ink
ZERO_HEAVY = -0.03  # Black's 0 was 530 of ink (JetBrains Mono's 480) and squeezed in the cell: narrower, it keeps its own stems


@_hooks.override('exclam')
def _exclam(g, p):
    # Sans's stem stops at 0.27 cap height, under Black's 197-unit dot: the two touched and `!` read as l at 700-900
    d = p.dot
    gap = max(EXCL_GAP, d * 0.45)
    g.line((d / 2, p.cap), (d / 2, d + gap), w=p.V * 1.04, taper=(1, 0.78))
    g.dot(d / 2, 0)
    g.ht = 'c'


EXCL_GAP = 70


@_hooks.override('zero')
def _zero(g, p):
    """Dotted zero (JetBrains Mono's): the slash met the ring at Black and read as O, and the slashed Ø is a letter of its own."""
    import glyphs as GL

    w = GL.fw(p) * (1.01 + ZERO_HEAVY * p.heavy)
    g.oval(0, -p.ov, w, p.cap + p.ov, k=p.k + GL.CAP_O_SQUARE * p.heavy)
    cw = w - 2 * p.V
    # JetBrains Mono's: about a stem wide and half again as tall; at Black no more than 0.4 of the counter, or the white
    # around it closes at text sizes and the 0 reads as a blot
    dw = min(0.4 * cw, max(70.0, p.V * 1.15))  # 70: Thin's dot still reads at 12 px (its period is 53)
    dh = dw * 1.6
    cy = p.cap / 2
    from geom import arc, orient

    # an oval, squarer toward Black as the period is (a sharp-cornered bar read as a foreign mark in the ring)
    g.raw.append(orient(arc(w / 2, cy, dw * ZERO_DOT / 2, dh * ZERO_DOT / 2, 0, 360, k=0.5523 + DOT_SQ * p.heavy), outer=True))
    g.tab = True
    g.ht = 'c'


@_hooks.override('slash')
def _slash(g, p):
    # JetBrains Mono's / is 0.7-0.8 of the cell wide over 940 units; Sans's 0.42 cap height made a steep stroke that read as l at Black
    g.diag(0, SLASH_Y0, SLASH_W, SLASH_Y1, 'l', 'r', ws=SLASH_WS)


@_hooks.override('backslash')
def _backslash(g, p):
    g.diag(0, SLASH_Y1, SLASH_W, SLASH_Y0, 'l', 'r', ws=SLASH_WS)


SLASH_W, SLASH_Y0, SLASH_Y1, SLASH_WS = 430, -150, 800, 0.95  # round 26: 0.8 -> 0.95, still 0.77 of JetBrains Mono's stroke; round 8: 0.66 -> 0.8, / was 0.63 of its ink


# ------------------------------------------------------------------------------------------------
# terminal punctuation: the cell's math axis, and the rules that tile across cells

ASC, DESC = 1000, -300  # the line box (build.py's hhea and typo metrics): a terminal's cell at line-height 1


def _axis(p):
    return p.cap * 0.42  # glyphs._mathy's: + - = < > x and the minus centre here


def _dash(w):
    def draw(g, p):
        t = p.H * 1.1
        g.hbar(0, w(p), _axis(p) - t / 2, h=t)  # on the operators' axis, not at mid x-height: in code - is a minus
    return draw


# hyphen 0.56 of the cell (JetBrains Mono's 0.53, Plex's 0.48), en dash 0.70, em dash the whole cell (FULL_X): three distinct lengths
_hooks.override('hyphen')(_dash(lambda p: 328 + p.V * 0.15))  # was 270: 0.80x the references' ink
_hooks.override('endash')(_dash(lambda p: 420))
_hooks.override('emdash')(_dash(lambda p: 520))


BAR_K = 0.79  # round 6: at 0.9 of the stem, over the whole line box, | outweighed every letter beside it (`|n|`, `il1I|`)
# Round 9: | spanned the whole line box (-300..1000) so stacked bars joined; in code it read as the text cursor (`x |= y`, `a || b`)
# and stood 190 units over the capitals. Now the delimiters' span (( ) [ ] { } reach -173..807), JetBrains Mono's -110..830 a
# little further. Joined rules are U+2502 │'s job, which keeps the line box.
BAR_Y0, BAR_Y1 = -190, 850


@_hooks.override('bar')
def _bar(g, p):
    g.line((p.V * 0.45, BAR_Y0), (p.V * 0.45, BAR_Y1), w=p.V * BAR_K)


@_hooks.override('brokenbar')
def _brokenbar(g, p):
    x, gap, ym = p.V * 0.45, 70 + p.V * 0.3, (BAR_Y0 + BAR_Y1) / 2
    g.line((x, BAR_Y0), (x, ym - gap), w=p.V * BAR_K)
    g.line((x, ym + gap), (x, BAR_Y1), w=p.V * BAR_K)


STAR_R, STAR_PEN = 250, 0.92


@_hooks.override('asterisk')
def _asterisk(g, p):
    import math

    # Sans's star sits at the cap height (530 here); JetBrains Mono's, Plex Mono's and Fira Code's centre 320-360, beside the math
    # axis, where `a * b` reads as an operator. Larger too: 0.34 em of ink was 0.65x theirs.
    # round 7: 200 -> 228, the star was 0.76x JetBrains Mono's (402 of ink, theirs 530). Round 9: 250 and a heavier pen at
    # 100-700 (ink 0.72x theirs at 400, `a * b` read as a speck at 12 px); Black's size and pen unchanged
    r = STAR_R + (254 - STAR_R) * p.heavy
    cy = _axis(p) + 50
    for ang in (90, 18, -54, -126, 162):
        a = math.radians(ang)
        g.line((r, cy), (r + r * math.cos(a), cy + r * math.sin(a)), w=p.V * (STAR_PEN - (STAR_PEN - 0.64) * p.heavy), caps=('b', 'b'))


FULL_X = ('underscore', 'emdash')  # stretched to the cell's edges after centring: ___ and —— join


def _load(name):
    spec = importlib.util.spec_from_file_location(f'cascivo_mono_{name}', os.path.join(os.path.dirname(os.path.abspath(__file__)), f'{name}.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_box, _italic, _joined = _load('box'), _load('italic'), _load('joined')
BOX = {f'uni{cp:04X}': cs for cp, cs in _box.glyphs().items()}
BRAILLE = {f'uni{cp:04X}': [('uni2801', float(x), float(y), 1) for x, y in at] for cp, at in _box.braille().items()}  # one dot, 254 composites
BRAILLE |= {f'uni{cp:04X}': [(f'uni{g:04X}' if isinstance(g, int) else g, float(x), float(y), 1) for g, x, y in at] for cp, at in _box.BUILT.items()}
_icons = _load('icons')
ICONS = {f'uni{cp:04X}': cs for cp, cs in _icons.glyphs().items()}
CELL_FIXED = {**ICONS, **BOX, **_box.parts()}
LIG = _load('ligatures')
LIG_VARIANTS = set(LIG.VARIANTS)
LIG_SEQUENCES = {**{s: [f'op.{n}' for n in v.split()] for s, v in _joined.SEQS.items()}, **LIG.SEQUENCES}


def _register_box():
    import glyphs as GL

    for name, cs in CELL_FIXED.items():
        cps = (int(name[3:], 16),) if name.startswith('uni') else ()

        def draw(g, p, cs=cs):
            g.raw += cs
            g.tab = True

        GL.glyph(name, *cps)(draw)

    @GL.glyph('uni2800', 0x2800)
    def blank(g, p):
        g.adv_fixed = W

    for name in _joined.NAMES:

        def joined(g, p, name=name):
            g.raw += _joined.pieces(p, GL._mathy(p))[name]
            g.tab = True

        GL.glyph(name)(joined)


_register_box()
CELL_SIGNS = set(CELL_FIXED) | set(_joined.NAMES)  # drawn on the cell's own coordinates: never centred, squeezed or slanted


def _math_ops():
    """≤ ≥ ≠ (no ligatures: `<=` stays two glyphs, these are the characters). Drawn on Sans's operator geometry (glyphs._mathy)."""
    import glyphs as GL

    def rel(sign):
        def draw(g, p):
            w, cy, t = GL._mathy(p)
            h = w * 0.36
            cy += t * 0.7  # the chevron rides above the bar, the pair centred on the axis
            a, b = (w, 0) if sign < 0 else (0, w)
            g.line((a, cy + h), (b, cy), w=t, caps=('b', 'b'))
            g.line((b, cy), (a, cy - h), w=t, caps=('b', 'b'))
            GL._tip(g, p, (b, cy), ((a, cy + h), (a, cy - h)), (sign, 0), t)  # flat, as < > are
            g.hbar(0, w, cy - h - t * 1.9, h=t)
            g.tab = True
        return draw

    def notequal(g, p):
        w, cy, t = GL._mathy(p)
        gap = w * 0.17 + t / 2
        g.hbar(0, w, cy - gap - t / 2, h=t).hbar(0, w, cy + gap - t / 2, h=t)
        r = w * 0.5
        g.line((w / 2 - r * 0.42, cy - r), (w / 2 + r * 0.42, cy + r), w=t, caps=('b', 'b'))
        g.tab = True

    GL.glyph('lessequal', 0x2264)(rel(-1))
    GL.glyph('greaterequal', 0x2265)(rel(1))
    GL.glyph('notequal', 0x2260)(notequal)


_math_ops()

CHECK_W, CHECK_TOP, CHECK_Y = 530, 0.72, 40  # ✓'s ink width, its long arm's height (of the cap height) and foot. Round 22: 1.02 and 500 read as √


def _raw(g, pts, hole=False):
    from geom import L, orient

    g.raw.append(orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=not hole))


def _cross(w, pen, black, tilt=0):
    """✗ ✘ ✖ (round 30): ✕'s cross of two square-ended bars, w wide before its tilt, on the capitals' middle. They were drawn as diagonals cut
    level on the baseline, taller than wide, and `✖ fail` read as `x fail`. `pen`: of the stem; `black`: what Black gives up of it."""
    def draw(g, p):
        t = p.V * (pen - black * p.heavy)
        h, d = w / 2, t * math.sqrt(0.5)
        e = h - d / 2
        c, s = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
        quarter = [(d, 0), (e + d / 2, e - d / 2), (e - d / 2, e + d / 2)]
        pts = [(a * x + b * y, c2 * x + d2 * y) for a, b, c2, d2 in ((1, 0, 0, 1), (0, -1, 1, 0), (-1, 0, 0, -1), (0, 1, -1, 0)) for x, y in quarter]
        _raw(g, [(h + x * c + y * s, p.cap / 2 - x * s + y * c) for x, y in pts])
        g.tab = True
    return draw


@_hooks.override('uni26A0')
def _warning(g, p):
    """⚠ filled, its ! cut out, the same at every weight (round 30): as an outline it was a grey smudge at 14 px, the ! closed in its frame."""
    w, top, x = 530, 640, 265
    _raw(g, [(0, 0), (x, top), (w, 0)])
    _raw(g, [(x - 31, 196), (x - 43, 432), (x + 43, 432), (x + 31, 196)], hole=True)
    _raw(g, [(x - 44, 62), (x - 44, 148), (x + 44, 148), (x + 44, 62)], hole=True)
    g.tab = True


STEADY = set()  # the signs that do not lean in the italic


def _sign(cp):
    """Register a sign that stands in the italic, drawn alike at every optical size: the Symbols web file holds no more. The italic has the
    upright's outlines: its own pen stands a bar's ends upright before the slant is taken off, and they leaned back."""
    import glyphs as GL

    name = f'uni{cp:04X}'
    STEADY.add(name)

    def deco(fn):
        def draw(g, p):
            g.raw += _r13_draw(_at_14(p.wght), fn)
            g.tab = True
        GL.glyph(name, cp)(draw)
        return fn
    return deco


def _marks():
    """✓ U+2713 and ✗ U+2717: test runners, linters and CLI status lines print them; they were tofu."""
    import glyphs as GL

    def check(g, p):
        top, w, ws = CHECK_Y + p.cap * CHECK_TOP, CHECK_W, 0.9 - 0.2 * p.heavy
        xv = w * 0.35  # the vertex: a short left arm, a long right one
        g.diag(0, CHECK_Y + p.cap * 0.4, xv, CHECK_Y, 'l', 'c', ws=ws)
        g.diag(w, top, xv, CHECK_Y, 'r', 'c', ws=ws)
        g.ht = 'c'

    # round 17: ✔ beside ✖, the heavy pair test runners print
    def heavy_check(g, p):
        top, w, ws = CHECK_Y + p.cap * CHECK_TOP, CHECK_W, 1.55 - 0.55 * p.heavy
        g.diag(0, CHECK_Y + p.cap * 0.36, w * 0.36, CHECK_Y, 'l', 'c', ws=ws)
        g.diag(w, top, w * 0.36, CHECK_Y, 'r', 'c', ws=ws)
        g.ht = 'c'

    _sign(0x2713)(check)
    _sign(0x2717)(_cross(490, 1.1, 0.25))
    _sign(0x2714)(heavy_check)
    _sign(0x2716)(_cross(510, 1.9, 0.85))


_marks()

ANGLE_RUN, ANGLE_H = 200, 290  # ❯ ❮: how far an arm runs in, and its height each side of the axis


def _light(p, black):
    """The operators' pen for a sign with more strokes in the same room."""
    return _GL._mathy(p)[2] * (1 - black * p.heavy)


def _head(g, p, tip, d, h, t):
    """An arrow's head at `tip`, pointing along the unit vector d."""
    x, y = tip
    ends = [(x - d[0] * h + d[1] * h * s, y - d[1] * h + d[0] * h * s) for s in (1, -1)]
    g.line(ends[0], tip, w=t).line(tip, ends[1], w=t)
    _GL._tip(g, p, tip, ends, d, t)


def _pointers():
    """Round 17: ❯ ❮ (prompts, menus), ⇒ ⇐ and ▸, on the operators' axis."""
    import glyphs as GL
    import symbols
    from geom import L, orient

    def poly(g, pts):
        g.raw.append(orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True))
        g.tab = True

    def angle(sign):
        def draw(g, p):
            k = (p.V * 1.05 + 14) * math.hypot(ANGLE_RUN, ANGLE_H) / ANGLE_H  # the pen, measured level
            cy, h, r = _axis(p), ANGLE_H, ANGLE_RUN
            poly(g, [(sign * x, y) for x, y in ((0, cy + h), (k, cy + h), (r + k, cy), (k, cy - h), (0, cy - h), (r, cy))])
        return draw

    def double(sign):
        def draw(g, p):
            cy, t, w, h = GL._arrow_size(p)
            h *= 1.3
            ts = t * (0.9 - 0.25 * p.heavy)  # two shafts keep their white at Black
            d = ts / 2 + 44 - 12 * p.heavy
            for y in (cy + d, cy - d):  # each ends on the middle line of the head's arm
                g.line((0, y), (sign * (w - d), y), w=ts)
            tip, ends = (sign * w, cy), [(sign * (w - h), cy + h), (sign * (w - h), cy - h)]
            g.line(ends[0], tip, w=t).line(tip, ends[1], w=t)
            GL._tip(g, p, tip, ends, (sign, 0), t)
            g.tab = True
        return draw

    def small_right(g, p):
        w = GL.fw(p) * (0.7 + 0.06 * p.heavy)  # ▾ turned (symbols._triangle_down): trees swap one for the other
        h, cy = w * 0.68, _axis(p)
        poly(g, [(0, cy + w / 2), (h, cy), (0, cy - w / 2)])

    # Mono major: ◂ ▴ beside ▸ ▾, ↳ ↕ ⇥ ⇤ on the arrows' pen, the leaning ✘, ⌈ ⌉ ⌊ ⌋ cut from [ ]
    def small(left):
        def draw(g, p):
            w = GL.fw(p) * (0.7 + 0.06 * p.heavy)
            h, cy = w * 0.68, _axis(p)
            poly(g, [(h, cy + w / 2), (h, cy - w / 2), (0, cy)] if left else [(0, cy - h / 2), (w / 2, cy + h / 2), (w, cy - h / 2)])
        return draw

    def updown(g, p):
        cy, t, w, h = GL._arrow_size(p)
        h, r = h * 0.8, w * 0.62
        g.line((0, cy - r), (0, cy + r), w=t)
        _head(g, p, (0, cy + r), (0, 1), h, t)
        _head(g, p, (0, cy - r), (0, -1), h, t)
        g.tab = True

    def downright(g, p):
        cy, t, w, h = GL._arrow_size(p)
        y = cy - w * 0.12
        g.vstem(0, y - t / 2, y + w * 0.75, w=t)
        g.line((t / 2, y), (w, y), w=t)
        _head(g, p, (w, y), (1, 0), h * 0.85, t)
        g.tab = True

    def tabbed(sign):
        def draw(g, p):
            cy, t, w, h = GL._arrow_size(p)
            reach = w - t * 1.5
            g.line((0, cy), (sign * reach, cy), w=t)
            _head(g, p, (sign * reach, cy), (sign, 0), h, t)
            g.line((sign * w, cy - h * 1.15), (sign * w, cy + h * 1.15), w=t)
            g.tab = True
        return draw

    def corner(bracket, high):
        def draw(g, p):
            GL.GLYPHS[bracket][1](g, p)
            arms = [st for st in g.strokes if st.segs[0][1][1] == st.segs[-1][-1][1]]
            assert len(arms) == 2, bracket
            g.strokes.remove(min(arms, key=lambda st: st.segs[0][1][1] * (1 if high else -1)))
        return draw

    _sign(0x25C2)(small(True))
    _sign(0x25B4)(small(False))
    _sign(0x2195)(updown)
    _sign(0x21B3)(downright)
    _sign(0x21E5)(tabbed(1))
    _sign(0x21E4)(tabbed(-1))
    _sign(0x2718)(_cross(440, 1.75, 0.75, 10))
    for i, (bracket, high) in enumerate((b, h) for h in (True, False) for b in ('bracketleft', 'bracketright')):
        GL.glyph(f'uni{0x2308 + i:04X}', 0x2308 + i)(symbols._one_size(corner(bracket, high)))
    _sign(0x276F)(angle(1))
    _sign(0x276E)(angle(-1))
    _sign(0x21D2)(double(1))
    _sign(0x21D0)(double(-1))
    _sign(0x25B8)(small_right)


_pointers()


def _status_signs():
    """Round 30: ⇡ ⇣ ⇕ ≡ ℹ, which prompts and command-line tools print; box.status has those that are the same at every weight. In a fallback
    font they shifted their line's columns."""
    import glyphs as GL

    def dashed(s):
        def draw(g, p):
            cy, t, w, h = GL._arrow_size(p)
            at = lambda k: cy + s * w * (k - 0.5) * 1.08  # noqa: E731
            for a, b in ((0, 0.19), (0.34, 0.53), (0.68, 1)):
                g.line((0, at(a)), (0, at(b)), w=t)
            _head(g, p, (0, at(1)), (0, s), h * 0.95, t)
        return draw

    _sign(0x21E1)(dashed(1))
    _sign(0x21E3)(dashed(-1))

    @_sign(0x21D5)
    def two_way(g, p):
        cy, t, w, h = GL._arrow_size(p)
        ts = t * (0.9 - 0.3 * p.heavy)
        d = ts / 2 + 40 - 12 * p.heavy
        r, h = w * 0.6, max(h * 1.05, d + ts / 2 + 62)
        for x in (d, -d):  # each shaft ends on the middle of the heads' arms
            g.line((x, cy + d - r), (x, cy + r - d), w=ts)
        for s in (1, -1):
            _head(g, p, (0, cy + s * r), (0, s), h, t * (1 - 0.1 * p.heavy))

    @_sign(0x2261)
    def identical(g, p):
        w, cy, _ = GL._mathy(p)
        t = _light(p, 0.36)
        for k in (1, 0, -1):
            g.hbar(0, w, cy + w * 0.31 * k - t / 2, h=t)

    @_sign(0x2139)
    def info(g, p):  # a bold serif i, taller than the letter: in its circle it closed at 14 px
        V, h = p.V * (1.55 - 0.5 * p.heavy), p.H * (1.25 - 0.35 * p.heavy)
        x, d, top = 215, max(p.dot * 1.05, V * 1.2), p.xh - 30
        g.line((x, 0), (x, top), w=V)
        g.hbar(0, 2 * x, 0, h=h).hbar(30, x, top - h, h=h)
        g.dot(x, p.cap + 50 - d, d)


_status_signs()


def fea(text):
    # kerning is meaningless on one advance; kern_fea is also stubbed out in _patch
    return re.sub(r'feature kern \{.*?\} kern;', '', text, flags=re.S) + _cv_fea() + _ss03_fea() + _ss04_fea() + _calt_fea()


# ------------------------------------------------------------------------------------------------
# the cell


def _bounds(B, cs):
    bx = [B.contour_bounds(c) for c in cs]
    return min(b[0] for b in bx), min(b[1] for b in bx), max(b[2] for b in bx), max(b[3] for b in bx)


def mono(o, scale=True, keep=()):
    """Centre every spacing glyph's ink in one W cell (squeezing ink wider than MAXW when `scale`).
    Composites follow their first component (accents land where the anchors moved), or are centred
    as a whole. `keep`: glyphs already in the cell (identity transform)."""
    B = sys.modules['__main__']
    T = {}  # name -> (s, off): x' = s x + off
    old_b = {}
    for n, cs in o.contours.items():
        if not cs:
            continue
        b = _bounds(B, cs)
        old_b[n] = b
        if o.adv.get(n, 0) == 0 or o.kind.get(n) == 'mark' or n in keep:
            T[n] = (1.0, 0.0)
            continue
        w = b[2] - b[0]
        s = min(1.0, MAXW / w) if scale and w > MAXW else 1.0
        cx = (b[0] + b[2]) / 2
        T[n] = (s, round(W / 2 - s * cx))

    def ap(t, x):
        return t[0] * x + t[1]

    TC = {}
    for n, parts in o.comps.items():
        if o.adv.get(n, 0) == 0 or n in keep:
            TC[n] = (1.0, 0.0)
            continue
        g0, ox0, _, a0 = parts[0]
        if abs(ox0) < 1e-6 and a0 == 1 and g0 in T and len(parts) <= 4 and all(p[0] == g0 or o.kind.get(p[0]) == 'mark' for p in parts):
            TC[n] = T[g0]
            continue
        xs = []
        for g, ox, _, a in parts:
            if g in old_b:
                xs += [ox + a * old_b[g][0], ox + a * old_b[g][2]]
        cx = (min(xs) + max(xs)) / 2 if xs else W / 2
        TC[n] = (1.0, round(W / 2 - cx))
    # outlines
    for n, t in T.items():
        if t == (1.0, 0.0):
            continue
        o.contours[n] = [B.transform_contour(c, lambda q, t=t: (ap(t, q[0]), q[1])) for c in o.contours[n]]
        b = old_b[n]
        o.bounds[n] = (ap(t, b[0]), b[1], ap(t, b[2]), b[3])
        if n in o.topleft:
            o.topleft[n] = ap(t, o.topleft[n])
    # composites: each component's old centre lands where the composite's transform takes it
    for n, parts in o.comps.items():
        tc = TC[n]
        new = []
        for g, ox, oy, a in parts:
            if g in old_b:
                c_old = (old_b[g][0] + old_b[g][2]) / 2
                c_new = ap(T[g], c_old)
            else:
                c_old = c_new = 0.0
            new.append((g, ap(tc, ox + a * c_old) - a * c_new, oy, a))
        o.comps[n] = new
    for n in list(o.anchors):
        t = T.get(n) or TC.get(n)
        if t and t != (1.0, 0.0):
            o.anchors[n] = {k: (ap(t, v[0]), v[1]) for k, v in o.anchors[n].items()}
        else:
            o.anchors[n] = dict(o.anchors[n])
    for n, a in o.adv.items():
        if a != 0:
            o.adv[n] = W


_patched = False


LATIN_TERMINAL = ',U+2260,U+2713,U+2717,U+2264-2265,U+2500-259F,U+E0B0-E0B3'


def _patch():
    """Wrap build.py functions this family needs changed (the engine stays untouched on disk)."""
    global _patched
    if _patched:
        return
    _patched = True
    B = sys.modules['__main__']
    orig_mid = B.mid_master
    orig_subset = B._subset_latin

    def subset_latin(font, unicodes=B.LATIN):
        # the Latin slice is what a site serves: it carries the terminal set too (box drawing, blocks, Powerline, ≠ ≤ ≥)
        return orig_subset(font, unicodes + LATIN_TERMINAL if unicodes == B.LATIN else unicodes)

    B._subset_latin = subset_latin

    def mid_master(reg, black, nat):
        m = orig_mid(reg, black, nat)
        for n in reg.comps:  # the family's own composites (cv, calt nudges): build.add_composites sets only the engine's advances
            m.adv.setdefault(n, reg.adv[n])
        # Bold is drawn by build_glyf as lerp(Regular, Black) + o.shift: both are in the cell already, so
        # drop the squeeze and the sidebearing shift and re-centre the plain interpolation.
        t = (nat.p.wght - reg.p.wght) / (black.p.wght - reg.p.wght)
        lerp = lambda a, b: a + (b - a) * t  # noqa: E731
        own = set(B.BOLD_OWN)
        for n, rc in reg.contours.items():
            if n in own or n not in black.contours or not rc:
                if n in own:
                    m.contours[n], m.anchors[n] = nat.contours[n], dict(nat.anchors.get(n, {}))
                continue
            m.contours[n] = B._lerp_contours(rc, black.contours[n], t)
            ra, ba = reg.anchors.get(n, {}), black.anchors.get(n, {})
            m.anchors[n] = {k: (lerp(ra[k][0], ba[k][0]), lerp(ra[k][1], ba[k][1])) for k in ra}
        for n, parts in reg.comps.items():
            if parts[0][0] in own:
                m.comps[n] = nat.comps[n]
                continue
            m.comps[n] = [(g, lerp(ox, bx), lerp(oy, by), lerp(a, ba_)) for (g, ox, oy, a), (_, bx, by, ba_) in zip(parts, black.comps[n])]
        m.squeeze = {}
        fixed = _fixed(m)
        _italic.stand(m, fixed)
        before = {n: [c for c in cs] for n, cs in m.contours.items()}
        mono(m, scale=False, keep=own | CELL_SIGNS | set(BRAILLE) | _NUDGED | LIG_VARIANTS)  # the calt nudges are lerped already; centring would undo them
        # build_glyf ignores Bold's own contours (outside BOLD_OWN): carry the centring as o.shift
        sh = {}
        for n, cs in m.contours.items():
            if n in own or not cs or cs is before[n]:
                continue
            b0 = _bounds(B, before[n])
            b1 = _bounds(B, cs)
            sh[n] = round(b1[0] - b0[0])
        _italic.lean(m, fixed)
        m.shift = sh
        return m

    B.mid_master = mid_master
    B.kern_fea = lambda o: ''
    for mod in ('georgian', 'armenian', 'hebrew'):
        if hasattr(B, mod) and hasattr(getattr(B, mod), 'kern_fea'):
            getattr(B, mod).kern_fea = lambda o: ''
    orig_bmf = B.build_master_font

    def build_master_font(o, glyf, order):
        f = orig_bmf(o, glyf, order)
        hm = f['hmtx'].metrics
        hm['.notdef'] = (W, hm['.notdef'][1])
        return f

    B.build_master_font = build_master_font
    orig_glyf = B.build_glyf

    def build_glyf(outs, order):
        fixed = [_fixed(o) for o in outs]
        for o, still in zip(outs, fixed):  # _flatten draws and measures upright
            _italic.stand(o, still)
            _italic.offsets(o, -1, still)
        _flatten(outs)
        for o, still in zip(outs, fixed):
            _italic.lean(o, still)
            _italic.offsets(o, 1, still)
        return orig_glyf(outs, order)

    B.build_glyf = build_glyf
    orig_slant = B.apply_slant
    B.apply_slant = lambda o: _italic.apply_slant(o, _fixed(o)) if o.p.slant else orig_slant(o)

    def save_woff2(font, fn):
        # round 8, free bytes (same font data): Brotli tried the engine's few ways, smallest kept (Sans does this, the siblings did
        # not), and the hmtx transform (WOFF2 5.4): every advance is 600 and every lsb is the glyph's xMin, so both are rebuilt
        # by the decoder instead of stored
        from fontTools.ttLib import woff2

        font.flavorData = woff2.WOFF2FlavorData(transformedTables=('glyf', 'loca', 'hmtx'))
        compress = woff2.brotli.compress
        woff2.brotli.compress = lambda data, **kw: min((compress(data, **{**kw, **t}) for t in B.BROTLI_TRIES), key=len)
        try:
            orig_save(font, fn)
        finally:
            woff2.brotli.compress = compress

    orig_finish, extent, built = B.finish, B._win_extent, []

    def finish(font, italic=False):
        orig_finish(font, italic)
        built.append(font)

    def win_extent(_):
        # one clipping extent for upright and italic, as Sans's (Windows compares it across the styles of a family); both are built by now
        return [max(v) for v in zip(*map(extent, built))]

    B.finish, B._win_extent = finish, win_extent
    orig_save = B._save_woff2
    B._save_woff2 = save_woff2


# Round 7: Sans's proportional ( ) [ ] { } sat in the 600 cell at 0.31-0.45 of it (JetBrains Mono's 0.41-0.72): `{}` and `()`
# read as slivers in code. Widened without thickening a stem: brackets and braces lengthen only the points outside their stems
# (arms, hooks, the brace's cusp), parens bend (the middle moves out, the tips stay). All six also reach higher, toward JetBrains
# Mono's -120..840: ink here from -161..751 to about -173..807.
BRACKET_ARM = 55  # units added to [ ] arms
BRACE_REACH = 62  # units added to { } hooks and cusp, each side
BRACE_STEM = 0.06  # how much less of the brace's box Black moves on each side: its stem stays out of it
PAREN_BEND = 40  # units the ( ) middle moves out
DELIM_TALL = 1.075  # vertical stretch about the baseline
# side of the ink box whose points move: -1 left, +1 right; 0 = both (brace), 'bend' = paren, sign = which way the middle goes
DELIMS = {'bracketleft': (1, BRACKET_ARM), 'bracketright': (-1, BRACKET_ARM), 'braceleft': (0, BRACE_REACH),
          'braceright': (0, BRACE_REACH), 'parenleft': ('bend', -PAREN_BEND), 'parenright': ('bend', PAREN_BEND)}
# Round 7: ~ ^ were flat and small beside the letters (~ 530 x 160 of ink, JetBrains Mono's 470 x 205; ^ 397 x 284, theirs 440 x 390)
OPS_SCALE = {'asciitilde': (0.9, 1.28), 'asciicircum': (1.1, 1.3)}
# Round 9: the spacing ` at Bold and Black was 1.26x / 1.36x JetBrains Mono's ink, the darkest mark on a line of template literals
# (`${x}`): GRAVE_HEAVY smaller at Black (stroke and length together), none at Regular
GRAVE_HEAVY = 0.1


for _i, _n in enumerate(('uni2308', 'uni2309', 'uni230A', 'uni230B')):  # the ceiling and floor marks reach as the brackets do
    DELIMS[_n] = DELIMS[('bracketleft', 'bracketright')[_i % 2]]


def _points(c):
    return [q for seg in c for q in seg[1:]]


def _delims(o):
    B = sys.modules['__main__']
    for n, (side, d) in DELIMS.items():
        cs = o.contours.get(n)
        if not cs:
            continue
        x0, y0, x1, y1 = _bounds(B, cs)
        w, ym, hh = x1 - x0, (y0 + y1) / 2, (y1 - y0) / 2

        # round 20: a heavier brace's own stem reached the outer 0.3 of its box and was widened with the hooks
        out = 0.3 - BRACE_STEM * o.p.heavy if side == 0 else 0.3

        def f(q, side=side, d=d, x0=x0, w=w, ym=ym, hh=hh, out=out):
            x, y = q[0], q[1]
            if side == 'bend':
                x += d * (1 - ((y - ym) / hh) ** 2)
            else:
                t = (x - x0) / w
                if t > 1 - out and side >= 0:
                    x += d
                elif t < out and side <= 0:
                    x -= d
            return (x, y * DELIM_TALL)  # about the baseline: the reach goes mostly up, where theirs does
        o.contours[n] = [B.transform_contour(c, f) for c in cs]
        o.bounds[n] = _bounds(B, o.contours[n])
    cs = o.contours.get('one')
    if cs:
        # the stem is the tall contour, the flag the one that stays off the baseline
        xl = min(q[0] for c in cs if max(q[1] for q in _points(c)) - min(q[1] for q in _points(c)) > o.p.cap * 0.9 for q in _points(c))
        o.contours['one'] = [B.transform_contour(c, lambda q, xl=xl: (xl - (xl - q[0]) * ONE_FLAG if q[0] < xl else q[0], q[1]))
                             if min(q[1] for q in _points(c)) > o.p.cap * 0.2 else c for c in cs]
        o.bounds['one'] = _bounds(B, o.contours['one'])
    for n, (sx, sy) in OPS_SCALE.items():
        cs = o.contours.get(n)
        if not cs:
            continue
        x0, y0, x1, y1 = _bounds(B, cs)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        o.contours[n] = [B.transform_contour(c, lambda q, cx=cx, cy=cy, sx=sx, sy=sy: (cx + (q[0] - cx) * sx, cy + (q[1] - cy) * sy)) for c in cs]
        o.bounds[n] = _bounds(B, o.contours[n])


def _turned_quotes(o):
    """‘ “ as high as ’ ”. The engine lifts the turned comma by Sans's comma depth, but Mono's tail is capped (COMMA_DEPTH), so the
    opening quotes hung at the x-height at Thin (489 units; the closing ones reach 700). Placed by the comma's own ink instead."""
    _, y0, _, y1 = o.bounds['comma']
    for left, right in (('quoteleft', 'quoteright'), ('quotedblleft', 'quotedblright')):
        o.comps[left] = [(g, x, o.comps[right][0][2] + y1 + y0, a) for g, x, _, a in o.comps[left]]


def _lslash_bar(o):
    """ł's bar crosses the stem. The engine measures the stem from the l's left edge, which is the slab's tip here: the bar stood on the
    slab's side of the stem and at 100-200 did not touch it."""
    x0 = o.bounds['l'][0]
    stem = max(q[0] for c in o.contours['l'] for q in _points(c) if abs(q[1] - o.p.asc) < 1) - o.p.V / 2  # the top slab ends in the stem
    base, (g, x, y, a) = o.comps['lslash']
    o.comps['lslash'] = [base, (g, x + stem - (x0 + o.p.V), y, a)]  # lslash.comp's middle is V / 2 right of its origin


DOT_UP = 25  # round 30: units the dot of i and j stands higher up to opsz 14 (gap 75 at Regular, JetBrains Mono's 99: under a pixel at 13 px)


def _clear_dot(o):
    if o.p.opsz > 14:
        return
    for n, parts in o.comps.items():
        if parts[0][0] in ('dotlessi', 'dotlessj'):
            o.comps[n] = [(g, x, y + DOT_UP if g == 'dotaccentcomb' and y >= 0 else y, a) for g, x, y, a in parts]


def _ligatures(o):
    """ss04's moved characters, as composites of the plain ones (as _nudge)."""
    B = sys.modules['__main__']
    for name, (base, _) in LIG.VARIANTS.items():
        x0, _, x1, _ = _comp_bounds(o, base, B)
        dx = LIG.shift(name, x0, x1, bool(o.p.slant))
        parts = o.comps[base] if base in o.comps and base not in o.contours else [(base, 0.0, 0.0, 1)]
        o.comps[name] = [(g, gx + dx, gy, a) for g, gx, gy, a in parts]
        o.adv[name] = W


def _fixed(o):
    """The glyphs that do not lean in the italic."""
    if not o.p.slant:
        return set()
    still = _italic.steady(o, CELL_SIGNS | STEADY)
    return still | {f'{n}{s}' for n in still for s in ('.nr', '.nl') if n in _CALT_STILL} | {n for n, (base, _) in LIG.VARIANTS.items() if base in still}


def master(o):
    _patch()
    _italic.stand(o)
    _turned_quotes(o)
    _lslash_bar(o)
    _clear_dot(o)
    _delims(o)
    mono(o, keep=CELL_SIGNS)
    cell(o)
    for n, parts in BRAILLE.items():
        o.comps[n], o.adv[n], o.cmap[int(n[3:], 16)] = list(parts), W, n
    for cp, same in {**_box.SAME, **_icons.SAME}.items():
        o.cmap[cp] = f'uni{same:04X}'
    o.cmap[0x23CE] = o.cmap[0x21B2] = 'uni21B5'
    _cv_comps(o)
    _OVER.update(n for n in o.comps if _overflows(o, n))
    _nudge(o)
    _ligatures(o)
    _italic.lean(o, _fixed(o))


# Composites whose ink leaves the cell (Ð Ø ¼ Œ ” ǆ, Vietnamese stacked accents, Greek capitals with breathings): mono() can only move
# a composite's parts, not narrow them. Every master's overflowing set is collected, and before build_glyf the union is drawn out
# as outlines in every master (the masters stay compatible) and squeezed into the cell like any wide glyph.
_OVER = set()


def _comp_bounds(o, n, B):
    if n not in o.comps:
        return o.bounds.get(n)
    bs = []
    for g, ox, oy, a in o.comps[n]:
        b = _comp_bounds(o, g, B)
        if b:
            bs.append((ox + a * b[0], oy + a * b[1], ox + a * b[2], oy + a * b[3]))
    return (min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)) if bs else None


def _overflows(o, n):
    b = _comp_bounds(o, n, sys.modules['__main__'])
    # half a margin of slack: the corners no master sits on (900 at opsz 8) add the weight and size deltas and reach further out
    return o.adv.get(n, 0) != 0 and b is not None and (b[0] < MARGIN / 2 or b[2] > W - MARGIN / 2)


def _outlines(o, n, B):
    if n not in o.comps:
        return o.contours.get(n, [])
    out = []
    for g, ox, oy, a in o.comps[n]:
        out += [B.transform_contour(c, lambda q, ox=ox, oy=oy, a=a: (ox + a * q[0], oy + a * q[1])) for c in _outlines(o, g, B)]
    return out


# ------------------------------------------------------------------------------------------------
# Round 13: letters that _flatten squeezed whole, stems and all (Ό's side 0.66 of Ο's at 900, № 0.57 of H's stem), drawn for the cell
# instead: the width comes out of the counters. They replace the composites (and the engine's Љ Њ) just before build_glyf, where the
# glyph order already holds them, in every master with the same strokes.

R13_INK = 530  # ink width of the redrawn letters
R13_INK_BLACK = 8  # more of the cell at Black, as m takes
TONOS_GAP, TONOS_GAP_BLACK = 40, 10  # white between tonos and letter, and what Black gives up of it
TONOS_PEN, TONOS_PEN_BLACK = 0.86, 0.36  # of the stem, and what Black gives up: at the engine's accent pen it took 0.4 of the cell
R13_SQUARE = 0.06  # Œ œ: Black's o squarer, less than the engine's 0.1, which kinks in a round this narrow
TONOS_LEAN = 22  # half its lean; the engine's 28 is for a mark over a letter
# letter -> (glyph drawn, the counter that narrows, pen at Regular, pen at Black); at Black the plain round and diagonal ones are
# squeezed a little themselves, so their pens are lighter, and Ή Ύ go lighter still: at 0.9 of the plain stem H's counter was a slit and
# Y's arms closed to a wedge
TONOS_CAPS = {'uni0386': ('A', 'cHd', 0.97, 0.93), 'uni0388': ('E', 'cH', 0.97, 0.95), 'uni0389': ('H', 'cH', 0.96, 0.84),
              'uni038A': ('I.ss02', 'cH', 1, 1), 'uni038C': ('O', 'cHd', 0.95, 0.88), 'uni038E': ('Y', 'cHd', 1, 0.79),
              'uni038F': ('uni03A9', 'cH', 0.97, 0.86)}
OXIA = {'uni1FBB': 'uni0386', 'uni1FC9': 'uni0388', 'uni1FCB': 'uni0389', 'uni1FDB': 'uni038A', 'uni1FF9': 'uni038C',
        'uni1FEB': 'uni038E', 'uni1FFB': 'uni038F'}


def _thinness(p):
    return max(0.0, (400 - p.wght) / 300)


def _r13_ink(p):
    return R13_INK + R13_INK_BLACK * p.heavy


def _r13_pen(p, regular, black, thin=None):
    """p with its stem k of p's, k set at Thin, Regular and Black; the horizontals give up half as much (Ш's give up nothing)."""
    k = regular + (black - regular) * p.heavy + ((regular if thin is None else thin) - regular) * _thinness(p)
    q = copy.copy(p)
    q.V, q.H, q.bar = p.V * k, p.H * (1 + k) / 2, p.bar * (1 + k) / 2
    return q


def _r13_draw(q, fn):
    """Contours of a drawing made with q's pen."""
    B = sys.modules['__main__']
    g = _GL.G(q)
    fn(g, q)
    return [c for s in g.strokes for c in B.expand(s, q.V, q.H)] + g.raw


def _moved(cs, dx, dy=0.0):
    B = sys.modules['__main__']
    return [B.transform_contour(c, lambda t: (t[0] + dx, t[1] + dy)) for c in cs]


def _fit(q, attr, make, ink):
    """make(q) with q.<attr> narrowed until its ink is `ink` wide; as it is if it already fits."""
    B = sys.modules['__main__']

    def width(v):
        setattr(q, attr, v)
        b = _bounds(B, make(q))
        return b[2] - b[0]

    hi = getattr(q, attr)
    if width(hi) > ink:
        lo = hi - 700
        for _ in range(24):
            mid = (lo + hi) / 2
            lo, hi = (lo, mid) if width(mid) > ink else (mid, hi)
        setattr(q, attr, lo)
    return make(q)


def _clearance(a, b):
    """Least distance between two outlines, sampled."""
    from geom import flatten

    def pts(cs):
        out = []
        for c in cs:
            f = flatten(c)
            for (x0, y0), (x1, y1) in zip(f, f[1:] + f[:1]):
                n = max(1, int(math.hypot(x1 - x0, y1 - y0) / 6))
                out += [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n)]
        return out
    # only the letter's top left can be near
    top = min(q[1] for q in pts(a)) - 60
    near = [q for q in pts(b) if q[1] > top]
    return min(math.hypot(x - u, y - v) for x, y in pts(a) for u, v in near)


def _ring_stroke(g, x0, x1, y0, y1, pen, k):
    """G.oval without its limit on the pen (a third of the ring) and its extra fill: in these narrow rounds the first thinned the
    sides and the second left a corner in the counter."""
    cx, cy, rx, ry = g.box(x0, y0, x1, y1, *pen)
    g.stroke(g.arc(cx, cy, rx, ry, 90, 450, k), closed=True, pen=pen)


def _tonos_cap(p, name):
    """The letter with its tonos TONOS_GAP off its upper left: over the shoulder of Ά Ό Ώ, beside the others."""
    letter, attr, regular, black = TONOS_CAPS[name]
    B = sys.modules['__main__']
    w = p.V * (TONOS_PEN - TONOS_PEN_BLACK * p.heavy)
    gap = TONOS_GAP - TONOS_GAP_BLACK * p.heavy
    mark = _r13_draw(p, lambda g, p: g.diag(-TONOS_LEAN, p.cap - 150, TONOS_LEAN, p.cap + 10, 'c', 'c', w=w, caps=('h', 'h')))
    mr = _bounds(B, mark)[2]

    def make(q):
        cs = _r13_draw(q, _GL.GLYPHS[letter][1])
        x0 = _bounds(B, cs)[0]
        far, close = x0 - mr - gap - 5, x0 - mr + 250  # clear of the letter, and well into it
        for _ in range(12):
            mid = (far + close) / 2
            far, close = (mid, close) if _clearance(_moved(mark, mid), cs) > gap else (far, mid)
        return cs + _moved(mark, far)

    # Ά: Regular fits as it is and Black does not, so Black at opsz 8 adds Regular's whole growth: Black is set that much narrower
    return _fit(_r13_pen(p, regular, black, 1.05 if letter == 'O' else 1), attr, make, _r13_ink(p) - (12 * p.heavy if letter == 'A' else 0))


# Round 16: polytonic capitals. _flatten squeezed breathing, accent and letter as one drawing (Ἢ's stem 0.6 of Η's at 400, 0.52 at 900).
# The marks give way first, then the counters, and the stems least. One letter for a whole series (Ἂ Ἃ Ἄ Ἅ), placed against its widest
# marks, so a series lines up and its outlines repeat.
BREATH = (0.8, 0.74, 0.76)  # breathing alone: its width at Regular and at Black, its height, of the mark's own
BREATH_2 = (0.62, 0.48, 0.72)  # beside an accent; Thin's is a tick a stem wide and keeps its width
ACCENT_2 = (0.62, 0.3, 18, 13)  # accent beside a breathing: pen of the stem at Regular and Black, half its lean at Regular and Black
MARKS_GAP = 22  # between breathing and accent
PERISPOMENI = (0.66, 0.56, 34)  # width at Regular and Black, and its height over the breathing; it reaches in over the letter
OMEGA_UPRIGHT = 14  # degrees less of Ω's turn in at Black beside two marks: its feet met
# letter -> (glyph drawn, the counter that narrows, pens at Regular and Black beside one mark, beside two)
POLY_CAPS = {'\u0391': ('A', 'cHd', 0.97, 0.9, 0.92, 0.84), '\u0395': ('E', 'cH', 0.97, 0.95, 0.94, 0.86),
             '\u0397': ('H', 'cH', 0.96, 0.84, 0.88, 0.82), '\u0399': ('I.ss02', 'cH', 1, 1, 1, 1),
             '\u039f': ('O', 'cHd', 0.95, 0.88, 0.9, 0.79), '\u03a1': ('P', 'cH', 0.97, 0.9, 0.9, 0.84),
             '\u03a5': ('Y', 'cHd', 1, 0.82, 0.92, 0.82), '\u03a9': ('uni03A9', 'cH', 0.97, 0.86, 0.88, 0.83)}


def _poly_names():
    """Glyph -> (letter, marks) of the capitals with breathing or varia, and the ones that are another capital with something added:
    glyph -> (that capital, 'iota') or (letter, 'macron' or 'breve')."""
    drawn, refs = {}, {}
    for cp in range(0x1F08, 0x1FFD):
        d = unicodedata.normalize('NFD', chr(cp))
        name = f'uni{cp:04X}'
        if d[0] not in POLY_CAPS or name in OXIA or len(d) == 1:
            continue
        marks = d[1:]
        if '\u0345' in marks:
            if len(marks) > 1:  # ᾼ ῌ ῼ fit as they are
                refs[name] = (f"uni{ord(unicodedata.normalize('NFC', d[:-1])):04X}", 'iota')
        elif marks in '\u0304\u0306':
            refs[name] = (POLY_CAPS[d[0]][0], 'macron' if marks == '\u0304' else 'breve')
        else:
            drawn[name] = (d[0], marks)
    return drawn, refs


POLY, POLY_REFS = _poly_names()


def _poly_marks(o):
    """Outlines of each set of marks, the ink starting at x = 0."""
    p, B = o.p, sys.modules['__main__']
    at = lambda v: v[0] + (v[1] - v[0]) * p.heavy  # noqa: E731
    thin = _thinness(p)

    def scaled(m, kx, ky, top=None, foot=None):
        kx += (1 - kx) * thin
        x0, y0, _, y1 = _bounds(B, o.contours[m])
        dy = top - y1 * ky if top is not None else foot - y0 * ky
        return [B.transform_contour(c, lambda q: ((q[0] - x0) * kx, q[1] * ky + dy)) for c in o.contours[m]]

    def accent(lean, w):
        cs = _r13_draw(p, lambda g, p: g.diag(-lean, p.cap - 150, lean, p.cap + 10, 'c', 'c', w=w, caps=('h', 'h')))
        return _moved(cs, -_bounds(B, cs)[0])

    top, out = p.cap + 10, {}
    k2 = at(ACCENT_2[:2])
    lean, pen = at(ACCENT_2[2:]), p.V * (k2 + (1 - k2) * thin)
    for ch, m in (('\u0313', 'psilicomb'), ('\u0314', 'dasiacomb')):
        one, two = scaled(m, at(BREATH), BREATH[2], top), scaled(m, at(BREATH_2), BREATH_2[2], top)
        out[ch] = one
        out[ch + '\u0342'] = one + scaled('perispomenicomb', at(PERISPOMENI), 1, foot=top + PERISPOMENI[2])
        x = _bounds(B, two)[2] + MARKS_GAP
        for a, s in (('\u0301', 1), ('\u0300', -1)):
            out[ch + a] = two + _moved(accent(lean * s, pen), x)
    out['\u0300'] = accent(-TONOS_LEAN, p.V * (TONOS_PEN - TONOS_PEN_BLACK * p.heavy))
    return out


def _poly_kind(marks):
    """What the letter stands beside: varia (0), a breathing (1; a perispomeni is over it) or breathing and accent (2)."""
    return 0 if marks == '\u0300' else 2 if marks[1:] in ('\u0301', '\u0300') else 1


def _poly_caps(o):
    """Every capital of POLY: name -> outlines, and the middle of its letter."""
    import greek

    p, B = o.p, sys.modules['__main__']
    marks, ink = _poly_marks(o), _r13_ink(p)
    gap = TONOS_GAP - TONOS_GAP_BLACK * p.heavy

    def beside(ch, kind):
        glyph, attr, *pens = POLY_CAPS[ch]
        q = _r13_pen(p, *pens[2 if kind == 2 else 0:][:2], 1.0)
        fence = [c for m, cs in marks.items() if _poly_kind(m) == kind and '\u0342' not in m for c in cs]
        mr = _bounds(B, fence)[2]
        x = mr + gap
        # Α as Ά: Black at opsz 8 adds Regular's whole growth
        room = ink - (12 * p.heavy if glyph == 'A' and kind != 2 else 0)
        draw = _GL.GLYPHS[glyph][1]
        if glyph == 'O' and kind == 2:  # G.oval thins a ring this narrow
            draw = lambda g, q: _ring_stroke(g, 0, q.Hd * 1.17, -q.ov, q.cap + q.ov, (q.V, q.H), q.k + R13_SQUARE * q.heavy)  # noqa: E731
        for _ in range(5):  # how far the letter tucks under the marks hangs on its width: a few rounds settle it
            cs = _fit(copy.copy(q), attr, lambda q: _r13_draw(q, draw), room - max(x, 0.0))  # Α's foot reaches out under its mark
            cs = _moved(cs, -_bounds(B, cs)[0])
            near, x = mr - 200, mr + gap + 5
            for _ in range(9):
                mid = (near + x) / 2
                near, x = (near, mid) if _clearance(fence, _moved(cs, mid)) > gap else (mid, x)
        return _moved(cs, x)

    letters, turn = {}, greek.OMEGA_TURN
    for ch, kind in sorted({(ch, _poly_kind(ms)) for ch, ms in POLY.values()}):
        greek.OMEGA_TURN = turn - (OMEGA_UPRIGHT * p.heavy if kind == 2 else 0)
        letters[ch, kind] = beside(ch, kind)
    greek.OMEGA_TURN = turn
    out = {}
    for name, (ch, ms) in POLY.items():
        letter = letters[ch, _poly_kind(ms)]
        b = _bounds(B, letter)
        out[name] = (letter + marks[ms], (b[0] + b[2]) / 2)
    return out


def _poly_refs(outs):
    """ᾈ is Ἀ and an iota below, Ᾱ is Α with the macron over it as Ā (it stood before the letter, which gave up a quarter of its width):
    references, no outlines of their own."""
    B = sys.modules['__main__']
    for o in outs:
        for n, (base, kind) in POLY_REFS.items():
            b = o.bounds[base]
            if kind == 'iota':
                m, dy = 'ypogegrammenicomb', 0.0
                x = o.poly_middle[base]
            else:
                m, _, dy, _ = o.comps['uni0102' if kind == 'breve' else 'uni0100'][1]
                x = (b[0] + b[2]) / 2
            mb = o.bounds[m]
            o.comps[n] = [(base, 0.0, 0.0, 1), (m, x - (mb[0] + mb[2]) / 2, dy, 1)]
    # Bold's outlines are Regular's and Black's interpolated, so its offsets are too
    for o in outs:
        lo, hi = (next((e for e in outs if e.p.wght == w and e.p.opsz == o.p.opsz), None) for w in (400, 900))
        if 400 < o.p.wght < 900 and lo and hi:
            t = (o.p.wght - 400) / 500
            for n in POLY_REFS:
                o.comps[n] = [(g, x + (u - x) * t, y + (v - y) * t, a) for (g, x, y, a), (_, u, v, _) in zip(lo.comps[n], hi.comps[n])]


def _lje(p, top, pen, foot, soft=0):
    """Љ љ: the engine's strokes on set widths: `foot` of the free white left of the leg, the rest shared by the two counters.
    `soft`: what the bowl takes of the left counter's share at Black (љ's closed to 0.21 of b's at opsz 8)."""
    import cyrillic as CY
    from geom import L

    q = _r13_pen(p, *pen)
    V, H, ink = q.V, q.H, _r13_ink(p)
    free = ink - 3 * V
    xl = free * (foot[0] + (foot[1] - foot[0]) * p.heavy)
    xs = xl + V + (free - xl) * (0.46 - soft * p.heavy)

    def draw(g, q):
        g.vstem(xs, 0, top)
        g.hbar(xl, xs + V / 2, top - H)
        x = xl + V / 2
        ry = min(x * 1.15, (top - H) * 0.6)
        g.stroke([L((x, top), (x, H / 2 + ry))] + g.arc(0, H / 2 + ry, x, ry, 0, -90), caps=('b', 'b'))
        CY._soft_bowl(g, q, top, xs + V / 2, ink)

    return _r13_draw(q, draw)


def _nje(p, top, pen, soft):
    """Њ њ: two stems and the bowl."""
    import cyrillic as CY

    q = _r13_pen(p, *pen)
    V, H, ink = q.V, q.H, _r13_ink(p)
    xs = V + (ink - 3 * V) * 0.5
    ym = top * (0.56 - 0.03 * p.heavy + soft * CY.SOFT_BLACK[2] * CY.black_share(p))

    def draw(g, q):
        g.vstem(0, 0, top).vstem(xs, 0, top)
        g.hbar(V / 2, xs + V / 2, ym - H / 2)
        CY._soft_bowl(g, q, top, xs + V / 2, ink)

    return _r13_draw(q, draw)


NUMERO_N, NUMERO_O = 0.61, 0.33  # ink of №'s N and o, of the letter's


def _numero(o):
    p = o.p
    q, r = _r13_pen(p, 0.72, 0.62, 0.84), _r13_pen(p, 0.62, 0.36, 0.84)
    ink = _r13_ink(p)
    wn, wo, h = ink * NUMERO_N, ink * NUMERO_O, p.xh * 0.7

    def draw(g, q):
        g.vstem(0, 0, p.cap).vstem(wn - q.V, 0, p.cap)
        g.diag(0, p.cap, wn, 0, 'l', 'r', ws=0.95)
        _ring_stroke(g, ink - wo, ink, p.cap + p.ov - h, p.cap + p.ov, (r.V, min(r.H, h * 0.24)), p.k)
        t = r.H * 1.1
        g.hbar(ink - wo, ink, p.cap - h - 62 - t, h=t)

    return _r13_draw(q, draw)


def _ij_cap(o):
    p = o.p
    q = _r13_pen(p, 0.82, 0.73, 0.94)
    ink, h = _r13_ink(p), p.H * (1 - 0.26 * p.heavy)
    wi, V = ink * (0.44 - 0.03 * p.heavy), q.V
    J = _GL.GLYPHS['J'][1]

    def draw(g, q):
        g.vstem((wi - V) / 2, 0, p.cap)
        g.hbar(0, wi, 0, h).hbar(0, wi, p.cap - h, h)

    cs, B = _r13_draw(q, draw), sys.modules['__main__']
    j = _fit(q, 'cHd', lambda q: _r13_draw(q, J), ink - wi - 40 + 10 * p.heavy)
    return cs + _moved(j, ink - _bounds(B, j)[2])


def _oe_cap(o):
    p = o.p
    q = _r13_pen(p, 0.82, 0.73, 0.94)
    ink = _r13_ink(p)
    wo, V = ink * 0.64, q.V

    def draw(g, q):
        _ring_stroke(g, 0, wo, -p.ov, p.cap + p.ov, (V, q.H), p.k + R13_SQUARE * p.heavy)
        x = wo - V / 2  # the E's stem covers the O's side
        g.vstem(wo - V, 0, p.cap)
        g.hbar(x, ink, 0).hbar(x, ink * 0.975, p.cap * 0.5 - q.H / 2 + 6).hbar(x, ink, p.cap - q.H)

    return _r13_draw(q, draw)


def _oe(o):
    p = o.p
    B = sys.modules['__main__']

    def make(q):
        wo, e = q.nw * (1.1 - 0.05 * p.heavy), _r13_draw(q, _GL.GLYPHS['e'][1])
        o = _r13_draw(q, lambda g, q: _ring_stroke(g, 0, wo, -p.ov, p.xh + p.ov, (q.V, q.H), p.k + R13_SQUARE * p.heavy))
        return o + _moved(e, wo - q.V - _bounds(B, e)[0])  # one stem between them: any more bites into both counters

    return _fit(_r13_pen(p, 0.82, 0.79, 0.9), 'cn', make, _r13_ink(p))


def _ij(o):
    from geom import L

    p = o.p
    m, _, y0, _ = o.comps['i'][1]
    dot_y = o.bounds[m][1] + y0  # i's
    q = _r13_pen(p, 0.82, 0.79, 0.92)
    V, ink, h, d = q.V, _r13_ink(p), p.H * (1 - 0.26 * p.heavy), p.dot * 0.84
    a, c = ink * 0.27, ink - max(V, d) / 2  # the two stems' middles
    e = ink * 0.27

    def draw(g, q):
        g.vstem(a - V / 2, 0, p.xh)
        g.hbar(a - e, a + e, 0, h).hbar(a - e, a, p.xh - h, h)
        rx, ry = ink * 0.27, (70 + p.V * 0.3) * 1.5
        y = p.desc + q.H / 2
        g.stroke([L((c, p.xh), (c, y + ry))] + g.arc(c - rx, y + ry, rx, ry, 0, -90) + [L((c - rx, y), (c - rx - 12, y))])
        g.hbar(c - ink * 0.25, c, p.xh - h, h)
        for x in (a, c):
            g.dot(x, dot_y, d)

    return _r13_draw(q, draw)


# Round 20: the caron of ď ť lay on the stem at every weight and size, a flag on the d and t. The letter is drawn narrower at the left of the
# cell and the caron stands clear of it at the right.
CARON_GAP = 34  # white between the stem and the caron's tail, its nearest point
CARON_INK = 548  # ink of letter and caron
CARON_W, CARON_LEN = (0.62, 0.52), 215  # the caron's head, of a dot at Regular and at Black, and its height
CARON_UP = 44  # the t's stands higher, and as short as its crossbar needs


def _beside_caron(letter, pen):
    def draw(o):
        p = o.p
        B = sys.modules['__main__']
        q = _r13_pen(p, *pen)
        d = p.dot * (CARON_W[0] + (CARON_W[1] - CARON_W[0]) * _GL.black_share(p))
        top, foot = (p.asc, 0) if letter == 'd' else (p.asc + CARON_UP, p.xh + CARON_GAP + 4)
        high = min(CARON_LEN, top - foot)
        caron = _r13_draw(q, lambda g, q: _GL.comma_shape(g, d, 0, top, high - d))
        x0, _, x1, _ = _bounds(B, caron)
        make = lambda q: _r13_draw(q, _GL.GLYPHS[letter][1])  # noqa: E731
        stem = lambda cs: max(t[0] for c in cs for t in _points(c) if t[1] > p.xh + 60)  # noqa: E731
        cs = _fit(q, 'cn', make, CARON_INK - CARON_GAP - (x1 - x0))
        return cs + _moved(caron, stem(cs) + CARON_GAP - x0)
    return draw


APPROX_PEN = 1.08  # ≈'s pen, of the ='s


def _approx(o):
    """≈ with the weight of = and ∞ (round 22). Two of the font's ~ were 95 thick at Regular against 70: a lone ~ is heavier on purpose."""
    w, cy, t = _GL._mathy(o.p)
    t *= APPROX_PEN
    d, a = (w * 0.3 + t * 0.5) / 2 + w * 0.02 * o.p.heavy, w * 0.16

    m = w * 0.04 * o.p.heavy  # Black's square ends reach past the cell

    def draw(g, q):
        for y in (cy + d, cy - d):
            g.stroke([('C', (m, y - a * 0.7), (w * 0.22, y + a * 2.4), (w * 0.78, y - a * 2.4), (w - m, y + a * 0.7))], w=t)

    return _r13_draw(o.p, draw)


CAP_PEN, LC_PEN = (0.81, 0.72, 0.93), (0.81, 0.79, 0.9)  # Љ Њ carry Ш's stem, љ њ about ш's and m's: three stems in the cell
R13 = {'uni0409': lambda o: _lje(o.p, o.p.cap, CAP_PEN, (0.18, 0.26)), 'uni040A': lambda o: _nje(o.p, o.p.cap, CAP_PEN, 0),
       'uni0459': lambda o: _lje(o.p, o.p.xh, LC_PEN, (0.18, 0.22), 0.1), 'uni045A': lambda o: _nje(o.p, o.p.xh, LC_PEN, 1),
       'approxequal': _approx, 'uni2116': _numero, 'IJ': _ij_cap, 'OE': _oe_cap, 'oe': _oe, 'ij': _ij,
       'uni010F': _beside_caron('d', (0.95, 0.86, 1)), 'uni0165': _beside_caron('t', (1, 0.9, 1)),
       **{n: (lambda o, n=n: _tonos_cap(o.p, n)) for n in TONOS_CAPS}}


def _redraw(outs):
    B = sys.modules['__main__']
    for o in outs:
        o.poly_middle = {}
        for n, (cs, middle) in {**{n: (draw(o), None) for n, draw in R13.items()}, **_poly_caps(o)}.items():
            b = _bounds(B, cs)
            dx = W / 2 - (b[0] + b[2]) / 2
            if middle is not None:
                o.poly_middle[n] = middle + dx
            o.contours[n] = _moved(cs, dx)
            o.bounds[n] = _bounds(B, o.contours[n])
            o.comps.pop(n, None)
            o.shift.pop(n, None)  # Bold: the line between two centred masters is centred
        for n, tonos in OXIA.items():  # the same character twice in Unicode: one outline
            o.comps[n] = [(tonos, 0.0, 0.0, 1)]
    _poly_refs(outs)


def _flatten(outs):
    B = sys.modules['__main__']
    _redraw(outs)
    for o in outs:
        # the spacing ` is a composite of gravecomb (shared with à è ...): drawn out here, where the glyph order already holds it
        if 'grave' in o.comps:
            cs = _outlines(o, 'grave', B)
            del o.comps['grave']
            k = 1 - GRAVE_HEAVY * o.p.heavy
            x0, y0, x1, y1 = _bounds(B, cs)
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            o.contours['grave'] = [B.transform_contour(c, lambda q: (cx + (q[0] - cx) * k, cy + (q[1] - cy) * k)) for c in cs]
            o.bounds['grave'] = _bounds(B, o.contours['grave'])
    names = sorted(n for n in _OVER - set(OXIA) - set(POLY_REFS) if all(n in o.comps for o in outs))
    for o in outs:
        cs = {n: _outlines(o, n, B) for n in names}
        for n in names:
            del o.comps[n]
            b = _bounds(B, cs[n])
            s = min(1.0, MAXW / (b[2] - b[0]))
            off = W / 2 - s * (b[0] + b[2]) / 2
            o.contours[n] = [B.transform_contour(c, lambda q, s=s, off=off: (s * q[0] + off, q[1])) for c in cs[n]]
            o.bounds[n] = (s * b[0] + off, b[1], s * b[2] + off, b[3])


def cell(o):
    """After centring: the box glyphs back on their own coordinates, the rules stretched to the cell's edges."""
    B = sys.modules['__main__']
    for n, cs in [*CELL_FIXED.items(), *_joined.pieces(o.p, _GL._mathy(o.p)).items()]:
        o.contours[n] = list(cs)
        o.bounds[n] = _bounds(B, cs)
        o.adv[n] = W
    for n in FULL_X:
        b = o.bounds[n]
        s, off = W / (b[2] - b[0]), -W * b[0] / (b[2] - b[0])
        o.contours[n] = [B.transform_contour(c, lambda q, s=s, off=off: (s * q[0] + off, q[1])) for c in o.contours[n]]
        o.bounds[n] = (0, b[1], W, b[3])


# ------------------------------------------------------------------------------------------------
# OpenType features (fonts/COMPARISON-openmono.md, cluster B; ideas only, nothing copied from OpenMono or Iosevka)
#
# B1, character variants, off by default: cv01 slashed zero (Sans's zero.slash, as the `zero` feature), cv02 single-storey a and
# cv03 tailed f (the engine's italic drawings, drawn upright), cv04 tailed l (Sans's own l, without Mono's slabs). Accented
# composites of a and l follow their base. Nothing new is drawn.

CV = {'cv02': ('a', 'Single-storey a'), 'cv03': ('f', 'Tailed f'), 'cv04': ('l', 'Tailed l without a serif'),
      'cv05': ('l', 'Slabbed l')}
CV01 = 'Slashed zero'
_CV_PAIRS = {}  # tag -> [(glyph, alternate)], filled by the first master (fea() runs after every master is drawn)


def _register_cv():
    import glyphs as GL

    def italic_drawing(fn):
        def draw(g, p):
            q = copy.copy(p)
            q.italic = True  # the italic's single-storey a and descending f, drawn upright: the slant is applied from p, not q
            _drawn_with(g, q, lambda: fn(g, q))
        return draw

    GL.glyph('a.cv02')(italic_drawing(GL.GLYPHS['a'][1]))
    GL.glyph('f.cv03')(italic_drawing(GL.GLYPHS['f'][1]))
    GL.glyph('l.cv04')(GL.GLYPHS['l'][1])  # Mono's slabs are added by name (_slabs), so this l keeps Sans's tail

    @GL.glyph('l.cv05')
    def slabbed(g, p):
        g.ht = 'a'  # all of it in _slabs


_register_cv()


def _cv_comps(o):
    """Accented a and l (á ą ĺ ľ ...) as composites of the alternate, each mark moved by its anchor's shift. Runs after mono():
    every glyph is centred in its cell, so a caron on `topright` (ľ ď ť) keeps the place it has beside the default letter, clear
    of the slabbed l's serif and so of the tailed l's stem (at the tailed l's own topright it touched the stem)."""
    for tag, (base, _) in CV.items():
        alt = f'{base}.{tag}'
        if alt not in o.contours or base not in o.anchors:
            continue
        pairs = [(base, alt)]
        ba, aa = o.anchors[base], o.anchors[alt]
        delta = {k: aa[k][0] - v[0] for k, v in ba.items() if k in aa and k != 'topright'}
        for n, parts in list(o.comps.items()):
            if parts[0][0] != base or abs(parts[0][1]) > 1e-6 or abs(parts[0][2]) > 1e-6 or n.endswith('.' + tag):
                continue
            new = [(alt, 0.0, 0.0, parts[0][3])]
            for g, ox, oy, a in parts[1:]:
                hit = [k for k, v in ba.items() if abs(v[0] - ox) < 0.5 and abs(v[1] - oy) < 0.5 and k in delta]
                k = hit[0] if hit else ('top' if oy > 0 else 'bottom')
                new.append((g, ox + delta.get(k, 0.0), oy, a))
            o.comps[f'{n}.{tag}'] = new  # created after mono(): Bold's mid_master lerps them, its mono() centres them as their base
            o.adv[f'{n}.{tag}'] = o.adv[n]
            pairs.append((n, f'{n}.{tag}'))
        _CV_PAIRS.setdefault(tag, pairs)


def _cv_fea():
    out = [f'\nfeature cv01 {{\n  cvParameters {{ FeatUILabelNameID {{ name "{CV01}"; }}; }};\n'
           '  sub [zero zero.dot.tf] by zero.slash;\n  sub [zero.pnum zero.dot] by zero.zero.pnum;\n} cv01;\n']
    for tag, (_, label) in CV.items():
        pairs = _CV_PAIRS.get(tag, [])
        if not pairs:  # the italic's a and f are cv02's and cv03's already
            continue
        out.append(f'\nfeature {tag} {{\n  cvParameters {{ FeatUILabelNameID {{ name "{label}"; }}; }};\n'
                   + ''.join(f'  sub {a} by {b};\n' for a, b in pairs) + f'}} {tag};\n')
    return ''.join(out)


# B3, reposition-only contextual alternates, on by default (calt): in the sequences below the first glyph's ink slides right
# to CALT_EDGE units from its cell's edge (`.nr`) and the last one's slides left (`.nl`), so `==` `->` `::` read as one sign
# while every glyph keeps its own 600 cell: cursor, selection and column counts are those of plain text. A middle glyph stays.
# The hyphen stays and grows to that edge (round 30). Each nudge is a composite of the plain glyph (no new outlines). A sequence inside a
# longer run of these characters
# (==== --> ///) is left alone. Not `||` (round 17): 50 units apart, under a pixel at 14 px, two bars read as one. Off with `font-feature-settings: "calt" 0`.
CALT_EDGE = 25  # the pair's gap is then 2 CALT_EDGE at every weight (the overflow check, _overflows, allows MARGIN / 2)
CALT_GLYPHS = {'=': 'equal', '<': 'less', '>': 'greater', '-': 'hyphen', '/': 'slash', '&': 'ampersand'}
CALT_OTHERS = ['exclam', 'colon', 'bar']  # never moved, but a sequence beside one is part of a longer run
# Mono major: not `::` `|>` `<|` `!=` `!==` either. At 12-13 px the closed pairs were a block of four dots, a D and a !-with-two-bars
# (the whitest column between them 39-156 of 255), and `!==` left a hole before it.
CALT_SEQS = ['===', '<=>', '<->', '==', '<=', '>=', '=>', '->', '<-', '//', '&&']
_CALT_STILL = {'equal', 'less', 'greater', 'hyphen'}  # of them, those the italic keeps upright
_NUDGED = {n + s for n in CALT_GLYPHS.values() for s in ('.nr', '.nl')}


def _nudge(o):
    B = sys.modules['__main__']
    for n in CALT_GLYPHS.values():
        x0, _, x1, _ = _comp_bounds(o, n, B)  # colon is a composite of the period
        # a composite base (colon) is referenced through its own components: a component that is itself a composite
        # fails Font Bakery's found-nested-components and trips some rasterizers
        parts = o.comps[n] if n in o.comps and n not in o.contours else [(n, 0.0, 0.0, 1)]
        for suffix, dx in (('.nr', max(0.0, W - CALT_EDGE - x1)), ('.nl', -max(0.0, x0 - CALT_EDGE))):
            # round 30: the hyphen grows toward its partner instead of moving (a second one over it), or `ptr ->next` left a hole after the r
            o.comps[n + suffix] = (parts if n == 'hyphen' else []) + [(g, gx + dx, gy, a) for g, gx, gy, a in parts]
        o.adv[n + '.nr'] = o.adv[n + '.nl'] = W


def _ss03_fea():
    glyph_of = {**CALT_GLYPHS, '!': 'exclam'}
    return '\n' + _joined.feature(glyph_of, '[' + ' '.join(sorted({*CALT_GLYPHS.values(), *CALT_OTHERS})) + ']')


LIG_GLYPHS = {'=': 'equal', '!': 'exclam', '<': 'less', '>': 'greater', '-': 'hyphen', ':': 'colon', '/': 'slash',
              '&': 'ampersand', '|': 'bar', '.': 'period', '?': 'question', '+': 'plus', '*': 'asterisk',
              '%': 'percent', '~': 'asciitilde', 'w': 'w'}


def _ss04_fea():
    base = list(LIG_GLYPHS.values())
    made = {}  # piece -> the characters it stands for (=== and !== begin with the same one)
    for s, pieces in LIG_SEQUENCES.items():
        for ch, piece in zip(s, pieces, strict=True):
            if piece != '-':
                made.setdefault(piece, set()).add(LIG_GLYPHS[ch])
    look = lambda piece: 'SS04_' + piece.replace('.', '_')  # noqa: E731
    lookups = [f'lookup {look(n)} {{\n' + ''.join(f'  sub {b} by {n};\n' for b in sorted(bs)) + f'}} {look(n)};\n' for n, bs in sorted(made.items())]
    run = set(base) | set(CALT_OTHERS) | _NUDGED | LIG_VARIANTS | set(_joined.NAMES)
    out = ['\n@ss04_run = [' + ' '.join(sorted(run)) + '];\n', *lookups,
           'feature ss04 {\n  featureNames { name "Drawn ligatures"; };\n  lookup SS04_SEQ {\n']
    for s in sorted(LIG_SEQUENCES, key=len, reverse=True):
        g = [LIG_GLYPHS[c] for c in s]
        marked = ' '.join(f"{n}'" for n in g)
        out.append(f'    ignore sub @ss04_run {marked}, {marked} @ss04_run;\n')
        out.append('    sub ' + ' '.join(f"{n}'" + (f' lookup {look(v)}' if v != '-' else '') for n, v in zip(g, LIG_SEQUENCES[s])) + ';\n')
    out.append('  } SS04_SEQ;\n} ss04;\n')
    return ''.join(out)


def _calt_fea():
    base = list(CALT_GLYPHS.values())
    seq = lambda s: [CALT_GLYPHS[c] for c in s]  # noqa: E731
    out = ['\n@calt_run = [' + ' '.join(sorted(set(base) | set(CALT_OTHERS) | _NUDGED)) + '];\n',
           'lookup CALT_NR {\n' + ''.join(f'  sub {n} by {n}.nr;\n' for n in base) + '} CALT_NR;\n',
           'lookup CALT_NL {\n' + ''.join(f'  sub {n} by {n}.nl;\n' for n in base) + '} CALT_NL;\n',
           'feature calt {\n  lookup CALT_SEQ {\n']
    for s in sorted(CALT_SEQS, key=len, reverse=True):  # longest first: the first rule that matches at a position wins
        g = seq(s)
        marked = ' '.join(f"{n}'" for n in g)
        out.append(f'    ignore sub @calt_run {marked}, {marked} @calt_run;\n')
        out.append(f"    sub {g[0]}' lookup CALT_NR " + ''.join(f"{n}' " for n in g[1:-1]) + f"{g[-1]}' lookup CALT_NL;\n")
    out.append('  } CALT_SEQ;\n} calt;\n')
    return ''.join(out)
