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

import family as _hooks  # fonts/cascivo-sans/src/family.py: the override decorator
import glyphs as _GL

NAME = 'Cascivo Mono'
PS = 'CascivoMono'
MAX_ERR = 1.0  # cu2qu tolerance (build.MAX_ERR, Sans 2.5): at 2.5 units the Black rounds showed flats and kinks in 136 px headlines
ITALIC = False
# static TTFs beside the variable font, for apps that ignore variable fonts (COMPARISON-openmono.md C3; test_qa.STATICS)
STATICS = (('Thin', 100), ('Light', 300), ('Regular', 400), ('Medium', 500), ('Bold', 700), ('Black', 900))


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


def tune(p):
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


def _slabs(g, p, name):
    h = p.H * (1 - 0.26 * p.heavy)
    V = getattr(g, 'stem_v', p.V)  # the r draws its own lighter stem (_lighter)
    e = max(70.0, (420 - V) / 2)  # serif reach a side of the stem: the foot is ~420 units at every weight
    if name == 'dotlessi':
        g.hbar(-e, V + e, 0, h)
        g.hbar(-e * 0.85, V / 2, p.xh - h, h)
    elif name == 'l':
        g.strokes = []
        g.vstem(0, 0, p.asc)
        g.hbar(-e, V + e, 0, h)
        g.hbar(-e * 0.85, V / 2, p.asc - h, h)
        g.anchors.pop('top_x', None)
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


F_WIDE, T_WIDE = 2.2, 1.6  # t's foot curve folds (a kink) past 1.6
_wider('f', 'cn', F_WIDE)
_wider('t', 'cn', T_WIDE)
# Round 10: the f's crossbar ran 120 units left of the stem and 176 right at Regular (76 / 144 at Black); JetBrains Mono's is about
# even, and the short left arm read as a hook-heavy f leaning right in `fn`, `if`. F_BAR_LEFT more units on the left.
# Round 16: 40 -> 60. At 40 the left/right arm ratio was 0.91 at Regular, 0.81 at Black (JetBrains Mono ~1.0); 60 brings Regular
# to ~1.0 and Black to ~0.95.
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
BRACE_PEN = 0.7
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
    _vee(g, _pen(p, 0.99 - 0.04 * p.heavy), INK_CAP, p.cap, p.cap * (0.66 - 0.04 * p.heavy), 0.9)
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


# Round 8: the 1 l I j / # read lost or blotted in the cell beside JetBrains Mono (ink at Regular: I 299 units wide, theirs 390;
# 1 265, theirs 450; j 256, theirs 366; / 0.63 of their ink, # at Black 1.52 of theirs)
# Round 10: ~ was 0.69-0.73x JetBrains Mono's ink at every weight (0.46x at Thin): a thin wave beside heavier operators in `~z`,
# `~/.config`. TILDE_PEN x the pen (less TILDE_BLACK at Black). The straight quotes were 0.75x at Regular and 0.44x at Thin (Black already 0.96x): QUOTE_PEN x
# the pen, fading to none at Black.
TILDE_PEN = 1.3
TILDE_BLACK = 0.15  # Black's wave at the full 1.3 swelled into a bow tie with spiked ends
QUOTE_PEN = 1.2


def _heavier(name, k):
    import glyphs as GL

    orig = GL.GLYPHS[name][1]

    @_hooks.override(name)
    def draw(g, p):
        q = _pen(p, k(p))
        _drawn_with(g, q, lambda: orig(g, q))


_heavier('asciitilde', lambda p: TILDE_PEN - TILDE_BLACK * p.heavy)
for _n in ('quotesingle', 'quotedbl'):
    _heavier(_n, lambda p: 1 + (QUOTE_PEN - 1) * (1 - p.heavy))

I_INK = 380  # I's slabs: the serifs both sides make it the I beside l (one-sided top slab) at 12 px, and it no longer floats in the cell
ONE_FLAG = 1.35  # the 1's flag stretched this much leftward of its stem: a stub flag read as l's slab at 12 px
J_TAIL = 1.6  # the j's hook radius x Sans's: its tail reaches under the left half of the cell, as i's slab does
HASH_LIGHT = 0.18  # # at Black: four strokes at the full pen filled it into a block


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


SLASH_W, SLASH_Y0, SLASH_Y1, SLASH_WS = 430, -150, 800, 0.8  # round 8: 0.66 -> 0.8, / was 0.63 of JetBrains Mono's ink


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


# hyphen 0.49 of the cell (JetBrains Mono's 0.53, Plex's 0.48), en dash 0.70, em dash the whole cell (FULL_X): three distinct lengths
_hooks.override('hyphen')(_dash(lambda p: 270 + p.V * 0.3))
_hooks.override('endash')(_dash(lambda p: 420))
_hooks.override('emdash')(_dash(lambda p: 520))


