"""Greek: monotonic Greek, with tonos and dialytika.

Capitals and lowercase that are a Latin or Cyrillic shape (Α Β Γ Ε Ζ Η Ι Κ Μ Ν Ο Π Ρ Τ Υ Φ Χ,
γ κ μ ν ο) are composites of that glyph (composites.GREEK_ALIAS), and δ is the o under a neck of its own
(deltaneck). The rest are drawn here, after Inter and IBM Plex: an ɑ-shaped α, a β with two bowls on a descending stem, a tailed ι, τ
and ς, and the round υ ψ ω.
"""

import family
from cyrillic import _mirror, _Ze, ze_width
from geom import C, L, expand, orient, seg_tangent
from glyphs import GLYPHS, G, _bowl_lc, _bowl_right, black_share, comma_shape, flat_pen, glyph, m_tilde, on_line, shoulder, thin_blend


def _iota_stroke(g, p, x, top):
    """A stem from `top` that turns right into a short tail at the baseline (ι, τ)."""
    a = x + p.V / 2
    rx = 70 + p.V * 0.5
    ry = rx * 1.05
    cy = -p.ov * 0.4 + p.H / 2 + ry
    g.stroke([L((a, top), (a, cy))] + g.arc(a + rx, cy, rx, ry, 180, 290), caps=('b', 'b'))


DELTA_FLAG = 0.4  # the most of the room between the bowl and the ascender that δ's flag may fill: Black's full pen closed it
DELTA_WAIST, DELTA_CURL = (0.14, 0.05), (0.6, 0.52)  # where the neck crosses the bowl's top and how low its curl leans, in that room,
# at Regular and Black. Higher, the curl's inner edge folded in Caption, whose x-height leaves the least room
DELTA_TAIL = 0.6  # the neck's pen where it ends inside the bowl's side, over its own


@glyph('deltaneck')
def _delta(g, p):
    """δ's neck, a component over the o (build.add_composites): a flag at the ascender, then down over the bowl and into its right
    side. δ was the Serbian б, a ∂, until round 18. The tail thins, so that it ends within the bowl's stroke: at the full pen it
    stood out into Black's rounder counter as a step."""
    w = p.nw * (1.1 - 0.05 * p.heavy)  # as o
    h, room = p.heavy, p.asc - p.xh
    H = min(p.H, room * DELTA_FLAG)
    V = p.V * (H / p.H) ** 0.8
    top = p.asc - H / 2
    y_waist, y_curl = (p.xh + room * (reg + (black - reg) * h) for reg, black in (DELTA_WAIST, DELTA_CURL))
    waist, side = (w * (0.46 - 0.04 * h), y_waist), w - p.V / 2
    g.stroke([L((w * (0.86 + 0.02 * h), top), (w * 0.5, top)), C((w * 0.5, top), (w * 0.08, top), (w * 0.12, y_curl), waist),
              C(waist, (w * 0.74, p.xh * (0.93 - 0.06 * h)), (side, p.xh * 0.75), (side, p.xh / 2))], pen=(V, H), taper=(1.0, DELTA_TAIL), caps=('s', 'b'))
    g.ht = 'a'
    g.sb = (0, 0)
    g.anchors['mk_bowl'] = (0, 0)  # the bowl's left edge


# --- capitals -----------------------------------------------------------------------------------


@glyph('uni0394', 0x394)
def _Delta(g, p):
    w = p.Hw * (1.12 + 0.12 * p.heavy)
    c = w / 2
    ws = 1.0 - 0.03 * p.heavy
    g.diag(0, 0, c, p.cap, 'l', 'c', ws=ws)
    g.diag(w, 0, c, p.cap, 'r', 'c', ws=ws)
    g.hbar(0, w, 0)
    g.ht = 'c'
    g.sb = (0.08, 0.08 + (0.45 if p.italic else 0) * p.heavy)  # the italic's foot slants out, as Z's


@glyph('uni039B', 0x39B)
def _Lambda(g, p):
    w = p.Hw * (1.08 + 0.1 * p.heavy)
    c = w / 2
    g.diag(0, 0, c, p.cap, 'l', 'c', ws=1.0 - 0.03 * p.heavy)
    g.diag(w, 0, c, p.cap, 'r', 'c', ws=1.0 - 0.03 * p.heavy)
    g.ht = 'c'
    g.sb = (0.08, 0.08)


