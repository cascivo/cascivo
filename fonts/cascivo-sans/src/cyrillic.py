"""Cyrillic: Russian, Ukrainian, Belarusian, Bulgarian, Serbian and Macedonian.

Letters that share a Latin shape (А В Е К М Н О Р С Т Х, а е о р с у х, Ѕ І Ј ...) are not
drawn here: they are composites of the Latin glyph (composites.CYR_ALIAS). The lowercase is the
grotesque small-cap form (в н т л п), drawn by the capital's own function at the x-height
(`_small`), as in Inter, Geist and Plex. The italic slants those, except и п т, which take the
cursive u n m forms as Plex's drawn italic does (Inter's sloped roman keeps them upright).
"""

import copy

import family
from geom import expand
from glyphs import _B, _K, _M, _N, _R, _S, _T, BOWL_NARROW, R11, L, _bowl_right, _kra, _m, _n, _s_extra, _u, _v, black_share, flat_pen, glyph, on_line, shoulder, u_arch


def _small(p, ratio):
    """Parameters under which a capital's drawing comes out as its small-cap lowercase."""
    pc = copy.copy(p)
    pc.cap = p.xh
    pc.cH = pc.cHd = p.nw * ratio - 2 * p.V  # so pc.Hw and pc.Hd are the lowercase width: a small-cap т reads p.Hd
    return pc


def _mirror(g, w):
    g.strokes = [st.transformed(lambda q: (w - q[0], q[1])) for st in g.strokes]
    g.sb = (g.sb[1], g.sb[0])


def _lighter(g, p):
    """Thinner horizontals for a lowercase that stacks three bars in an x-height (з я): at
    Black their counters closed, and Inter thins the same letters there."""
    for st in g.strokes:
        if st.w is None:
            st.pen = (p.V, p.H * (1 - 0.25 * p.heavy))


def _tail(p):
    return -(110 + p.V * 0.35)  # the descender of Д Ц Щ Џ: shorter than a letter's


def both(uc, lc, ratio=1.0):
    """Register fn(g, p, top, W, cap) as the capital and its lowercase."""

    def deco(fn):
        def upper(g, p):
            fn(g, p, p.cap, p.Hw, True)
            g.ht = 'c'

        def lower(g, p):
            fn(g, p, p.xh, p.nw * ratio, False)
            g.ht = 'x'

        glyph('uni%04X' % uc, uc)(upper)
        glyph('uni%04X' % lc, lc)(lower)
        return fn

    return deco


# --- reflected and small-cap forms of Latin capitals ------------------------------------------


@glyph('uni0418', 0x418)
def _I_cyr(g, p):
    """И: N reflected."""
    _N(g, p)
    _mirror(g, p.Hw)


@glyph('uni0438', 0x438)
def _i_cyr(g, p):
    if p.italic:
        _u(g, p)
        g.anchors = {}
        return
    pc = _small(p, 1.0)
    _N(g, pc)
    _mirror(g, pc.Hw)
    g.ht = 'x'


@glyph('uni042F', 0x42F)
def _Ya(g, p):
    """Я: R reflected, the leg kicking out to the left."""
    w = p.Hw * 0.98 * ((1 + 0.06 * p.heavy) if p.italic else 1)
    _R(g, p)
    _mirror(g, w)


# Round 11, YA_BLACK (Sans and Condensed): Black's я is this share wider, its bowl's side and bars these shares lighter, and the bowl's foot
# this share of the x-height lower (R's is at 0.44). Drawn as a small R its counter was a slit, 0.22x R's in Sans and 0.20x in Condensed.
YA_BLACK = (0.04, 0.12, 0.27, 0.05)
# Black Italic's bowl starts to turn this much further out (a share of its height's half): inside the pen its round was 15 units wide,
# and slanted it left the counter a beak at its lower left.
YA_ROUND = 0.2


@glyph('uni044F', 0x44F)
def _ya(g, p):
    if R11:
        _ya_open(g, p)
        return
    pc = _small(p, 0.98)
    w = pc.Hw * 0.98 * ((1 + 0.06 * p.heavy) if p.italic else 1)
    _R(g, pc)
    _mirror(g, w)
    _lighter(g, p)
    g.ht = 'x'