BAR_K = 0.74  # round 6: at 0.9 of the stem, over the whole line box, | outweighed every letter beside it (`|n|`, `il1I|`)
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


def _load_box():
    spec = importlib.util.spec_from_file_location('cascivo_mono_box', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'box.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


BOX = {f'uni{cp:04X}': cs for cp, cs in _load_box().glyphs().items()}


def _load_icons():
    spec = importlib.util.spec_from_file_location('cascivo_mono_icons', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icons.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ICONS = {f'uni{cp:04X}': cs for cp, cs in _load_icons().glyphs().items()}
CELL_FIXED = {**BOX, **ICONS}  # glyphs drawn on their own cell coordinates, not centred by mono()


def _load_ligatures():
    spec = importlib.util.spec_from_file_location('cascivo_mono_ligatures', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ligatures.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


LIG = _load_ligatures()
LIG.register()  # registers the .lig* variant glyphs with the engine
LIG_VARIANTS = set(LIG.VARIANTS)  # names of all drawn ligature variants
LIG_SEQUENCES = dict(LIG.SEQUENCES)  # sequence -> [variant name per position]
LIG_REPOSITION_ONLY = set(LIG.REPOSITION_ONLY)


def _register_box():
    import glyphs as GL

    for name, cs in CELL_FIXED.items():
        cp = int(name[3:], 16)

        def draw(g, p, cs=cs):
            g.raw += cs
            g.tab = True

        GL.glyph(name, cp)(draw)


_register_box()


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

CHECK_W = 500  # ✓ ✗ ink width (JetBrains Mono's ✓ about 0.8 of the cell)
BALLOT_H = 600  # ✗'s height: above the x-height (570), under the cap height (730)


def _marks():
    """✓ U+2713 and ✗ U+2717: test runners, linters and CLI status lines print them; they were tofu."""
    import glyphs as GL

    def check(g, p):
        top, w = p.cap * 1.02, CHECK_W
        xv = w * 0.36  # the vertex: a short left arm, a long right one
        g.diag(0, p.cap * 0.52, xv, 0, 'l', 'c', ws=0.9)
        g.diag(w, top, xv, 0, 'r', 'c', ws=0.9)
        g.ht = 'c'

    def ballot(g, p):
        # tilted and smaller than the capital, between the x-height and the cap height (JetBrains Mono's sits there too): a
        # cap-height cross read as X in `// fail ✗`
        w, top = CHECK_W * 0.8, BALLOT_H
        g.diag(w * 0.06, top * 0.96, w, 0, 'l', 'r', ws=0.9)
        g.diag(w, top * 1.04, 0, top * 0.04, 'r', 'l', ws=0.9)
        g.ht = 'c'

    GL.glyph('uni2713', 0x2713)(check)
    GL.glyph('uni2717', 0x2717)(ballot)


_marks()


def fea(text):
    # kerning is meaningless on one advance; kern_fea is also stubbed out in _patch
    return re.sub(r'feature kern \{.*?\} kern;', '', text, flags=re.S) + _cv_fea() + _calt_fea()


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


LATIN_TERMINAL = (',U+2260,U+2713,U+2717,U+2264-2265,U+2500-259F,U+E0B0-E0B3'
                  ',U+E0A0-E0A3,U+E0B4-E0B7,U+E0C0-E0C1'
                  ',U+E603-E606,U+E608-E60C,U+E60E,U+E613-E615,U+E617,U+E619-E620,U+E61F'
                  ',U+E646,U+E702,U+E704,U+E709,U+E70F,U+E711-E712,U+E718'
                  ',U+E71C-E71E,U+E723-E724,U+E732,U+E736-E738,U+E73A,U+E73C-E73E,U+E73F'
                  ',U+E749,U+E74E,U+E754-E755,U+E760,U+E767'
                  ',U+E76D-E76E,U+E776,U+E77D,U+E798,U+E7A4,U+E7A8'
                  ',U+E7AD,U+E7B0,U+E7B2,U+E7BA,U+E7C4-E7C5,U+E7CF,U+E7D9'
                  ',U+E7EB,U+E7F1,U+E80B,U+E81B,U+E81D,U+E83A'
                  ',U+E8B7,U+E8BD,U+E8CA,U+E8DA-E8DC'
                  ',U+F002,U+F00C-F00D,U+F011,U+F013,U+F015-F016,U+F017,U+F023-F024'
                  ',U+F060-F063,U+F07B-F07C,U+F0C2,U+F0E7,U+F120-F121,U+F135,U+F15B'
                  ',U+F1C0,U+F1EB,U+F233,U+F401,U+F407,U+F417-F419')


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
        before = {n: [c for c in cs] for n, cs in m.contours.items()}
        mono(m, scale=False, keep=own | set(CELL_FIXED) | _NUDGED | LIG_VARIANTS)  # the calt nudges are lerped already; centring would undo them
        # build_glyf ignores Bold's own contours (outside BOLD_OWN): carry the centring as o.shift
        sh = {}
        for n, cs in m.contours.items():
            if n in own or not cs or cs is before[n]:
                continue
            b0 = _bounds(B, before[n])
            b1 = _bounds(B, cs)
            sh[n] = round(b1[0] - b0[0])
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
        _flatten(outs)
        return orig_glyf(outs, order)

    B.build_glyf = build_glyf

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

    orig_save = B._save_woff2
    B._save_woff2 = save_woff2


# Round 7: Sans's proportional ( ) [ ] { } sat in the 600 cell at 0.31-0.45 of it (JetBrains Mono's 0.41-0.72): `{}` and `()`
# read as slivers in code. Widened without thickening a stem: brackets and braces lengthen only the points outside their stems
# (arms, hooks, the brace's cusp), parens bend (the middle moves out, the tips stay). All six also reach higher, toward JetBrains
# Mono's -120..840: ink here from -161..751 to about -173..807.
BRACKET_ARM = 55  # units added to [ ] arms
BRACE_REACH = 62  # units added to { } hooks and cusp, each side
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

        def f(q, side=side, d=d, x0=x0, w=w, ym=ym, hh=hh):
            x, y = q[0], q[1]
            if side == 'bend':
                x += d * (1 - ((y - ym) / hh) ** 2)
            else:
                t = (x - x0) / w
                if t > 0.7 and side >= 0:
                    x += d
                elif t < 0.3 and side <= 0:
                    x -= d
            return (x, y * DELIM_TALL)  # about the baseline: the reach goes mostly up, where theirs does
        o.contours[n] = [B.transform_contour(c, f) for c in cs]
        o.bounds[n] = _bounds(B, o.contours[n])
    cs = o.contours.get('one')
    if cs:
        # the stem's left edge is the leftmost point under mid-height; only the flag lies left of it
        xl = min(q[0] for c in cs for q in _points(c) if q[1] < o.p.cap / 2)
        o.contours['one'] = [B.transform_contour(c, lambda q, xl=xl: (xl - (xl - q[0]) * ONE_FLAG if q[0] < xl else q[0], q[1])) for c in cs]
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


def _redraw_ligatures(o):
    """Re-draw the ligature variants at their designed coordinates.

    draw_master() shifts every g.tab glyph by dx = (fig_adv - ink_width)/2 - xmin to centre it in
    fig_adv (577, not 600). mono() then skips these glyphs (they are in keep), so the shift stands:
    a bar drawn 0..600 landed at -11..589. Re-drawing here puts the ink back on its designed
    coordinates; mono() has already run, so nothing moves it again."""
    import glyphs as GL
    from geom import expand

    B = sys.modules['__main__']
    p = o.p
    for name in LIG_VARIANTS:
        if name not in GL.GLYPHS:
            continue
        _, fn = GL.GLYPHS[name]
        g = GL.G(p)
        fn(g, p)
        cs = []
        for s in g.strokes:
            cs += expand(s, p.V, p.H)
        cs += g.raw
        if not cs:
            continue
        o.contours[name] = cs
        o.bounds[name] = _bounds(B, cs)
        o.adv[name] = W
        o.kind[name] = 'tab'


def master(o):
    _patch()
    _turned_quotes(o)
    _lslash_bar(o)
    _delims(o)
    mono(o, keep=set(CELL_FIXED) | LIG_VARIANTS)
    cell(o)
    _redraw_ligatures(o)
    _cv_comps(o)
    _OVER.update(n for n in o.comps if _overflows(o, n))
    _nudge(o)
    for n in LIG_VARIANTS:  # drawn variants keep the one advance like every spacing glyph
        if n in o.contours or n in o.comps:
            o.adv[n] = W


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


def _flatten(outs):
    B = sys.modules['__main__']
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
    names = sorted(n for n in _OVER if all(n in o.comps for o in outs))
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
    """After centring: the box and icon glyphs back on their own coordinates, the rules stretched to the cell's edges."""
    B = sys.modules['__main__']
    for n, cs in CELL_FIXED.items():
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

CV = {'cv02': ('a', 'Single-storey a'), 'cv03': ('f', 'Tailed f'), 'cv04': ('l', 'Tailed l (as in Cascivo Sans)')}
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
        out.append(f'\nfeature {tag} {{\n  cvParameters {{ FeatUILabelNameID {{ name "{label}"; }}; }};\n'
                   + ''.join(f'  sub {a} by {b};\n' for a, b in pairs) + f'}} {tag};\n')
    return ''.join(out)


# B3, reposition-only contextual alternates, on by default (calt): in the sequences below the first glyph's ink slides right
# to CALT_EDGE units from its cell's edge (`.nr`) and the last one's slides left (`.nl`), so `==` `->` `::` read as one sign
# while every glyph keeps its own 600 cell: cursor, selection and column counts are those of plain text. A middle glyph stays.
# Each nudge is a composite of the plain glyph (no new outlines). A sequence inside a longer run of these characters
# (==== --> ///) is left alone. Off with `font-feature-settings: "calt" 0`.
CALT_EDGE = 25  # the pair's gap is then 2 CALT_EDGE at every weight (the overflow check, _overflows, allows MARGIN / 2)
CALT_GLYPHS = {'=': 'equal', '!': 'exclam', '<': 'less', '>': 'greater', '-': 'hyphen', ':': 'colon', '/': 'slash',
               '&': 'ampersand', '|': 'bar', '.': 'period', '?': 'question', '+': 'plus', '*': 'asterisk',
               '%': 'percent', '~': 'asciitilde', 'w': 'w'}
CALT_SEQS = ['<!--', '!==', '===', '<=>', '<->', '<<<', '>>>', '...', '..<', '->>', '-->', '///', '|||', ':::',
             '::=', '+++', '***', '---', '==>', '<~~', '&&=', '||=',
             '==', '!=', '<=', '>=', '=>', '->', '<-', '::', '//', '&&', '||', '|>', '<|',
             '<<', '>>', '<>', '..', '??', '?.', '?:', '++', '**', '/*', '*/', '+=', '-=', '*=', '/=', ':=',
             '--', '%%', '~>', '<~', 'www']
_NUDGED = {n + s for n in CALT_GLYPHS.values() for s in ('.nr', '.nl')}


def _nudge(o):
    B = sys.modules['__main__']
    for n in CALT_GLYPHS.values():
        x0, _, x1, _ = _comp_bounds(o, n, B)  # colon is a composite of the period
        # a composite base (colon) is referenced through its own components: a component that is itself a composite
        # fails Font Bakery's found-nested-components and trips some rasterizers
        parts = o.comps[n] if n in o.comps and n not in o.contours else [(n, 0.0, 0.0, 1)]
        for suffix, dx in (('.nr', max(0.0, W - CALT_EDGE - x1)), ('.nl', -max(0.0, x0 - CALT_EDGE))):
            o.comps[n + suffix] = [(g, gx + dx, gy, a) for g, gx, gy, a in parts]
        o.adv[n + '.nr'] = o.adv[n + '.nl'] = W


def _calt_fea():
    """Round 15: sequences with drawn variants (LIG_SEQUENCES) substitute to the .lig* glyphs;
    the rest (LIG_REPOSITION_ONLY, currently just &&) keep round 13's .nr/.nl repositioning.
    Every output keeps the 600 advance; runs inside longer operator runs are left alone."""
    base = list(CALT_GLYPHS.values())
    seq = lambda s: [CALT_GLYPHS[c] for c in s]  # noqa: E731
    # one lookup per variant glyph, so a sequence rule can name the exact substitution per position
    lookups = []
    for name in sorted(LIG_VARIANTS):
        base_name = LIG.VARIANTS[name][0]
        lookups.append(f'lookup {name.replace(".", "_")} {{\n  sub {base_name} by {name};\n}} {name.replace(".", "_")};\n')
    out = ['\n@calt_run = [' + ' '.join(sorted(set(base) | _NUDGED | LIG_VARIANTS)) + '];\n',
           'lookup CALT_NR {\n' + ''.join(f'  sub {n} by {n}.nr;\n' for n in base) + '} CALT_NR;\n',
           'lookup CALT_NL {\n' + ''.join(f'  sub {n} by {n}.nl;\n' for n in base) + '} CALT_NL;\n']
    out += lookups
    out.append('feature calt {\n  lookup CALT_SEQ {\n')
    for s in sorted(CALT_SEQS, key=len, reverse=True):  # longest first: the first rule that matches at a position wins
        g = seq(s)
        marked = ' '.join(f"{n}'" for n in g)
        out.append(f'    ignore sub @calt_run {marked}, {marked} @calt_run;\n')
        if s in LIG_SEQUENCES:
            variants = LIG_SEQUENCES[s]
            rules = []
            for i, (bn, vn) in enumerate(zip(g, variants)):
                lookup = vn.replace('.', '_')
                rules.append(f"{bn}' lookup {lookup}")
            out.append(f"    sub {' '.join(rules)};\n")
        else:
            out.append(f"    sub {g[0]}' lookup CALT_NR " + ''.join(f"{n}' " for n in g[1:-1]) + f"{g[-1]}' lookup CALT_NL;\n")
    out.append('  } CALT_SEQ;\n} calt;\n')
    return ''.join(out)