@glyph('uni0398', 0x398)
def _Theta(g, p):
    w = p.Hw * 1.17
    g.oval(0, -p.ov, w, p.cap + p.ov)
    g.hbar(w * 0.3, w * 0.7, p.cap / 2 - p.bar / 2, h=p.bar)
    g.ht = 'c'
    g.sb = (0.62, 0.62)


@glyph('uni039E', 0x39E)
def _Xi(g, p):
    w = p.Hw * 0.9
    g.hbar(0, w, p.cap - p.H).hbar(w * 0.1, w * 0.9, p.cap / 2 - p.H / 2).hbar(0, w, 0)
    g.ht = 'c'
    g.sb = (0.4, 0.4)


@glyph('uni03A3', 0x3A3)
def _Sigma(g, p):
    """Σ: two bars and one outline over both diagonals. Two strokes with square ends met in a bite on the right, and Serif's thick one stood out
    over its thin one on the left (round 13): here each side runs to the point where the two strokes' edges cross."""
    w = p.Hw * 0.92
    xm = w * 0.52
    mid = p.cap / 2
    g.hbar(0, w, p.cap - p.H).hbar(0, w, 0)
    serif = family.NAME == 'serif'
    thin = {'w': max(p.H * family.get('THIN_DIAG')[0], p.V * family.get('THIN_DIAG')[1])} if serif else {}
    g.diag(0, p.cap - p.H / 2, xm, mid, 'l', 'r', ws=0.95, exact=(True, True))
    g.diag(xm, mid, 0, p.H / 2, 'r', 'l', ws=0.95, exact=(True, True), **thin)
    upper, lower = g.strokes[-2:]
    s = p.slant
    lean = lambda q: (q[0] + s * q[1], q[1])  # noqa: E731  the pen sees the italic's slant, so its edges are read off the slanted strokes

    def edges(st):
        """The stroke's left and right edges, each from its end on a bar to its end at the join."""
        out = expand(st.transformed(lean, slant=s), p.V, p.H)[0]
        sides = sorted((sorted(e[1:], key=lambda q: -abs(q[1] - mid)) for e in out if abs(e[1][1] - e[2][1]) > p.cap / 4), key=lambda e: e[0][0])
        return sides[0], sides[-1]

    (ul, ur), (ll, lr) = edges(upper), edges(lower)
    pts = [ul[0], ur[0], _cross(ur, lr), lr[0], ll[0], _cross(ul, ll)]
    pts = [(x - s * y, y) for x, y in pts]
    g.raw.append(orient([L(q, t) for q, t in zip(pts, pts[1:] + pts[:1])], outer=True))
    if serif:  # its arms are planned from the strokes (family._arm_ends): the diagonals stay, thin, inside the outline
        upper.w = lower.w = min(p.V, p.H) * 0.4
    else:
        del g.strokes[-2:]
    g.ht = 'c'
    g.sb = (0.35, 0.35)


def _cross(a, b):
    """Where the lines through two edges cross."""
    (x0, y0), (x1, y1) = a
    (x2, y2), (x3, y3) = b
    ma, mb = (x1 - x0) / (y1 - y0), (x3 - x2) / (y3 - y2)
    y = (x2 - x0 + ma * y0 - mb * y2) / (ma - mb)
    return x0 + ma * (y - y0), y


def _cup(g, p, w, top, bottom):
    """A U whose bowl reaches down to `bottom` (Ψ, υ, ψ)."""
    a, b = p.V / 2, w - p.V / 2
    rx = (b - a) / 2
    ry = min(rx * 0.95, (top - bottom) * 0.6)
    cy = bottom + p.H / 2 + ry
    g.stroke([L((a, top), (a, cy))] + g.arc(a + rx, cy, rx, ry, 180, 360) + [L((b, cy), (b, top))])


@glyph('uni03A8', 0x3A8)
def _Psi(g, p):
    w = p.Hw * 1.2
    _cup(g, p, w, p.cap, p.cap * 0.3)
    g.vstem((w - p.V) / 2, 0, p.cap)
    g.ht = 'c'


OMEGA_TURN = 34  # degrees below its middle where Ω's arch leaves the round and turns down
OMEGA_DROP = 0.62  # how far down to its foot the arch's own line runs before it meets the leg's
OMEGA_REACH = 24  # Serif's feet reach this much further out at Black: their serifs closed on the legs