def _ya_open(g, p):
    # Follows _R's construction constants (0.98, BOWL_NARROW, 0.44, 0.03, 1.05, 0.1, 0.95, sb 0.12): change them there, change them here.
    wide, side, bar, low = (k * black_share(p) for k in YA_BLACK)
    pc = _small(p, 0.98)
    pc.H = p.H * (1 - bar)
    w = pc.Hw * (0.98 - BOWL_NARROW['R'] * p.heavy + wide) * ((1 + 0.06 * p.heavy) if p.italic else 1)
    pc.V = p.V * (1 - side)  # after pc.Hw, which counts its stems in pc.V
    pen = flat_pen(pc)
    g.vstem(0, 0, pc.cap)
    ym = pc.cap * (0.44 - low) + pc.H / 2
    xr = w - pen[0] / 2 - w * 0.03
    top = pc.cap - pc.H / 2
    rounder = YA_ROUND * black_share(p) if p.italic else 0.0
    cx = _bowl_right(g, p.V / 2, xr, top, ym, 1.05 + rounder) + rounder * (top - ym) / 2  # the leg stays where R's leaves the bowl
    g.strokes[-1].pen = pen
    g.diag(cx - p.V * 0.1, ym, w, 0, 'c', 'r', ws=0.95, caps=('b', 'h'))
    _mirror(g, w)
    g.sb = (0.12, 1)
    g.ht = 'x'


# Round 12, VE_BLACK (side, bars): Black's в stacks three bars in an x-height: with B's pen its two counters were 0.01x and 0.09x b's
VE_BLACK = (0.2, 0.3)


@glyph('uni0432', 0x432)
def _ve(g, p):
    side, bar = (k * black_share(p) for k in VE_BLACK)
    if family.NAME == 'serif':  # its bowls' pen is thin already (family.SMALL_BOWLS)
        side *= 0.5
    pc = _small(p, 0.98)
    w = pc.Hw
    pc.V, pc.H = p.V * (1 - side), p.H * (1 - bar)
    pc.cH = w - 2 * pc.V
    g.p = pc
    _B(g, pc)
    g.p = p
    bowls, g.strokes = g.strokes[1:], []  # the stem keeps its weight
    g.vstem(0, 0, pc.cap)
    g.strokes += bowls
    g.ht = 'x'


# Round 12, EM_BLACK (width, weight): Black's м is this share of its width wider and its four strokes this share lighter. An x-height
# leaves M's diagonals two thirds of the room to part in: with M's pen the middle was one dark mass, 0.84 ink in its box (M 0.70).
# Round 30: Sans's Regular is wider and lighter as well (EM_REGULAR): 532 units of ink beside Inter's 616, and 1.09 of н's stroke (0.98).
EM_REGULAR = (0.13, 0.06) if family.NAME == 'sans' else (0.0, 0.0)
EM_BLACK = (0.16, 0.08 if family.NAME == 'sans' else 0.15)  # round 21: Sans's was 0.89-0.92 of Inter's ink at 700-900


@glyph('uni043C', 0x43C)
def _em(g, p):
    wide, light = (a + (b - a) * black_share(p) for a, b in zip(EM_REGULAR, EM_BLACK))
    pc = _small(p, 0.98)
    pc.cH = pc.Hw * (1 + wide) - 2 * p.V  # so pc.Hw is the wider width
    _M(g, pc)
    for st in g.strokes:  # about their centrelines, so M's corners still meet
        st.pen = (p.V * (1 - light), p.H * (1 - light))
    g.ht = 'x'


@glyph('uni043D', 0x43D)
def _en(g, p):
    pc = _small(p, 1.0)
    w = pc.Hw
    g.vstem(0, 0, pc.cap).vstem(w - p.V, 0, pc.cap)
    g.hbar(p.V / 2, w - p.V / 2, pc.cap * 0.5 - p.bar / 2 + 4, h=p.bar)


@glyph('uni043F', 0x43F)
def _pe(g, p):
    if p.italic:
        _n(g, p)
        return
    w = p.nw
    g.vstem(0, 0, p.xh).vstem(w - p.V, 0, p.xh)
    g.hbar(p.V / 2, w - p.V / 2, p.xh - p.H)


@glyph('uni0442', 0x442)
def _te(g, p):
    if p.italic:
        _m(g, p)
        return
    _T(g, _small(p, 0.95))
    g.ht = 'x'


@glyph('uni041F', 0x41F)
def _Pe(g, p):
    w = p.Hw
    g.vstem(0, 0, p.cap).vstem(w - p.V, 0, p.cap)
    g.hbar(p.V / 2, w - p.V / 2, p.cap - p.H)
    g.ht = 'c'


# --- drawn in both cases --------------------------------------------------------------------


@both(0x413, 0x433, 0.98)
def _Ge(g, p, top, W, cap):
    w = W * 0.72
    g.vstem(0, 0, top).hbar(p.V / 2, w, top - p.H)
    g.sb = (1, 0.25)


@both(0x490, 0x491, 0.98)
def _Gheup(g, p, top, W, cap):
    """Ґ: Г with its bar's end turned up."""
    w = W * 0.72
    g.vstem(0, 0, top).hbar(p.V / 2, w - p.V / 2, top - p.H)
    g.vstem(w - p.V, top - p.H / 2, top + (150 if cap else 130))
    g.sb = (1, 0.6)


DE_BLACK = 0.08  # round 12: Black's д this share wider: an x-height tall, its counter was still a slit in Condensed


@both(0x414, 0x434, 1.06)
def _De(g, p, top, W, cap):
    """Д: a Л standing on a bar, the bar's ends dropping below the line."""
    V, H = p.V, p.H
    w = W * (1.06 + 0.12 * p.heavy + (0.0 if cap else DE_BLACK * black_share(p)))  # Black's counter closed to a slit at 1.06
    xl, xr = w * 0.16, w - V * 0.6
    g.vstem(xr - V, _tail(p), top)
    g.hbar(xl, xr - V / 2, top - H)
    g.diag(xl, top, V * 0.3, H / 2, 'l', 'l', ws=0.97, caps=('h', 'h'))  # as Л's leg, on the bar
    g.hbar(V / 2, xr - V / 2, 0)
    g.vstem(0, _tail(p), H)
    g.sb = (0.35, 0.35)


EL_BLACK = 0.1  # round 12: Black's л (and љ) is this share wider: 30 units of white between its legs in Sans, a hairline in Condensed


def _el_width(p, W, cap):
    return W * (1.02 + (0.0 if cap else EL_BLACK * black_share(p)))


@both(0x41B, 0x43B)
def _El(g, p, top, W, cap):
    """Л: a stem, and a leg that drops straight and curls out to a foot on the left, under one
    bar (Inter, Geist, Plex; a straight diagonal leg read as a lean beside Н and П)."""
    V, H = p.V, p.H
    w = _el_width(p, W, cap)
    xl = w * 0.22
    g.vstem(w - V, 0, top)
    g.hbar(xl, w - V / 2, top - H)
    x = xl + V / 2
    rx = x - V * 0.1
    ry = min(rx * 1.15, (top - H) * 0.6)
    cy = H / 2 + ry
    g.stroke([L((x, top), (x, cy))] + g.arc(x - rx, cy, rx, ry, 0, -90), caps=('b', 'b'))
    g.sb = (0.3, 1)


def _arms(g, p, top, x0, w):
    """K's arm and leg from a stem centred at x0, reaching to w."""
    a0, a1 = g.diag(x0, top * 0.36, w, top, 'c', 'r', ws=0.92, caps=('v', 'h'))
    t = 0.4
    j = (a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t)
    g.diag(j[0], j[1], w + 4, 0, 'c', 'r', ws=0.95, caps=('b', 'h'))


@both(0x416, 0x436, 1.04)
def _Zhe(g, p, top, W, cap):
    """Ж: two K halves back to back on one stem."""
    w = W * (1.42 + 0.1 * p.heavy)
    c = w / 2
    _arms(g, p, top, c, w)
    n = len(g.strokes)
    _arms(g, p, top, c, w)
    g.strokes[n:] = [st.transformed(lambda q: (w - q[0], q[1])) for st in g.strokes[n:]]
    g.vstem(c - p.V / 2, 0, top)
    g.sb = (0.1, 0.1)


# Black's з and ε, lowercase only (width, side, flats, square). The bowls' sides take a pen this share lighter: wider than their radius, it
# folded their inner edges into spikes (round 12). That left both at 0.74-0.77 of Inter's ink beside the figures, so round 21 gives the
# weight back where a fold can't form: this share of W wider, the flats this share of H heavier, the bowls squarer by this much of k.
# Mono's cell has more room beside them; Serif takes width alone, its italic's white under the upper bowl has none to give to the flats.
ZE_BLACK = {'mono': (0.2, 0.08, 0.2, 0.05), 'serif': (0.14, 0.05, 0.0, 0.0)}.get(family.NAME, (0.1, 0.12, 0.15, 0.05))


def ze_width(p, W, cap=False):
    return W * (0.86 + 0.04 * p.heavy + (0 if cap else ZE_BLACK[0] * black_share(p)))