@glyph('uni03A9', 0x3A9)
def _Omega(g, p):
    """Ω: a round arch open at the bottom that turns down into two outward feet, one stroke from foot to foot."""
    V, H = p.V, p.H
    w = p.Hw * 1.17
    cx, cy = w / 2, p.cap * 0.56
    rx, ry = w / 2 - V / 2 - w * 0.02, p.cap * 0.44 + p.ov - H / 2
    arch = g.arc(cx, cy, rx, ry, -OMEGA_TURN, 180 + OMEGA_TURN)
    a, b = arch[0][1], arch[-1][-1]
    # the turn: both its handles point at the corner where the arch's own line meets the leg
    tx, ty = seg_tangent(arch[0], 0)
    drop = (a[1] - H) * OMEGA_DROP
    xr = a[0] - drop * tx / ty
    xl = w - xr
    leg, turn = H + (a[1] - drop - H) * 0.8, a[1] - drop * 0.6
    g.stroke([L((xr, H / 2), (xr, H)), C((xr, H), (xr, leg), (a[0] + (xr - a[0]) * 0.6, turn), a)] + arch + [C(b, (b[0] + (xl - b[0]) * 0.6, turn), (xl, leg), (xl, H)), L((xl, H), (xl, H / 2))], caps=('h', 'h'))
    far = OMEGA_REACH * black_share(p) if family.NAME == 'serif' else 0
    g.hbar(-far, xl + V / 2, 0, caps=('b', 's')).hbar(xr - V / 2, w + far, 0, caps=('s', 'b'))
    g.ht = 'c'
    g.sb = (0.2, 0.2 + (0.35 if p.italic else 0) * p.heavy)  # the italic's right foot slants out


# --- lowercase ----------------------------------------------------------------------------------

IOTA_GAP = 48  # white between ῃ's iota subscript and η's long leg


def _iota_width(p):
    """The iota subscript's width: an accent's stroke to Regular, 0.6 of one at Black, where it was as wide as the dot below and read as one."""
    return p.mt * (1 - 0.4 * black_share(p))


@glyph('uni03B1', 0x3B1)
def _alpha(g, p):
    """α: q's bowl (its joins, thinning and heavy-weight drawn edge) on a stem the height of the bowl."""
    w = p.nw * (1.1 - 0.05 * p.heavy)
    if family.ACTIVE:  # the sibling families keep their v1 arc (round 7 redrew Sans only)
        cx, cy, rx, ry = g.box(0, -p.ov, w, p.xh + p.ov)
        g.stroke(g.arc(cx, cy, rx, ry, 28, 332), taper=(0.55, 0.55))
        g.vstem(w - p.V, 0, p.xh)
    else:
        g.vstem(w - p.V, 0, p.xh)
        _bowl_lc(g, p, w, False)
    g.sb = (0.62, 0.3)


BETA_BLACK = (0.2, 0.11, 0.35)
BETA_SIDE = 0.12


@glyph('uni03B2', 0x3B2)
def _beta(g, p):
    """β: a stem from the descender rising into a small bowl at the ascender, a larger one below."""
    # Round 12, BETA_BLACK (bars, rise, start): Black's bars are lighter, its waist this share of the x-height higher and the middle bar starts
    # nearer the stem's centre: the lower counter was a slit 54 units high beside an upper one of 260.
    bars, rise, start = (k * black_share(p) for k in BETA_BLACK)
    V, H = p.V, p.H * (1 - bars)
    w = p.nw * 0.98
    a = V / 2
    ym = p.xh * (0.62 + rise)
    rxt = (w * 0.86 - a) / 2
    ryt = (p.asc + p.ov * 0.4 - ym) / 2
    cyt = p.asc + p.ov * 0.4 - H / 2 - ryt
    g.stroke([L((a, p.desc), (a, cyt))] + g.arc(a + rxt, cyt, rxt, ryt, 180, -90), caps=('b', 'b'), pen=flat_pen(p, H))
    yj = cyt - ryt
    xs = a + rxt * (0.5 - start)
    Vb = V * (1 - BETA_SIDE * black_share(p))
    _bowl_right(g, xs, w - Vb / 2, yj, H / 2, 1.08, H)
    g.strokes[-1].pen = (Vb, g.strokes[-1].pen[1])
    g.stroke([L((xs, H / 2), (a, H / 2))], pen=flat_pen(p, H))
    g.ht = 'a'
    g.sb = (1, 0.62)