@both(0x417, 0x437, 0.96)
def _Ze(g, p, top, W, cap):
    """З: the 3 at letter height and width."""
    _, light, flat, square = (0 if cap else k * black_share(p) for k in ZE_BLACK)
    V, H, k = p.V * (1 - light), p.H, p.k + square
    w = ze_width(p, W, cap)
    ym = top * 0.55
    cxu, cyu, rxu, ryu = g.box(w * 0.07, ym - H / 2, w * 0.95, top + p.ov, V)
    cxl, cyl, rxl, ryl = g.box(0, -p.ov, w, ym + H / 2, V)
    g.stroke(g.arc(cxu, cyu, rxu, ryu, 162 - p.ap, -90, k), caps=('b', 'b'), cut='h')
    g.hbar(w * 0.36 + (cxu - w * 0.36) * 0.5 * p.heavy, cxu + 2, ym - H / 2)
    g.stroke(g.arc(cxl, cyl, rxl, ryl, 90, -160 + p.ap, k), caps=('b', 'b'), cut='h')
    g.sb = (0.45, 0.62)
    if not cap:
        _lighter(g, p)
        for st, side in zip(g.strokes, (V, p.V, V)):
            st.pen = (side, st.pen[1] + H * flat)


@both(0x426, 0x446, 1.0)
def _Tse(g, p, top, W, cap):
    """Ц: П upside down, its bar running on into a short descender at the right."""
    V = p.V
    w = W
    g.vstem(0, 0, top).vstem(w - V, 0, top)
    xt = w + V * 0.45 + 20
    g.hbar(V / 2, xt - V / 2, 0)
    g.vstem(xt - V, _tail(p), p.H)
    g.sb = (1, 0.35)


@both(0x40F, 0x45F, 1.0)
def _Dzhe(g, p, top, W, cap):
    """Џ: П upside down with a descender from the middle of its bar."""
    w = W
    g.vstem(0, 0, top).vstem(w - p.V, 0, top)
    g.hbar(p.V / 2, w - p.V / 2, 0)
    g.vstem((w - p.V) / 2, _tail(p), p.H / 2)


def _sha(g, p, top, W, tail):
    V = p.V
    c = W * (0.7 if tail is None else 0.68) - V / 2
    w = 2 * c + V
    g.vstem(0, 0, top).vstem(c, 0, top).vstem(w - V, 0, top)
    if tail is None:
        g.hbar(V / 2, w - V / 2, 0)
    else:
        xt = w + V * 0.45 + 20
        g.hbar(V / 2, xt - V / 2, 0)
        g.vstem(xt - V, _tail(p), p.H)


@both(0x428, 0x448, 1.04)
def _Sha(g, p, top, W, cap):
    _sha(g, p, top, W, None)


@both(0x429, 0x449, 1.04)
def _Shcha(g, p, top, W, cap):
    _sha(g, p, top, W, True)
    g.sb = (1, 0.35)


CHE_FLOOR = 0.30
# Black's ч is this much wider (Inter's: 0.43 em at Regular, 0.51 at Black; ours 0.39, 0.47): the counter between its stems closed to
# 88 units, half of Inter's, too narrow for the join to read. Regular is unchanged (its advance is pinned).
CHE_HEAVY = 0.12


@both(0x427, 0x447, 0.96)
def _Che(g, p, top, W, cap):
    """Ч: an upside-down h: the u's arch (u_arch) hung from the top, its floor CHE_FLOOR of the height up (Inter's ч 0.31 x-heights)."""
    if family.ACTIVE:  # the sibling families keep their v1 arc (round 7 redrew Sans only)
        V, H = p.V, p.H
        w = W * 0.92
        a, b = V / 2, w - V / 2
        rx = (b - a) / 2
        ry = min(rx * 0.8, top * 0.3)
        cy = top * 0.36 - H / 2 + H / 2 + ry
        g.stroke([L((a, top), (a, cy))] + g.arc(a + rx, cy, rx, ry, 180, 346), taper=(1, 0.5))
        g.vstem(w - V, 0, top)
        g.sb = (0.9, 1)
        return
    w = W * 0.92 * (1 if cap else 1 + CHE_HEAVY * p.heavy)
    dy = top * CHE_FLOOR + p.ov * 0.4
    u_arch(g, p, w, top - dy, dy)
    g.vstem(w - p.V, 0, top)
    g.sb = (0.9, 1)


# Round 12, SOFT_BLACK: the small-cap bowl of Black's ь ъ ы љ њ is this share lighter at its side and in its bars, and stands this share of the
# x-height higher: with the capital's pen its counter was a pinhole, 0.03-0.15x b's (Regular's 0.35x). Serif's pen is thin already (family.SMALL_BOWLS).
SOFT_BLACK = (0.12, 0.24, 0.05)
# and the letters are these shares of the width wider: ь, ъ, ы
SOFT_WIDER = (0.06, 0.1, 0.13)


def _soft_bowl(g, p, top, x0, xr):
    """Ь's bowl from a stem centred at x0, its outer edge at xr."""
    black = 0.0 if top == p.cap else black_share(p)
    side, bar = (0.0, 0.0) if family.NAME == 'serif' else (k * black for k in SOFT_BLACK[:2])
    V, H = p.V * (1 - side), p.H * (1 - bar)
    _bowl_right(g, x0, xr - V / 2, top * (0.56 - 0.03 * p.heavy + SOFT_BLACK[2] * black), H / 2, 1.08, H)
    pen = g.strokes[-1].pen
    g.strokes[-1].pen = (V, pen[1])


def _soft_wider(p, cap, k):
    return 0.0 if cap else SOFT_WIDER[k] * black_share(p)


def _soft(g, p, top, x0, w):
    """Ь's stem at x0 and its bowl, half the letter's height, reaching w."""
    g.vstem(x0, 0, top)
    _soft_bowl(g, p, top, x0 + p.V / 2, w)


@both(0x42C, 0x44C, 0.96)
def _Soft(g, p, top, W, cap):
    _soft(g, p, top, 0, W * (0.9 + _soft_wider(p, cap, 0)))
    g.sb = (1, 0.62)


@both(0x42A, 0x44A, 0.96)
def _Hard(g, p, top, W, cap):
    xs = W * 0.26
    g.hbar(0, xs + p.V / 2, top - p.H)
    _soft(g, p, top, xs, xs + W * (0.86 + _soft_wider(p, cap, 1)))
    g.sb = (0.2, 0.62)


@both(0x42B, 0x44B, 0.96)
def _Yeru(g, p, top, W, cap):
    wb = W * (0.84 + _soft_wider(p, cap, 2))
    _soft(g, p, top, 0, wb)
    g.vstem(wb + W * 0.2, 0, top)


@both(0x409, 0x459, 1.0)
def _Lje(g, p, top, W, cap):
    """Љ: Л whose stem carries Ь's bowl."""
    _El(g, p, top, W, cap)
    w = _el_width(p, W, cap)
    _soft_bowl(g, p, top, w - p.V / 2, w + W * 0.66)
    g.sb = (0.12, 0.62)


@both(0x40A, 0x45A, 1.0)
def _Nje(g, p, top, W, cap):
    """Њ: Н whose bar runs on into Ь's bowl."""
    V, H = p.V, p.H
    w = W * 0.96
    ym = top * (0.56 - 0.03 * p.heavy + (0 if cap else SOFT_BLACK[2] * black_share(p)))
    g.vstem(0, 0, top).vstem(w - V, 0, top)
    g.hbar(V / 2, w - V / 2, ym - H / 2)
    _soft_bowl(g, p, top, w - V / 2, w + W * 0.66)
    g.sb = (1, 0.62)


def _ye(g, p, top, W, cap):
    """Є (and, reflected, Э): C with a bar through the middle."""
    w = W * ((1.1 + 0.07 * p.heavy) if cap else (1.04 + 0.02 * p.heavy))
    cx, cy, rx, ry = g.box(0, -p.ov, w, top + p.ov)
    o = p.ap + (22 if cap else 30)
    g.stroke(g.arc(cx, cy, rx, ry, o, 360 - o), caps=('b', 'b'), cut='h')
    g.hbar(cx - rx, cx + rx * 0.55, cy - p.bar / 2, h=p.bar)
    return w


@both(0x404, 0x454, 1.0)
def _Ye(g, p, top, W, cap):
    _ye(g, p, top, W, cap)
    g.sb = (0.62, 0.45)


@both(0x42D, 0x44D, 1.0)
def _E_rev(g, p, top, W, cap):
    w = _ye(g, p, top, W, cap)
    g.sb = (0.62, 0.45)
    _mirror(g, w)


@both(0x42E, 0x44E, 1.0)
def _Yu(g, p, top, W, cap):
    """Ю: a stem joined by a short bar to an O."""
    xo = p.V + W * (0.1 if cap else 0.08)
    wo = W * (1.08 if cap else 1.02)
    g.vstem(0, 0, top)
    g.hbar(p.V / 2, xo + p.V / 2, top / 2 - p.bar / 2, h=p.bar)
    g.oval(xo, -p.ov, xo + wo, top + p.ov)
    g.sb = (1, 0.62)


# --- capitals and lowercase drawn apart ---------------------------------------------------------


@glyph('uni0411', 0x411)
def _Be_uc(g, p):
    """Б: E's top bar over Ь."""
    w = p.Hw * 0.94
    _soft(g, p, p.cap, 0, w)
    g.hbar(p.V / 2, w * 0.92, p.cap - p.H)
    g.ht = 'c'
    g.sb = (1, 0.62)