@glyph('uni03B5', 0x3B5)
def _epsilon(g, p):
    """ε: з reflected."""
    W = p.nw * 0.96
    _Ze(g, p, p.xh, W, False)
    _mirror(g, ze_width(p, W))
    if p.italic:  # reflected strokes fold under the italic pen (see cyrillic._ge_bg)
        g.raw += [c for st in g.strokes for c in expand(st, p.V, p.H)]
        g.strokes = []


@glyph('uni03B6', 0x3B6)
def _zeta(g, p):
    """ζ: a short bar at the ascender, a curve down to the left and round to a hook below."""
    V, H = p.V, p.H
    w = p.nw * 0.9
    g.hbar(w * 0.3, w, p.asc - H)
    # The diagonal's outer edge leaves the bar at its lower right corner (round 11): begun inside the bar at 0.86 of the width, it left a
    # stub of bar beside it at Regular and stood out past the bar's end at Black. It starts a hair up in the bar, so no seam opens.
    lift = 2 + (8 * p.heavy if p.italic else 0)  # the italic's flatter diagonal outruns the pen's cut (geom._open_sides) by that much
    yt = p.asc - H + lift
    xt = w * 0.86
    for _ in range(4):
        run = (xt - w * 0.3) / (yt - p.asc * 0.6)
        # the slant moves the bar's end, whose middle is higher, further than the diagonal (0.4 H, not 0.5: Regular keeps its advance);
        # and the edge is wanted at the bar's foot
        xt = w - g.hw(run, 1, exact=True) + p.slant * (H * 0.4 - lift) + (lift - 2) * 1.4 * (run + p.slant)
    p0 = (xt, yt)
    p1 = (V / 2, p.xh * 0.3)
    p2 = (w * 0.55, H / 2)
    g.stroke([('C', p0, (w * 0.3, p.asc * 0.6), (V / 2, p.xh * 0.75), p1),
              ('C', p1, (V / 2, H / 2 + p.xh * 0.08), (w * (0.2 + 0.12 * p.heavy), H / 2), p2),
              ('C', p2, (w * 0.95, H / 2), (w * 0.95, p.desc * 0.25), (w * 0.62, p.desc * 0.75))], caps=('h', 'b'), cut='t')
    g.ht = 'a'
    g.sb = (0.6, 0.3)


@glyph('uni03B7', 0x3B7)
def _eta(g, p):
    """η: n whose right leg runs on to the descender."""
    g.vstem(0, 0, p.xh)
    shoulder(g, 0, p.nw - p.V, p.xh + p.ov * 0.4)
    g.vstem(p.nw - p.V, p.desc, 2)
    # ῃ: the iota subscript stands off the long leg (they ran together at 900)
    g.anchors['bottom_x'] = min(p.nw / 2, p.nw - p.V - IOTA_GAP - _iota_width(p) / 2)


@glyph('uni03B8', 0x3B8)
def _theta(g, p):
    w = p.nw * 0.98
    g.oval(0, -p.ov, w, p.asc + p.ov)
    g.hbar(p.V / 2, w - p.V / 2, p.asc / 2 - p.bar / 2, h=p.bar)
    g.ht = 'a'
    g.sb = (0.62, 0.62)


@glyph('uni03B9', 0x3B9)
def _iota(g, p):
    _iota_stroke(g, p, 0, p.xh)
    g.sb = (1, 0.1)


@glyph('uni03BB', 0x3BB)
def _lambda(g, p):
    """λ: a long diagonal from the ascender, and a short leg from its middle."""
    w = p.nw * 1.08
    a = g.diag(w * 0.08, p.asc, w, 0, 'l', 'r', ws=0.97, caps=('h', 'h'))
    y = p.xh * 0.62
    g.diag(on_line(*a, y), y, 0, 0, 'c', 'l', ws=0.95, caps=('b', 'h'))
    g.ht = 'a'
    g.sb = (0.1, 0.1)


XI_BLACK = (0.05, 0.11, 0.06, 0.24, 0.08 if family.NAME == 'mono' else 0.04)