@glyph('uni0431', 0x431)
def _be(g, p):
    """б: an o whose left side rises into a flag at the ascender."""
    w = p.nw * (1.1 - 0.05 * p.heavy)
    V, H = p.V, p.H
    g.oval(0, -p.ov, w, p.xh + p.ov)
    a = V / 2
    rx = w * 0.3
    ry = min(rx, (p.asc - p.xh * 0.55) * 0.5)
    yq = p.asc - H / 2 - ry
    g.stroke([L((a, p.xh * 0.5), (a, yq))] + g.arc(a + rx, yq, rx, ry, 180, 90) + [L((a + rx, p.asc - H / 2), (w * 0.9, p.asc - H / 2))], caps=('b', 'b'))
    g.ht = 'a'
    g.sb = (0.62, 0.62)


@glyph('uni0423', 0x423)
def _U_cyr(g, p):
    """У: Y whose right arm runs on to the baseline at the left."""
    w = p.Hw * (1.02 + 0.05 * p.heavy)
    a = g.diag(w, p.cap, w * 0.24, 0, 'r', 'c', ws=1.0, caps=('h', 'h'))
    yj = p.cap * 0.34
    g.diag(0, p.cap, on_line(*a, yj), yj, 'l', 'c', ws=1.0, caps=('h', 'b'))
    g.ht = 'c'
    g.sb = (0.08, 0.08)


@glyph('uni0424', 0x424)
def _Ef(g, p):
    """Ф: a wide O pierced by a stem."""
    w = p.Hw * (1.34 + 0.12 * p.heavy)
    g.oval(0, p.cap * 0.1, w, p.cap * 0.9)
    g.vstem((w - p.V) / 2, 0, p.cap)
    g.ht = 'c'
    g.sb = (0.62, 0.62)


@glyph('uni0444', 0x444)
def _ef(g, p):
    w = p.nw * (1.42 + 0.14 * p.heavy)
    g.oval(0, -p.ov, w, p.xh + p.ov)
    g.vstem((w - p.V) / 2, p.desc, p.asc)
    g.ht = 'a'
    g.sb = (0.62, 0.62)


def _djerv(g, p, x, top, hook, depth=0.62):
    """The arch of Ћ/Ђ (and ђ) from a stem centred at x: the h's shoulder (glyphs.shoulder); with `hook`, the leg curls below."""
    V, H = p.V, p.H
    w = p.nw * 0.98
    b = x + w - V
    if family.ACTIVE:  # the sibling families keep their v1 arc (round 7 redrew Sans only)
        a, rx = x, (b - x) / 2
        ry = rx * 0.93
        cy = top - H / 2 - ry
        if hook:
            rh = 70 + V * 0.3
            yh = p.desc * depth + H / 2 + rh * 1.15
            g.stroke(g.arc(a + rx, cy, rx, ry, 166, 0) + [L((b, cy), (b, yh))] + g.arc(b - rh, yh, rh, rh * 1.15, 0, -90) + [L((b - rh, yh - rh * 1.15), (b - rh - 12, yh - rh * 1.15))], taper=(0.5, 1))
        else:
            g.stroke(g.arc(a + rx, cy, rx, ry, 166, 0) + [L((b, cy), (b, 0))], taper=(0.5, 1))
        return b
    tail = None
    if hook:
        rh = 70 + V * 0.3

        def tail(b, cy):
            yh = p.desc * depth + H / 2 + rh * 1.15
            return [L((b, cy), (b, yh))] + g.arc(b - rh, yh, rh, rh * 1.15, 0, -90) + [L((b - rh, yh - rh * 1.15), (b - rh - 12, yh - rh * 1.15))]

    # Ћ's arch sits under the capital's bar, so its stem is shorter than the x-height: drawn as an x-height arch there
    shoulder(g, x - V / 2, b - V / 2, top, tail=tail, xh=None if top >= p.xh else top - p.ov * 0.4)
    return b


def _tshe(g, p, hook):
    V = p.V
    xs = p.Hw * 0.26
    g.hbar(0, xs * 2 + V, p.cap - p.H)
    g.vstem(xs, 0, p.cap - p.H / 2)
    _djerv(g, p, xs + V / 2, p.cap * 0.62, hook)
    g.ht = 'c'
    g.sb = (0.18, 1 if not hook else 0.6)


@glyph('uni040B', 0x40B)
def _Tshe(g, p):
    _tshe(g, p, False)


@glyph('uni0402', 0x402)
def _Dje(g, p):
    _tshe(g, p, True)


@glyph('uni0452', 0x452)
def _dje(g, p):
    """ђ: ħ whose leg curls below the line."""
    g.vstem(0, 0, p.asc)
    _djerv(g, p, p.V / 2, p.xh + p.ov * 0.4, True, 0.85)
    g.hbar(-50, p.V + 110, p.asc * 0.83 - p.H * 0.45, h=p.H * 0.9)
    g.ht = 'a'
    g.sb = (0.4, 0.6)