@glyph('uni03BE', 0x3BE)
def _xi(g, p):
    """ξ: a bar at the ascender over two left-facing bowls; the lower one ends in a hook below."""
    # Round 12, XI_BLACK (side, bars, drop, arm, wide): Black's pen is lighter, its waist this share of the x-height lower and the waist's arm runs this
    # share of the width past the bowls: they had closed on the full pen, bar, bowl and waist one block with stroke ends showing at its edge.
    # Round 21: a pen half as much lighter (it was 0.12, 0.2) on a letter this share of nw wider; it had 0.79-0.89 of Inter's ink.
    side, bars, drop, arm, wide = (k * black_share(p) for k in XI_BLACK)
    V, H = p.V * (1 - side), p.H * (1 - bars)
    w = p.nw * (0.92 + wide)
    g.hbar(w * 0.2, w * 0.92, p.asc - H, h=H)
    ym = p.xh * (0.86 - drop)
    cu = g.box(w * 0.12, ym - H / 2, w * 0.88, p.asc - H / 2 * (1 - black_share(p)), V, H)  # Black's begins inside the bar: its end showed below
    g.stroke(g.arc(cu[0], cu[1], cu[2], cu[3], 90, 270), caps=('b', 'b'))
    cl = g.box(0, -p.ov, w, ym + H / 2, V, H)
    g.stroke(g.arc(cl[0], cl[1], cl[2], cl[3], 90, 270) + [('C', (cl[0], -p.ov + H / 2), (cl[0] + cl[2], -p.ov + H / 2), (w * 0.95, p.desc * 0.3), (w * 0.62, p.desc * 0.78))], caps=('b', 'b'), cut='t' if black_share(p) else 'v')  # square to the hook: cut toward the vertical it ran to a point
    g.hbar(cu[0] - 2, cl[0] + 2 + arm * w, ym - H / 2, h=H)
    for i in (1, 2):
        g.strokes[-4 + i].pen = (V, H)
    if p.italic:  # the italic pen folded the upper bowl at Black (see cyrillic._ge_bg)
        g.raw += [c for st in g.strokes for c in expand(st, p.V, p.H)]
        g.strokes = []
    g.ht = 'a'
    g.sb = (0.6, 0.3)


# Round 11, PI_BLACK: Black's π is this share of nw wider, and its bar stands out this share of the width less a side: its legs stood 22
# units apart in Sans and touched in Condensed
PI_BLACK = (0.07, 0.1)


@glyph('uni03C0', 0x3C0)
def _pi(g, p):
    black = black_share(p)
    w = p.nw * (1.12 + PI_BLACK[0] * black)
    out = w * (0.16 - PI_BLACK[1] * black)
    g.hbar(0, w, p.xh - p.H)
    g.vstem(out, 0, p.xh - p.H / 2).vstem(w - out - p.V, 0, p.xh - p.H / 2)
    g.sb = (0.3, 0.3)


@glyph('uni03C1', 0x3C1)
def _rho(g, p):
    w = p.nw * (1.08 - 0.05 * p.heavy)
    g.oval(0, -p.ov, w, p.xh + p.ov)
    g.vstem(0, p.desc, p.xh * 0.5)
    g.sb = (1, 0.62)


@glyph('uni03C2', 0x3C2)
def _sigma_final(g, p):
    """ς: c whose bowl runs on below the line into a hook."""
    w = p.nw * (1.0 + 0.02 * p.heavy)
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.xh + p.ov)
    yb = -p.ov + p.H / 2
    g.stroke(g.arc(cx, cy, rx, ry, 30 + p.ap, 270) + [('C', (cx, yb), (cx + rx * 0.9, yb), (cx + rx * 0.95, p.desc * 0.3), (cx + rx * 0.35, p.desc * 0.78))], caps=('b', 'b'), cut='h')
    g.sb = (0.62, 0.42)


@glyph('uni03C3', 0x3C3)
def _sigma(g, p):
    """σ: o with its top drawn out to the right."""
    w = p.nw * (1.06 - 0.05 * p.heavy)
    g.oval(0, -p.ov, w, p.xh + p.ov)
    g.hbar(w * 0.5, w * 1.22, p.xh - p.H)
    g.sb = (0.62, 0.15)


@glyph('uni03C4', 0x3C4)
def _tau(g, p):
    """τ: a bar over ι."""
    w = p.nw * 0.9
    g.hbar(0, w, p.xh - p.H)
    _iota_stroke(g, p, w * 0.42 - p.V / 2, p.xh - p.H / 2)
    g.sb = (0.2, 0.2)


@glyph('uni03C5', 0x3C5)
def _upsilon(g, p):
    _cup(g, p, p.nw, p.xh, -p.ov)
    g.sb = (0.9, 0.9)