# --- the Cyrillic of Kazakh, Uzbek, Tatar, Bashkir, Tajik and Azerbaijani -------------------------
# Most are a base letter plus a piece: a tail at the foot (Қ Җ Ҳ) or off the stem (Ң Ҷ), a bar
# (Ғ Ұ) or a vertical stroke (Ҝ Ҹ). build.py composes them (composites.CYR_EXT); the pieces are
# drawn here.


def stem_tail_reach(p):
    """How far Ң's and Ҷ's tail reaches right of the stem's centre (as Ц's)."""
    return p.V * 0.45 + 20


def _piece(name, fn):
    @glyph(name)
    def _f(g, p):
        fn(g, p)
        g.mark = True


_piece('cyrtail.foot', lambda g, p: g.vstem(-p.V, _tail(p), p.H * 0.3))


def _stem_tail(g, p):
    e = stem_tail_reach(p)
    g.hbar(0, e, 0)
    g.vstem(e - p.V / 2, _tail(p), p.H)


_piece('cyrtail.stem', _stem_tail)


def _bar(x0, x1, y):
    return lambda g, p: g.hbar(x0(p), x1(p), y(p) - p.H * 0.45, h=p.H * 0.9)


_piece('cyrbar.Ge', _bar(lambda p: -p.V * 0.45 - 30, lambda p: p.V + p.Hw * 0.28, lambda p: p.cap * 0.46))
_piece('cyrbar.ge', _bar(lambda p: -p.V * 0.45 - 25, lambda p: p.V + p.nw * 0.3, lambda p: p.xh * 0.46))
_piece('cyrbar.Ue', _bar(lambda p: -p.Hw * 0.27, lambda p: p.Hw * 0.27, lambda p: p.cap * 0.3))
_piece('cyrbar.ue', _bar(lambda p: -p.nw * 0.3, lambda p: p.nw * 0.3, lambda p: -40))
_piece('cyrvbar.Ka', lambda g, p: g.line((0, p.cap * 0.24), (0, p.cap * 0.78), w=p.H * 1.1))
_piece('cyrvbar.ka', lambda g, p: g.line((0, p.xh * 0.2), (0, p.xh * 0.8), w=p.H * 1.1))
_piece('cyrvbar.Che', lambda g, p: g.line((0, p.cap * 0.14), (0, p.cap * 0.5), w=p.H * 1.1))
_piece('cyrvbar.che', lambda g, p: g.line((0, p.xh * 0.12), (0, p.xh * 0.5), w=p.H * 1.1))


@both(0x4E8, 0x4E9, 1.1)
def _Barred_O(g, p, top, W, cap):
    """Ө: O with a bar across its middle, touching both sides."""
    w = W * (1.17 if cap else 1.0) * (1 - 0.05 * p.heavy * (not cap))
    g.oval(0, -p.ov, w, top + p.ov)
    g.hbar(p.V / 2, w - p.V / 2, top / 2 - p.bar / 2, h=p.bar)
    g.sb = (0.62, 0.62)


@glyph('uni04BA', 0x4BA)
def _Shha(g, p):
    """Һ: the h at the cap height, its shoulder from about 0.6."""
    g.vstem(0, 0, p.cap)
    shoulder(g, 0, p.Hw * 0.94 - p.V, p.cap * 0.64)
    g.ht = 'c'


@glyph('uni04AF', 0x4AF)
def _ue(g, p):
    """ү: a v standing on a straight descender (Kazakh, Tatar, Bashkir)."""
    w = p.nw * 1.1
    c = w / 2
    g.diag(0, p.xh, c, 0, 'l', 'c', ws=0.97)
    g.diag(w, p.xh, c, 0, 'r', 'c', ws=0.97)
    g.vstem(c - p.V / 2, p.desc, 2)
    g.sb = (0.25, 0.25)


def _qa(g, p, draw, xs, top, cap):
    """Ҡ (Bashkir): К whose stem takes a bar out to the left at the top, as Ъ's."""
    draw(g, p)
    g.strokes = [st.transformed(lambda q: (q[0] + xs, q[1])) for st in g.strokes]
    g.hbar(0, xs + p.V / 2, top - p.H)
    g.sb = (0.2, g.sb[1])
    g.ht = 'c' if cap else 'x'


@glyph('uni04A0', 0x4A0)
def _Qa(g, p):
    _qa(g, p, _K, p.Hw * 0.26, p.cap, True)


@glyph('uni04A1', 0x4A1)
def _qa_lc(g, p):
    _qa(g, p, _kra, p.nw * 0.26, p.xh, False)


# --- local forms (locl) ----------------------------------------------------------------------
# Bulgarian prints the lowercase in its own, rounder forms, as IBM Plex does under `bg` (Inter and
# Geist do not): в г д ж з и й к л п т ц ш щ ю. Those that are a Latin or turned shape (д = g,
# и = u, к = k, п = n, т = m, ш = ɯ ...) are composites in build.py; the rest are drawn here.
# Serbian and Macedonian take a б whose top curls up to the left, like ð without its bar, and in
# the italic г д п т as ı̄ ɡ ū ш̄.


def _turn(g, w, h):
    g.strokes = [st.transformed(lambda q: (w - q[0], h - q[1])) for st in g.strokes]


@glyph('uni0432.loclBGR')
def _ve_bg(g, p):
    """в: a round β, its stem rising into a small bowl at the ascender and a larger one below."""
    V, H = p.V, p.H
    w = p.nw * 0.98
    a = V / 2
    ym = p.xh * 0.62
    rxt = (w * 0.86 - a) / 2
    ryt = (p.asc + p.ov * 0.4 - ym) / 2
    cyt = p.asc + p.ov * 0.4 - H / 2 - ryt
    g.stroke([L((a, 0), (a, cyt))] + g.arc(a + rxt, cyt, rxt, ryt, 180, -90), caps=('b', 'b'))
    # the lower bowl leaves from under the upper one and closes on the stem
    yj = cyt - ryt
    ry = (yj - H / 2) / 2
    rx = min(ry * 1.08, (w - V / 2 - a) * 0.75)
    cx = w - V / 2 - rx
    g.stroke([L((a + rxt * 0.5, yj), (cx, yj))] + g.arc(cx, (yj + H / 2) / 2, rx, ry, 90, -90) + [L((cx, H / 2), (a, H / 2))])
    g.ht = 'a'
    g.sb = (1, 0.62)


@glyph('uni0433.loclBGR')
def _ge_bg(g, p):
    """г: s reflected (ƨ)."""
    w = p.nw * (0.92 - 0.04 * p.heavy) + _s_extra(p) * 0.7  # the s's own width
    # the upright's join run in both styles: the italic s's shorter one is tuned to its own lean,
    # and reflected it folded at Black
    _S(g, p, w, p.xh, p.ov, run=34, run_up=16, close=26)
    g.sb = (0.55, 0.55)
    _mirror(g, w)
    if p.italic:
        # Reflected, the italic pen leans against the curve and the upper join folds at Black
        # whatever the width or pen; expanded with the upright pen, the outline is sheared
        # instead (a sloped roman, as Inter's whole italic is).
        g.raw += [c for st in g.strokes for c in expand(st, p.V, p.H)]
        g.strokes = []


@glyph('uni0436.loclBGR')
def _zhe_bg(g, p):
    """ж: its middle stem rises to the ascender."""
    W = p.nw * 1.04
    _Zhe(g, p, p.xh, W, False)
    w = W * (1.42 + 0.1 * p.heavy)
    g.vstem(w / 2 - p.V / 2, p.xh - p.H, p.asc)
    g.ht = 'a'


@glyph('uni0437.loclBGR')
def _ze_bg(g, p):
    """з: the З dropped below the line (ʒ)."""
    d = -p.desc * 0.55
    _Ze(g, p, p.xh + d, p.nw * (0.96 + 0.1 * p.heavy), False)  # taller than з: Black's upper bowl shut
    g.strokes = [st.transformed(lambda q: (q[0], q[1] - d)) for st in g.strokes]


@glyph('uni043B.loclBGR')
def _el_bg(g, p):
    """л: v turned over (ʌ)."""
    _v(g, p)
    w = p.nw * 1.10
    _turn(g, w, p.xh)


@glyph('uni0448.loclBGR')
def _sha_bg(g, p):
    """ш: m turned round (ɯ). Also the base of Serbian italic т (ш̄)."""
    _m(g, p)
    _turn(g, 2 * p.cn * 0.86 + 3 * p.V, p.xh)


@glyph('uni044E.loclBGR')
def _yu_bg(g, p):
    """ю: the stem rises to the ascender."""
    _Yu(g, p, p.xh, p.nw, False)
    g.strokes[0] = g.strokes[0].transformed(lambda q: (q[0], q[1] * p.asc / p.xh))
    g.ht = 'a'


@glyph('uni0431.loclSRB')
def _be_sr(g, p):
    """б: ð without its bar, the top curling up to the left."""
    w = p.nw * 1.06
    g.oval(0, -p.ov, w, p.xh * 0.92)
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.asc)
    g.stroke([L((cx + rx, p.xh * 0.4), (cx + rx, cy))] + g.arc(cx, cy, rx, ry, 0, 118), caps=('b', 'b'))
    g.ht = 'a'
    g.sb = (0.62, 0.62)