@glyph('uni03C6', 0x3C6)
def _phi(g, p):
    w = p.nw * (1.4 + 0.12 * p.heavy)
    g.oval(0, -p.ov, w, p.xh + p.ov)
    g.vstem((w - p.V) / 2, p.desc, p.xh + p.ov)
    g.sb = (0.62, 0.62)


@glyph('uni03C7', 0x3C7)
def _chi(g, p):
    w = p.nw * 1.07
    g.diag(0, p.xh, w, p.desc, 'l', 'r', ws=0.93)
    g.diag(w, p.xh, 0, p.desc, 'r', 'l', ws=0.9)
    g.sb = (0.2, 0.2)


@glyph('uni03C8', 0x3C8)
def _psi(g, p):
    w = p.nw * 1.3
    _cup(g, p, w, p.xh, -p.ov)
    g.vstem((w - p.V) / 2, p.desc, p.asc)
    g.ht = 'a'
    g.sb = (0.9, 0.9)


OMEGA_JOIN = 0.75  # ω's middle stem and the bowls' ends at it, over the stem


@glyph('uni03C9', 0x3C9)
def _omega(g, p):
    """ω: two round bowls side by side, joined by a short middle stem."""
    V, H = p.V, p.H
    w = p.nw * 1.5
    a, b, c = V / 2, w - V / 2, w / 2
    rx = (c - a) / 2
    ry = min(rx * 1.1, p.xh * 0.55)
    cy = -p.ov + H / 2 + ry
    g.stroke([L((a, p.xh), (a, cy))] + g.arc(a + rx, cy, rx, ry, 180, 360), taper=(1, OMEGA_JOIN))
    g.stroke(g.arc(c + rx, cy, rx, ry, 180, 360) + [L((b, cy), (b, p.xh))], taper=(OMEGA_JOIN, 1))
    g.line((c, cy - V * 0.3), (c, p.xh * 0.58), ws=OMEGA_JOIN)  # as wide as the two bowls' ends, which lie on each other
    g.sb = (0.9, 0.9)


# --- tonos --------------------------------------------------------------------------------------


def m_tonos(g, p, s):
    """The tonos: an acute stood up nearly vertical, centred over its letter."""
    h = 160 * s
    g.diag(-28, 0, 28, h, 'c', 'c', w=p.mt, caps=('h', 'h'))


@glyph('tonoscomb')
def _tonoscomb(g, p):
    m_tonos(g, p, 1.0)
    g.mark = True


if family.NAME == 'condensed':  # its dieresis has smaller dots than the dot accent's, which ΐ and ΰ take elsewhere
    @glyph('dialytikadot')
    def _dialytikadot(g, p):
        """One dot of the family's own dieresis, for ΐ and ΰ (round 16)."""
        both = G(p)
        GLYPHS['dieresiscomb'][1](both, p)
        (x0, y0), (_, y1) = both.strokes[0].segs[0][1:]
        g.dot(0, y0, y1 - y0)
        g.mark = True


# --- polytonic marks ----------------------------------------------------------------------------
# Breathings are small commas, as Inter's and Plex's: psili (smooth) the comma, dasia (rough) the
# comma turned. Perispomeni is the tilde; ypogegrammeni, the iota subscript, a short stroke below.
GREEK_TOP_MARKS = ['psilicomb', 'dasiacomb', 'perispomenicomb']


def _breathing(g, p, turned):
    d = p.dot * 0.8 - 40 * p.heavy  # at 0.72 they read as ticks; Black's dot would make them blots
    depth = d * (0.9 + 1.0 * (1 - thin_blend(p)))  # Thin: its small dot made psili and dasia two specks; a longer tail separates the curl from the turned one
    top = d * 0.95 + depth
    comma_shape(g, d, d * 0.15, top, depth, head=0.95)
    if turned:
        g.strokes = [st.transformed(lambda q: (d * 0.3 - q[0], top - q[1])) for st in g.strokes]
    g.mark = True


@glyph('psilicomb', 0x313)
def _psili(g, p):
    _breathing(g, p, False)


@glyph('dasiacomb', 0x314)
def _dasia(g, p):
    _breathing(g, p, True)


@glyph('perispomenicomb', 0x342)
def _perispomeni(g, p):
    m_tilde(g, p, 1.0)
    g.mark = True


@glyph('ypogegrammenicomb', 0x345)
def _ypogegrammeni(g, p):
    g.line((0, -70 - 150), (0, -70), w=_iota_width(p), caps=('b', 'b'))
    g.mark = True
