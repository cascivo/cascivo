"""Glyph drawings. Each function draws centerline strokes for one master's parameters.

Conventions: the left ink edge is roughly x=0 (the builder re-measures and re-spaces anyway),
y=0 is the baseline. `g.sb` is (left, right) sidebearing in units of the stem sidebearing S:
1.0 = straight stem, ~0.6 = round, ~0.1 = diagonal apex/foot.

Rule that keeps the variable font valid: nothing here may branch on a master parameter in a way
that changes the *number* of strokes or segments. Parameters may only move points.
"""

import copy
import math

from params import ITALIC_ANGLE, MID_WGHT
import family
from composites import takes
from geom import L, lerp, Stroke, _open_sides, _smooth, arc, contour_bounds, expand, norm, orient, pen_thickness, reverse_seg, seg_point, split_cubic

# Round 7 (G_DROP, Q_LIGHT, A_BOWL_UP, S_CAP8, SIX_CAP8, FIVE_LEAN) is Sans only: R7 is False for the sibling families (family.ACTIVE),
# whose outlines stay as they were.
R7 = not family.ACTIVE
# Round 8 (CAPW_START, CAPW_THIN, ...) likewise: the sibling families keep their round-7 outlines.
R8 = not family.ACTIVE
# Round 9 (J_HEAVY) likewise.
R9 = not family.ACTIVE
# Round 10 (engine: A_THIN on, BAR_SB, Q_HEAVY_RISE) likewise.
R10 = not family.ACTIVE
# Round 16's shapes are in every sibling family. R16_SANS turns them on in Sans, where they cost bytes of its size limits
R16_SANS = True
R16 = family.ACTIVE or R16_SANS

GLYPHS = {}  # name -> (codepoints, fn)
ORDER = []


# Round 20, the engine's shapes: the ogonek in one curve (m_ogonek), the white over !'s dot (EXCLAM_GAP), heavier $ € § and a lighter slash
# on ø. The siblings always take them; this one switch takes them out of the Sans files, whose size limits are tight.
SANS_ROUND_20 = True
R20 = bool(family.ACTIVE) or SANS_ROUND_20

# Round 21, the signs: ₩ ₺ open when heavy, ¤'s arms grown into its ring, larger arrows. The siblings always take them; this one switch takes
# them out of the Sans files, whose size limits are tight.
SANS_ROUND_21 = True
R21 = bool(family.ACTIVE) or SANS_ROUND_21


# Round 31: capitals as strong as the small letters. H and n shared one stem, and a capital is a fifth wider with a third more white, so a
# heading's capitals stood paler than its small letters: 0.95x Inter's ink per advance at 400 and 0.93x at 900 (H 0.91x and 0.88x), where the small letters
# stand at 0.99-1.0x. Capitals are drawn with a pen of their own: (units a stem gains at Regular, at Black), the shares their horizontals and
# crossbars gain, and the units their counters give up at Black on top of what the stems take, so that H sets less wide there (1.11x Inter's
# advance, now 1.04x). Thin is as it was: its stroke is Inter's. Sans and Math only, the sibling families draw their capitals themselves.
CAP_STEM = (4, 4)
CAP_H, CAP_BAR = (0.065, 0.10), (0.05, 0.18)
CAP_NARROW = (48, 38)  # upright, italic (whose Bold is at the 2% a word may shrink from Regular)
CAP_NARROW_OWN = {**dict.fromkeys('BDPR', 32), 'uni042F': 32, 'O': 22, 'Q': 22, 'C': 34, 'G': 34, 'S': 24,  # bowls close, rounds have less to give
                  'uni0414': 0, 'uni0416': 0, 'AE': 0}  # Д Ж Æ: narrower and darker than Inter's already
# The units a diagonal gains instead: no stem to match. Dark enough at Regular, 0.85-0.92x Inter's at Black; the A less, for its counter
CAP_DIAG = {**dict.fromkeys(('V', 'W', 'X', 'uni0394', 'uni039B'), (1, 12)), 'A': (1, 5)}
# Shares of the stem's gain, and at Black of the horizontals' and the crossbar's: where a counter is small (A B D G P R Я), a pen is already its
# own (S), a diagonal is dark (Z), an arm came down on Greek Τή's tonos (T)
CAP_SHARE = {'A': (1, 0), 'B': (1, 0.2), 'D': (1, 0), 'G': (1, 0.5), 'P': (1, 0.3), 'R': (1, 0.3), 'uni042F': (1, 0.3), 'S': (0.5, 0.5), 'T': (1, 0.3), 'Z': (1, 0.3)}
CAP_SHARE_IT = CAP_SHARE | {'R': (1, 0), 'uni042F': (1, 0)}
CAP_PARTS = {'slashcomp.cap', 'barcomp.D', 'barcomp.H', 'barcomp.T'}  # they are placed by the capital's width


def cap_pen(p, name):
    """The parameters a capital is drawn with."""
    at = lambda reg, black: reg * thin_blend(p) + (black - reg) * black_share(p)  # noqa: E731
    stem, flat = (CAP_SHARE_IT if p.italic else CAP_SHARE).get(name, (1, 1))
    q = copy.copy(p)
    q.lc_V = p.V  # p.heavy goes by the weight's stem, not by this pen
    d = at(*CAP_DIAG.get(name, CAP_STEM)) * stem
    q.V = p.V + d
    q.H = p.H * (1 + at(CAP_H[0], CAP_H[1] * flat))
    q.bar = p.bar * (1 + at(CAP_BAR[0], CAP_BAR[1] * flat))
    q.cH = p.cH - 2 * d - CAP_NARROW_OWN.get(name, CAP_NARROW[p.italic]) * black_share(p)
    q.cHd = p.cHd - 2 * d - CAP_NARROW_OWN.get(name, 0) * black_share(p)  # the diagonal ones keep their width
    return q


def capital(name, fn):
    """`fn` drawn with a capital's pen. Each stroke carries it, as whoever expands the strokes holds the master's own."""
    def draw(g, p):
        q = g.p = cap_pen(p, name)
        fn(g, q)
        g.p = p
        for s in g.strokes:
            s.pen = s.pen or (q.V, q.H)
    draw.plain = fn  # for a drawing that brings its own pen: Math's ∑ and ∏
    return draw


def glyph(name, *cps):
    strong = not family.ACTIVE and (name in CAP_PARTS or any(c < 0x2000 and chr(c).isupper() for c in cps))  # not Math's ℕ and 𝐴, which bring their own

    def deco(fn):
        GLYPHS[name] = (list(cps), capital(name, fn) if strong else fn)
        ORDER.append(name)
        return fn

    return deco


# Round 8: heavy curves (JUDGING.md). Every one scales with p.heavy, so Regular is unchanged and Bold takes its share.
# OVAL_FILL: stems a closed round's diagonals gain (geom.Stroke fill). Black's 0, o, O and the 6 / 9 bowls had counters that were their
#   squared outline shrunk, a slot with tight corners; Inter's is an oval inside a squarer outline.
# TERM_THIN: share a curved terminal thins by at its face (C e s S $ 5 6 9; the c's faces sit between two gates): ending at full stem, Black's ends read as clubs cut short.
# TERM_RUN: degrees those terminals (not c's, e's or the S's, held by their aperture and Display-face gates) run further round at Black, on top of each glyph's own.
# R_KNOB: share the r's arm thickens by at its end: a hairline end left Black's arm a flag; Inter's ends in a weighted drop. More
#   hangs a beak under the face (test_black_strokes_end_clean). Upright only, as OVAL_FILL: the italic's 6 9 counters and its rf
#   clearance sit on their gates' floors.
OVAL_FILL, TERM_THIN, TERM_RUN, R_KNOB = 0.06, 0.12, 6, 0.08


def term_taper(p):
    return 1 - TERM_THIN * p.heavy


class G:
    def __init__(self, p):
        self.p = p
        self.strokes = []
        self.raw = []
        self.sb = (1.0, 1.0)
        self.ht = 'x'
        self.anchors = {}
        self.mark = False
        self.tab = False
        self.tab_dx = 0.0  # a tab glyph's step off the middle of its advance
        self.adv_fixed = None
        self.upright = False  # raw outlines stay upright in the italic: bullets, legends

    # -- drawing primitives ------------------------------------------------------------------
    def stroke(self, segs, **kw):
        self.strokes.append(Stroke(segs, **kw))
        return self

    def line(self, p0, p1, **kw):
        return self.stroke([L(p0, p1)], **kw)

    def vstem(self, xl, y0, y1, **kw):
        x = xl + self.p.V / 2
        return self.line((x, y0), (x, y1), **kw)

    def hbar(self, x0, x1, yb, h=None, **kw):
        h = self.p.H if h is None else h
        y = yb + h / 2
        if h != self.p.H:
            kw.setdefault('w', h)
        return self.line((x0, y), (x1, y), **kw)

    def arc(self, cx, cy, rx, ry, a0, a1, k=None):
        return arc(cx, cy, rx, ry, a0, a1, self.p.k if k is None else k)

    def box(self, x0, y0, x1, y1, V=None, H=None):
        """Centerline ellipse whose *outer* edge touches the box."""
        V = self.p.V if V is None else V
        H = self.p.H if H is None else H
        return ((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - V / 2, (y1 - y0) / 2 - H / 2)

    def oval(self, x0, y0, x1, y1, V=None, H=None, k=None, **kw):
        V = self.p.V if V is None else V
        H = self.p.H if H is None else H
        # a small ring (%, &, @) drawn with a heavy pen closes up: keep the pen under a third of
        # the ring's size so a counter always survives (letters like o are never this small)
        clipped = V > (x1 - x0) * 0.33 or H > (y1 - y0) * 0.33
        V, H = min(V, (x1 - x0) * 0.33), min(H, (y1 - y0) * 0.33)
        if not clipped and not self.p.italic:  # a small ring (%, @, °) keeps its pen: filled, its counter would close
            kw.setdefault('fill', OVAL_FILL * self.p.heavy * self.p.V)
        cx, cy, rx, ry = self.box(x0, y0, x1, y1, V, H)
        segs = self.arc(cx, cy, rx, ry, 90, 450, k)
        if kw.pop('drawn', False):
            segs = self.drawn(segs, cx, cy, rx, ry)
        pen = (V, H)
        return self.stroke(segs, closed=True, pen=pen, **kw)

    def drawn(self, segs, cx, cy, rx, ry):
        """An italic round as drawn, not sheared: see ROUND_IT."""
        t = ROUND_IT * self.p.heavy if self.p.italic else 0.0
        if not t:
            return segs
        # the sides turn, the top and bottom stay: a point moves by the shear times 1 - its height squared (in radii), so the extremes
        # at the x-height and baseline keep their place, their height and their level handles (the overshoot is the unit it was)
        return [(s[0],) + tuple((q[0], q[1] - (q[0] - cx) * t * max(0.0, 1 - ((q[1] - cy) / ry) ** 2)) for q in s[1:]) for s in segs]

    def hw(self, dx, dy, ws=1.0, w=None, exact=False):
        """Horizontal half-width of a straight stroke with direction (dx, dy)."""
        # `exact`: measured as the italic will draw it. The stroke is slanted before the pen expands it and the pen leans with it,
        # so an end anchored by its edge with the upright's half-width misses by a few units in the italic (Z's diagonal stood out
        # past its bars, Y's arms past the stem). A slant keeps horizontal distances, so the italic's half-width lands the edge
        # exactly. Only ends that must meet another stroke's edge ask for it: every other diagonal keeps the upright's measure, and
        # with it the italic's advances.
        s = self.p.slant if exact else 0.0
        t = norm((dx + dy * s, dy))
        w = pen_thickness(t, self.p.V, self.p.H, s) * ws if w is None else w
        return w / 2 / max(abs(t[1]), 0.2)

    def diag(self, x0, y0, x1, y1, a0='c', a1='c', ws=0.93, caps=('h', 'h'), exact=(False, False), **kw):
        """Straight stroke whose end x positions name an edge: 'l' left edge, 'r' right, 'c' center. `exact`, per end: see hw."""
        cx0, cx1 = x0, x1
        for _ in range(3):
            h0, h1 = (self.hw(cx1 - cx0, y1 - y0, ws, kw.get('w'), e) for e in exact)
            cx0 = x0 + (h0 if a0 == 'l' else -h0 if a0 == 'r' else 0)
            cx1 = x1 + (h1 if a1 == 'l' else -h1 if a1 == 'r' else 0)
        self.line((cx0, y0), (cx1, y1), ws=ws, caps=caps, **kw)
        return (cx0, y0), (cx1, y1)

    def dot(self, xc, yb, d=None):
        d = self.p.dot if d is None else d
        return self.line((xc, yb), (xc, yb + d), w=d)


def on_line(p0, p1, y):
    t = (y - p0[1]) / (p1[1] - p0[1])
    return p0[0] + (p1[0] - p0[0]) * t


# ============================================================================================
# Uppercase
# ============================================================================================


@glyph('H', 0x48)
def _H(g, p):
    w = p.Hw
    g.vstem(0, 0, p.cap).vstem(w - p.V, 0, p.cap)
    g.hbar(p.V / 2, w - p.V / 2, p.cap * 0.5 - p.bar / 2 + 6, h=p.bar)
    g.ht = 'c'


@glyph('I.ss02')
def _I_ss02(g, p):  # plain I: opt-in, it is identical to l in most grotesques
    g.vstem(0, 0, p.cap)
    g.ht = 'c'


I_SLAB_IT = (0.0, 0.1)


@glyph('I', 0x49)
def _I(g, p):  # serifed by default, so I, l and 1 never read alike in text
    # Black's slabs are shorter and thinner than the stroke: at the full bar, 0.72 of a stem each side, the I was a slab serif's
    # beside H and J. Still a serif on both sides at every size, so it is never the l.
    # Round 4: Black's slabs shorter again (0.11 -> 0.2 of a stem off each) and thinner (0.16 -> 0.26 off the bar): at 107 a side and
    # 115 thick, heavier than H's bar (107), they still read slab-serif beside H and J, and set HI and IJ 0.71x and 0.63x the HH gap
    e = p.cH * (0.30 - (I_SLAB_IT[0] * max(0.0, (400 - p.wght) / 300) + I_SLAB_IT[1] * p.heavy if p.italic else 0)) + p.V * (0.2 - 0.2 * p.heavy)
    w = p.V + 2 * e
    h = p.H * (1 - 0.26 * p.heavy)
    g.vstem(e, 0, p.cap)
    g.hbar(0, w, 0, h).hbar(0, w, p.cap - h, h)
    g.ht = 'c'
    g.sb = (0.6, 0.6)


K_FOOT, L_FOOT, J_HOOK = 0.35, 0.2, 0.35


L_FLAT_IT = -12


@glyph('L', 0x4C)
def _L(g, p):
    # Round 4, cycle 3: on the flat pen (no step at the baseline) Black italic LY read 1.10x Inter Italic's white: the kerning fit could
    # not close it, its closest row (the foot under Y's stem) at 800 already on its floor. The foot is L_FLAT_IT units shorter at Black
    # and the sidebearing takes them (advance held): the closest row opens, the fit closes the pair, 1.06x
    give = L_FLAT_IT * p.heavy if p.italic else 0
    w = p.Hw * 0.76
    g.vstem(0, 0, p.cap).hbar(p.V / 2, w + give, 0, pen=flat_pen(p))
    g.ht = 'c'
    # the italic's foot slants out under the next capital: heavy, it met X
    g.sb = (1, 0.35 + ((0.3 if p.italic else 0) + L_FOOT) * p.heavy - give / p.S)  # L_FOOT: Black's LM sat 0.68x / 0.73x the HH gap (Inter 0.79x)
    g.anchors['top_x'] = p.V / 2 + 0.12 * w  # over the stem, as Inter's, Geist's and Plex's Ĺ


@glyph('E', 0x45)
def _E(g, p):
    w = p.Hw * 0.82
    g.vstem(0, 0, p.cap)
    g.hbar(p.V / 2, w, 0, pen=flat_pen(p)).hbar(p.V / 2, w * 0.95, p.cap * 0.5 - p.H / 2 + 6).hbar(p.V / 2, w, p.cap - p.H, pen=flat_pen(p))
    g.anchors['stem_x'] = p.V / 2  # Œ
    g.ht = 'c'
    g.sb = (1, 0.5)


@glyph('F', 0x46)
def _F(g, p):
    w = p.Hw * 0.78
    g.vstem(0, 0, p.cap)
    g.hbar(p.V / 2, w * 0.93, p.cap * 0.5 - p.H / 2 - 4).hbar(p.V / 2, w, p.cap - p.H, pen=flat_pen(p))
    g.ht = 'c'
    g.sb = (1, 0.4)


# CAPW_BLACK: the share of Hd the capitals T V W X Y Z gain at Black, (upright, italic). Their ink width over H's stood 0.84-0.90x
# Inter's (T 0.852 of H's width beside Inter's 0.963, W 1.405 beside 1.580); they are widened to 0.95x at 900. The italic's X was
# 0.94x already, hence its small step. The widening starts at Bold (capw: 0 up to 692, 1 at 900; round 8: CAPW_START) and the six letters are drawn for Bold
# (build.BOLD_OWN): interpolated from Regular, it came in at 0.58 of the way, which put 600 at +2.6% (limit 2%) on all-caps words.
CAPW_BLACK = {'T': (0.072, 0.118), 'V': (0.067, 0.066), 'W': (0.110, 0.113), 'X': (0.102, 0.017), 'Y': (0.114, 0.113), 'Z': (0.080, 0.115)}


# CAPW_START (upright, italic): where the six capitals begin to widen. At Bold's own coordinate (round 7) 400-700 stayed flat and all of
# Black's widening came in 700-900, a bend of 21-36 units in the advance at 700 (score.py wstep; Inter, Geist and Plex 0-4). Round 8 starts
# it earlier, so Bold carries part of it: upright as early as the 600 width cap on 'OVERVIEW ACTIVITY SETTINGS' allows (+2.41% of +2.5%,
# test_weight_changes_do_not_reflow_text); the italic's all-caps line had 1.6% of room at 600, so its widening runs from 450. Bends at 700:
# upright 12-21, italic 4-6.
CAPW_START = (615, 450) if R8 else (MID_WGHT, MID_WGHT)
# CAPW_THIN (upright, italic): share of Black's widening the six give up at Thin, on a straight line from Regular. Bold's share moves part
# of the bend to 400 (Thin to Regular stays flat); Inter's, Geist's and Plex's T V W X Y Z set 3-9% narrower at Thin than at Regular, ours
# 1-2%. Thin's kerning floors (test_key_pairs_kern_like_inter: AY, Ya at 0.8x Inter's; italic Vc already at 0.78x) hold it to 0.2 upright
# and none in the italic: a narrower Thin Y or V fits less kerning.
CAPW_THIN = (0.2, 0.0) if R8 else (0.0, 0.0)


def capw(p):
    if p.wght < 400:
        return -CAPW_THIN[p.italic] * (400 - p.wght) / 300
    start = CAPW_START[p.italic]
    return max(0.0, (p.wght - start) / (900 - start))


@glyph('T', 0x54)
def _T(g, p):
    # wider, as Geist's and Inter's: it carried 0.92x their ink at every weight
    w = p.Hd * (0.97 + CAPW_BLACK['T'][p.italic] * capw(p))
    g.hbar(0, w, p.cap - p.H, pen=flat_pen(p)).vstem((w - p.V) / 2, 0, p.cap - p.H / 2)
    g.ht = 'c'
    g.sb = (0.18, 0.18)


# Black's A: lighter diagonals, and a bar thinner and lower than the other crossbars. Its counter read 0.68x Inter's (as a share of
# the cap height squared) with a bar as heavy as the H's, a dark wedge in AVATAR and RAG
A_DIAG, A_BAR, A_BAR_DROP = 0.08, 0.14, 0.08


# A_THIN (upright, italic): share of its width the A gives up at Thin, on a straight line to Regular. Regular to Black it widens by
# 4-5% per 100 units of weight, Thin to Regular by under 1% (602 -> 616 italic): a bend of 22-26 units at 400 (score.py wstep, the
# italic's worst weight-axis row; Inter, Geist and Plex 1-3), whose Thin A is 9-11% narrower than their Regular's. Held at 0: at 0.06
# (bends 7 / 15) Thin's kerning fits less (AV AY VA YA 50-52 units against floors of 54-59, test_key_pairs_kern_like_inter; round 8 ships
# AY at 60 over 59.2) and the italic's WA VA white drops under 0.85x Inter's, so it waits on an owner decision on the Thin kerning floors.
# Round 10 (engine): upright on, with kern_overrides.py setting AV AY VA YA at Thin by hand (the owner's second option; floors
# unchanged). The italic stays at 0: at 0.04 its Thin VA must kern >= 51 (test_r7_kern) yet <= 45 to keep ExtraLight's white 0.85x Inter's.
A_THIN = (0.06, 0.0) if R10 else (0.0, 0.0)


@glyph('A', 0x41)
def _A(g, p):
    # heavy A widens and drops its bar, or the counter above the bar closes (Black: 0.38x)
    w = p.Hd * (1.1 + 0.14 * p.heavy)
    if p.italic:  # the italic's narrowing closed Black's counter to 0.89x the upright's
        w *= 1 + 0.06 * p.heavy
    if p.wght < 400:  # A_THIN: see its comment
        w *= 1 - A_THIN[p.italic] * (400 - p.wght) / 300
    c = w / 2
    # diagonals at (nearly) the full stroke: the A carried 0.90-0.91x the references' ink at every
    # weight. Black widens as much again, so the counter above the bar stays open
    ws = 1.0 - A_DIAG * p.heavy
    a = g.diag(0, 0, c, p.cap, 'l', 'c', ws=ws)
    b = g.diag(w, 0, c + _vertex_step(g, c, p.cap, ws), p.cap, 'r', 'c', ws=ws)
    y = p.cap * (0.27 - A_BAR_DROP * p.heavy)
    g.hbar(on_line(*a, y), on_line(*b, y), y, h=p.bar * (1 - A_BAR * p.heavy))
    g.ht = 'c'
    g.sb = (0.08, 0.08)


@glyph('V', 0x56)
def _V(g, p):
    w = p.Hd * (1.07 + 0.1 * p.heavy + CAPW_BLACK['V'][p.italic] * capw(p))
    c = w / 2
    # Regular's diagonals heavier: 0.82-0.91x the ink of Inter, Geist and Helvetica (Black kept)
    g.diag(0, p.cap, c, 0, 'l', 'c', ws=1.0 - 0.07 * p.heavy)
    g.diag(w, p.cap, c + _vertex_step(g, c, p.cap, 1.0 - 0.07 * p.heavy), 0, 'r', 'c', ws=1.0 - 0.07 * p.heavy)
    g.ht = 'c'
    g.sb = (0.08, 0.08)


@glyph('W', 0x57)
def _W(g, p):
    w = p.Hd * (1.6 + CAPW_BLACK['W'][p.italic] * capw(p))
    # Regular's diagonals were too light (the W carried 0.85x Geist's and Inter's ink against a
    # 0.94x Regular overall); Black's weight is unchanged
    ws = 0.96 - 0.1 * p.heavy
    x1, x3 = w * 0.25, w * 0.75
    step = _vertex_step(g, w / 4, p.cap, ws)
    g.diag(0, p.cap, x1, 0, 'l', 'c', ws=ws)
    g.diag(w / 2, p.cap, x1 + step, 0, 'c', 'c', ws=ws)
    g.diag(w / 2 + step, p.cap, x3, 0, 'c', 'c', ws=ws)
    g.diag(w, p.cap, x3 + step, 0, 'r', 'c', ws=ws)
    g.ht = 'c'
    g.sb = (0.08, 0.08)


# M_FLUSH_JOIN: the M's diagonals hang from the stems' inner top corners (a family sets it, as Y_DRAWN_JOIN). Hung from the outer
# corners, a diagonal thinner than the stem (ws < 1) left its inner edge 8-10 units inside the stem's top, so the stem's inner face
# showed for 23-29 units before the diagonal took over: a stub at each inner top corner of Condensed's 115 px headlines. Upright only.
M_FLUSH_JOIN = False


@glyph('M', 0x4D)
def _M(g, p):
    w = p.Hw * (1.24 + M_BLACK * p.heavy)
    g.vstem(0, 0, p.cap).vstem(w - p.V, 0, p.cap)
    # heavier diagonals at Regular (0.87x the references' ink) and, less, at Black (0.88-0.92x)
    ws = 0.94 - 0.04 * p.heavy
    if M_FLUSH_JOIN and not p.italic:
        g.diag(p.V, p.cap, w / 2, 0, 'r', 'c', ws=ws)
        g.diag(w - p.V, p.cap, w / 2, 0, 'l', 'c', ws=ws)
        g.ht = 'c'
        return
    g.diag(exact_shift(g, w / 2, -p.cap, ws), p.cap, w / 2, 0, 'l', 'c', ws=ws)
    g.diag(w - exact_shift(g, -w / 2, -p.cap, ws), p.cap, w / 2 + _vertex_step(g, w / 2, p.cap, ws), 0, 'r', 'c', ws=ws)
    g.ht = 'c'


@glyph('N', 0x4E)
def _N(g, p):
    w = p.Hw
    g.vstem(0, 0, p.cap).vstem(w - p.V, 0, p.cap)
    g.diag(0, p.cap, w, 0, 'l', 'r', ws=0.95)
    g.ht = 'c'


@glyph('Z', 0x5A)
def _Z(g, p):
    w = p.Hd * (0.9 + CAPW_BLACK['Z'][p.italic] * capw(p))
    g.hbar(w * 0.04, w, p.cap - p.H, pen=flat_pen(p), caps=z_caps(p)).hbar(0, w, 0, pen=flat_pen(p), caps=z_caps(p))
    _z_diag(g, w, p.cap, 0)  # the italic's ends stood 10 to 25 units out past the bars
    g.ht = 'c'
    g.sb = (0.35, 0.35 + (0.3 if p.italic else 0) * p.heavy)  # as the italic L


@glyph('X', 0x58)
def _X(g, p):
    w = p.Hd * (1.02 + 0.1 * p.heavy + CAPW_BLACK['X'][p.italic] * capw(p))
    # Regular's diagonals heavier: 0.80-0.90x the ink of Inter, Geist and Helvetica (Black kept)
    g.diag(0, p.cap, w, 0, 'l', 'r', ws=1.0 - 0.07 * p.heavy)
    g.diag(w, p.cap, 0, 0, 'r', 'l', ws=0.97 - 0.07 * p.heavy)
    g.ht = 'c'
    g.sb = (0.1, 0.1)


# Y_DRAWN_JOIN: draw the Y as one outline (a family sets it; glyphs.py's module flags, as BLACK_JOIN). Condensed's steep arms ended in a
# horizontal cut wider than the stem (geom._open_sides turns a 'v' cut on a steep stroke), which stood 7 units out each side of the
# stem as two ledges in 136 px headlines. Upright only: an italic would draw the arms sheared, not penned.
Y_DRAWN_JOIN = False


@glyph('Y', 0x59)
def _Y(g, p):
    w = p.Hd * (1.04 + 0.05 * p.heavy + CAPW_BLACK['Y'][p.italic] * capw(p))  # Black's was 0.87x Inter's width
    c = w / 2
    yj = p.cap * 0.43
    # arms at the full stroke: at 0.92-0.98 the Y carried 0.89-0.92x the ink of Inter, Geist and
    # Helvetica at every weight
    # Each arm's outer edge meets the stem's edge at the join and the arm runs on inside the stem to its middle, where it ends on an
    # upright face. Ended in a flat cut at the join, an arm is wider than the stem there, and its far corner stood out as a ledge on
    # the other side (8 units at Regular, 16 at Black, 33 in the italic's Black).
    if Y_DRAWN_JOIN:
        # The arms and stem as one outline, every edge meeting exactly (a family flag: Sans's strokes already give this shape)
        (ax, _), (bx, _) = g.diag(0, p.cap, c - p.V / 2, yj, 'l', 'l', ws=1.0)
        g.strokes.pop()
        h = g.hw(bx - ax, yj - p.cap, 1.0)
        yc = p.cap - (p.cap - yj) * (c - h - ax) / (bx - ax)  # the crotch: where the arms' inner edges cross the middle
        xl, xr = c - p.V / 2, c + p.V / 2
        pts = [(ax - h, p.cap), (ax + h, p.cap), (c, yc), (w - ax - h, p.cap), (w - ax + h, p.cap), (xr, yj), (xr, 0), (xl, 0), (xl, yj)]
        g.raw.append(orient([L(q, pts[(i + 1) % len(pts)]) for i, q in enumerate(pts)], outer=True))
        g.ht = 'c'
        g.sb = (0.08, 0.08)
        return
    low = yj
    for x0, xe, side in ((0, c - p.V / 2, 'l'), (w, c + p.V / 2, 'r')):
        (ax, ay), (bx, by) = g.diag(x0, p.cap, xe, yj, side, side, ws=1.0, exact=(False, True))
        g.strokes.pop()
        xm = c + (1 if side == 'l' else -1)  # a unit past the middle, so the two faces overlap and leave no seam
        g.line((ax, ay), (xm, by + (xm - bx) * (by - ay) / (bx - ax)), ws=1.0, caps=('h', 'v'))
        low = max(low, min(contour_bounds(k)[1] for k in expand(g.strokes[-1], p.V, p.H)))
    # A steep arm (Condensed's) has its 'v' end cut turned horizontal (geom._open_sides: a vertical cut along it is a sliver), and that
    # cut sat 3-11 units over yj: a white seam crossed the Y between arms and stem at every weight from 400 up. The stem reaches the
    # arms' lowest point, so it always runs into them (test_y_arms_meet_stem).
    lap = 2 if family.ACTIVE or not p.italic else 2 + 18 * black_share(p)  # round 31: the italic's heavier arms cut a hair over `low`, which is read upright
    g.vstem(c - p.V / 2, 0, low + lap)
    g.ht = 'c'
    g.sb = (0.08, 0.08)


@glyph('K', 0x4B)
def _K(g, p):
    w = p.Hd * (0.98 + 0.08 * p.heavy)
    g.vstem(0, 0, p.cap)
    a0, a1 = g.diag(p.V / 2, p.cap * (0.33 - 0.04 * p.heavy), w, p.cap, 'c', 'r', ws=0.92, caps=('v', 'h'))  # a steeper arm at Black: its tip at the cap height was a sliver (52 px^2, Inter's 46)
    t = 0.38
    j = (a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t)
    g.diag(j[0], j[1], w + 4, 0, 'c', 'r', ws=0.95, caps=('b', 'h'))
    g.ht = 'c'
    g.sb = (1, 0.1 + K_FOOT * p.heavy)  # Black's foot stands further off (K_FOOT): KL set 0.55x the HH gap upright, 0.49x italic (Inter 0.73x)


# Black's round capitals widen against H (O_BLACK, C_BLACK, G_BLACK, M_BLACK, shares of their round width): released from the width
# gate in round 4, H took its counter back but O C G Q M stayed narrow beside it. Black's O was 1.03x its H's ink width (Inter's 1.08x),
# C 1.01x (1.04x), G 0.98x (1.04x), M 1.24x (1.31x).
# The bowled ones narrow by as much (BOWL_NARROW): Black's B P R D stood 0.97x, 0.98x, 0.98x and 1.02x its H (Inter's 0.91x, 0.89x,
# 0.93x, 0.98x), their counters wide boxes, and the room they give back keeps a mixed-case line inside the width gate.
O_BLACK, C_BLACK, G_BLACK, M_BLACK = 0.045, 0.033, 0.068, 0.055
CAP_O_SQUARE = 0.1
BOWL_NARROW = {'B': 0.06, 'P': 0.09, 'R': 0.05, 'D': 0.04}
# Round 7: the bowled capitals' horizontals at Black. Drawn with the lowercase's contrast (0.72), their tops and bottoms were 27 px
# at 200 px against Inter's 31-35, so D and B carried 1.3-1.4x Inter's counter over their ink. CAP_ROUND_H is the share of the
# stem-minus-horizontal difference those strokes take back at Black; Regular is unchanged. B's two bowls share the height, so it
# takes less (CAP_ROUND_H_B): at D's share its counters fell under Inter's. The italic keeps its pen: heavier, its B's bars stood a
# unit under the baseline, the small в folded and the D's points put the italic woff2 over its budget. O and Q keep theirs (the O's
# counter floor in test_font holds its white).
CAP_ROUND_H, CAP_ROUND_H_B = 0.8, 0.4


def cap_round_H(p, share=None):
    return p.H + (p.V - p.H) * (CAP_ROUND_H if share is None else share) * p.heavy


@glyph('O', 0x4F)
def _O(g, p):
    w = p.Hd * (1.17 + O_BLACK * p.heavy)
    g.oval(0, -p.ov, w, p.cap + p.ov, k=p.k + CAP_O_SQUARE * p.heavy, drawn=True)
    g.anchors['horn_x'], g.anchors['horn_y'] = _horn_on_bowl(p, w, p.cap)  # Ơ
    g.ht = 'c'
    g.sb = (0.62, 0.62)


Q_TAIL = 30
# Round 7: Q_LIGHT (in, down, ws): the light tail's end comes Q_LIGHT[0] units in and Q_LIGHT[1] lower, on a pen Q_LIGHT[2] heavier.
# At 400 it was a 41-degree stick 0.92x Inter's weight that read as a dash laid on the bowl (Inter's falls at 51-53 degrees); it
# still starts where it did, so it reaches no further into the counter.
Q_LIGHT = (40, 10, 0.1) if R7 else (0, 0, 0.0)
# Q_HEAVY_RISE (upright, italic): units Black's tail end rises (round 10, engine). It reached 144 under the baseline upright and 130
# italic (per a 728 cap; Bold 124 / 114), where Inter Black's stops at 54 and Bold's at 61: a hook dragging under the line at 48-96 px.
# test_q_tail_reaches_below_the_line keeps it >= 110 at Black.
Q_HEAVY_RISE = (25, 12) if R10 else (0, 0)
Q_HEAVY_WS = 0.25  # round 10: Black's tail was a 0.9-stem stick off the bowl; a full stem reads as Inter's wedge (it may not enter the counter: quality.py)
# Q_CROSS_IT: at Black, the italic tail's start moves into the counter, (share of the width left, share of the cap up), as Inter Italic's
# crosses its bowl (round 8). Held in the ring's wall, the italic Black Q kept a counter 0.38 of its ink (Inter Italic 0.25, score.py counter,
# the italic's worst shape row): a stub on an O. The upright's tail stays out of its counter (quality.py's Q counter gate).
Q_CROSS_IT = (0.16, 0.25) if R8 else (0.0, 0.0)
CAP_C_RUN_IT = 0
# Round 7 (apertures): degrees (upright, italic) Black's C terminals end short of TERM_RUN. Its mouth was 164 units upright and
# 146 italic against Inter Black's 198 (0.85x and 0.76x per cap height): ours is 7% wider than Inter's, so the same run closed
# more of the opening. G keeps its run: its mouth (terminal to bar) reads 1.4x Inter's.
CAP_C_OPEN = (3, 5) if R7 else (0, 0)
# Opened, the C lost ink it already lacked (0.88x the references' colour at 900, score.py); its terminals, thinned by TERM_THIN to
# 164 units, were already lighter than Inter Black's 199, so they keep their full stem (184) and the C its colour.
CAP_C_THIN = 0.0 if R7 else TERM_THIN
CAP_C_TILT_IT = 12  # the c's own went to 8 in round 5, italic 3 (C_TILT_IT); the C keeps the face its gates were drawn for


@glyph('Q', 0x51)
def _Q(g, p):
    w = p.Hd * (1.17 + O_BLACK * p.heavy)
    g.oval(0, -p.ov, w, p.cap + p.ov, k=p.k + CAP_O_SQUARE * p.heavy, drawn=True)
    # the tail ends Q_TAIL lower than it did, at every weight (its right edge and the advance stay): it stopped 27 under the baseline
    # at Regular and 32 at Black, a stub beside Inter's 56 and 70
    lt = 1 - p.heavy  # Q_LIGHT: Thin and Regular only, Black's wedge is held by the counter gate
    cross = Q_CROSS_IT if p.italic else (0.0, 0.0)
    g.diag(w * (0.6 - cross[0] * p.heavy), p.cap * (0.2 + cross[1] * p.heavy) - 60 * p.heavy, w + p.V * 0.2 + 30 * p.heavy - Q_LIGHT[0] * lt, -p.ov - 40 + 0.32 * p.V - 40 * p.heavy + Q_HEAVY_RISE[p.italic] * p.heavy - Q_TAIL - Q_LIGHT[1] * lt, 'c', 'r', ws=0.9 + Q_HEAVY_WS * p.heavy + Q_LIGHT[2] * lt, caps=('b', 'b'))  # a square end: the flat cut left a sliver at its lower corner; Black's starts lower and ends longer, in the ring's wall: its square start poked a spur into the counter
    g.ht = 'c'
    g.sb = (0.62, 0.5)


@glyph('C', 0x43)
def _C(g, p):
    w = p.Hd * (1.12 + (0.07 + C_BLACK) * p.heavy)  # Black's C was 0.75x Geist's and Inter's width, Regular's 0.88x
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.cap + p.ov)
    # terminals sit 14° further round than they first did, at every weight, as in Geist and Inter:
    # the open aperture left the C at 0.79x their ink at Regular and 0.71x at Black; and 6° more
    # later, when it still carried 0.85-0.93x the ink of Inter, Geist and Helvetica
    # The italic's Black ends as the c's: its last quarter squarer and on a near-flat face, so the lower end is blunt, not a wedge
    sq, run = (C_SQUARE_IT, CAP_C_RUN_IT) if p.italic else (0.0, 0.0)
    g.stroke(g.arc(cx, cy, rx, ry, 22 + p.ap - (TERM_RUN - CAP_C_OPEN[p.italic]) * p.heavy, 270) + g.arc(cx, cy, rx, ry, 270, 338 - p.ap + (run + TERM_RUN - CAP_C_OPEN[p.italic]) * p.heavy, p.k + sq * p.heavy), caps=('b', 'b'), taper=(1 - CAP_C_THIN * p.heavy,) * 2, cut='t' if p.italic else 'h', tilt=CAP_C_TILT_IT)
    g.ht = 'c'
    g.sb = (0.62, 0.45)


G_SPUR = 0.04 if R7 else 0.12
G_DROP = 1.2 if family.ACTIVE else 1.35  # bars: see _G. 1.2 until round 31, whose bar is heavier


@glyph('G', 0x47)
def _G(g, p):
    w = p.Hd * (1.12 + G_BLACK * p.heavy)
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.cap + p.ov)
    # the top terminal sits where the C's does, at every weight (it was 14° more open at Regular)
    # Black's last quarter, under the bar, is a little squarer (G_SPUR; 0.12 until round 7, when the spur's upright run, G_DROP,
    # took over the notch it was for: the inner edge curved away under the bar and left a notch where they met). The spur's top is cut flat on the bar's top ('h'):
    # cut square to the slanted stroke, the italic's stood 13 units over the bar at its inner corner and fell under it outside
    k = p.k + G_SPUR * p.heavy
    # Round 7: the spur stands upright for G_DROP of the bar's height below it, then turns into the bowl. Its last quarter ended
    # level with the bar's top, so under the bar its inner edge was already falling away: at 800-900 the counter met the bar's
    # underside in an acute notch (the edge ran 18-23 units left over the first 40 under the bar, Inter's 6-8). A unit or two at
    # Regular, inside the bar, keeps every master's outline the same shape.
    drop = 2 + (G_DROP * p.H - 2) * p.heavy
    spur = g.arc(cx, cy - drop, rx, ry - drop, 270, 360, k=k) + [L((cx + rx, cy - drop), (cx + rx, cy))] if R7 else g.arc(cx, cy, rx, ry, 270, 360, k=k)
    g.stroke(g.arc(cx, cy, rx, ry, 22 + p.ap, 270) + spur, caps=('b', 'h'), cut='h')  # aligned with C
    xr = cx + rx
    # ends inside the curve's stroke: run to its outer edge, the bar overhung where the curve
    # turns inward below it
    g.hbar(cx + rx * 0.08, xr, cy - p.H, w=p.H)  # w: the slanted pen drew the italic's bar 3 units over the spur's flat top
    g.ht = 'c'
    g.sb = (0.62, 0.8 - (0.5 if p.italic else 0) * p.heavy)  # the heavy italic's Go sat 28% loose


@glyph('D', 0x44)
def _D(g, p):
    w = p.Hw * (1.06 - (0.04 + BOWL_NARROW['D']) * p.heavy)  # as b
    V, H = p.V, cap_round_H(p, 0.0 if p.italic else None)
    xr = w - V / 2
    ry = (p.cap - H) / 2
    rx = min(ry * 1.02, (xr - V / 2) * 0.62)
    cx, cy = xr - rx, p.cap / 2
    g.stroke([L((V / 2, p.cap - H / 2), (cx, p.cap - H / 2))] + g.arc(cx, cy, rx, ry, 90, -90) + [L((cx, H / 2), (V / 2, H / 2))], pen=flat_pen(p, H))
    g.vstem(0, 0, p.cap)
    g.anchors['stem_x'] = V / 2  # Đ's bar
    g.ht = 'c'
    g.sb = (1, 0.62)


def _bowl_right(g, x0, xr, ytop, ybot, ratio=1.0, H=None):
    """A P/B/R bowl: bars from the stem centre at ytop/ybot (centerlines), round on the right."""
    ry = (ytop - ybot) / 2
    rx = min(ry * ratio, (xr - x0) * 0.75)
    cx = xr - rx
    cy = (ytop + ybot) / 2
    g.stroke([L((x0, ytop), (cx, ytop))] + g.arc(cx, cy, rx, ry, 90, -90) + [L((cx, ybot), (x0, ybot))], pen=flat_pen(g.p, H))
    return cx


@glyph('P', 0x50)
def _P(g, p):
    w = p.Hw * (0.93 + (0.05 - BOWL_NARROW['P']) * p.heavy)  # heavy P's bowl grew, or its counter closed: now it is wider than Inter's
    V, H = p.V, p.H
    g.vstem(0, 0, p.cap)
    _bowl_right(g, V / 2, w - V / 2, p.cap - H / 2, p.cap * (0.44 - 0.04 * p.heavy) + H / 2, 1.05)
    g.ht = 'c'
    g.sb = (1, 0.55)


R_BOWL_IT = 0.35
# Round 31: the capitals' heavier, narrower Black closed the italic R's bowl to 0.66 of its white, a slit with a beak. It is this much wider,
# and its foot this share of the cap height lower
R_OPEN_IT = (0.03, 0.03) if not family.ACTIVE else (0.0, 0.0)


@glyph('R', 0x52)
def _R(g, p):
    w = p.Hw * (0.98 - BOWL_NARROW['R'] * p.heavy)
    if p.italic:  # as the italic A: Black's bowl closed to 0.86x the upright's
        w *= 1 + (0.06 + R_OPEN_IT[0]) * p.heavy
    V, H = p.V, p.H
    g.vstem(0, 0, p.cap)
    ym = p.cap * (0.44 - (R_OPEN_IT[1] * p.heavy if p.italic else 0)) + H / 2
    # Round 12: the italic's Black bowl turns wider. At 1.05 its inner edge had a radius of a fifth of a stem, which the slanted pen cut to a beak
    cx = _bowl_right(g, V / 2, w - V / 2 - w * 0.03, p.cap - H / 2, ym, 1.05 + (R_BOWL_IT * p.heavy if p.italic else 0))
    g.diag(cx - V * 0.1, ym, w, 0, 'c', 'r', ws=0.95, caps=('b', 'h'))
    g.ht = 'c'
    g.sb = (1, 0.12)


@glyph('B', 0x42)
def _B(g, p):
    w = p.Hw * (0.97 - BOWL_NARROW['B'] * p.heavy)
    V, H = p.V, cap_round_H(p, 0.0 if p.italic else CAP_ROUND_H_B)
    g.vstem(0, 0, p.cap)
    ym = p.cap * 0.535
    _bowl_right(g, V / 2, w - V / 2 - w * 0.05, p.cap - H / 2, ym, 1.08, H)
    _bowl_right(g, V / 2, w - V / 2, ym, H / 2, 1.08, H)
    g.ht = 'c'
    g.sb = (1, 0.6)


@glyph('U', 0x55)
def _U(g, p):
    w = p.Hw * 1.0
    V, H = p.V, p.H
    xl, xr = V / 2, w - V / 2
    rx = (xr - xl) / 2
    ry = min(rx * 1.0, p.cap * 0.42)
    cy = -p.ov + H / 2 + ry
    g.stroke([L((xl, p.cap), (xl, cy))] + g.arc(xl + rx, cy, rx, ry, 180, 360) + [L((xr, cy), (xr, p.cap))])
    g.anchors['horn_x'], g.anchors['horn_y'] = w - p.V * 0.35, p.cap - p.V * 0.3  # Ư: off the right stem's top
    g.ht = 'c'
    g.sb = (1, 1)


# Round 10: Black's hook stopped 20 deg short, its butt end a spike pointing up and left; 12 ends it near level, as Inter's
J_RUN = 12


# J_HEAVY (wider, taller): round 9, the heavy J's hook grows past Regular's, wider by J_HEAVY[0] of the H's width and its hook taller by
# J_HEAVY[1] of the width (its cap by half that of the cap height). At 500-900 it carried 0.80-0.82x the references' ink per advance
# (score.py colour, z -2, the worst colour row upright and italic): a narrow stem on a shallow hook beside Inter's and Geist's wide J.
J_HEAVY = (0.0, 0.35) if R9 else (0.0, 0.0)


@glyph('J', 0x4A)
def _J(g, p):
    w = p.Hd * (0.8 + J_HEAVY[0] * p.heavy)
    V, H = p.V, p.H
    xr = w - V / 2
    rx = (w - V / 2) / 2 - 2
    # a taller hook: the J carried 0.88-0.91x Geist's and Inter's ink at every weight
    ry = min(rx * (1.12 + J_HEAVY[1] * p.heavy), p.cap * (0.40 + J_HEAVY[1] / 4 * p.heavy))
    cy = -p.ov + H / 2 + ry
    # Regular's hook runs 12° further round (it stopped short, 0.87x the references' ink); Black's
    # is unchanged
    g.stroke([L((xr, p.cap), (xr, cy))] + g.arc(xr - rx, cy, rx, ry, 0, max(-179.0, -178 + J_RUN * p.heavy + p.ap)), caps=('b', 'b'))  # short of -180°: same segments in every master
    g.ht = 'c'
    g.sb = (0.4 + J_HOOK * p.heavy, 0.9)  # J_HOOK: Black's hook reached under the I's slab, IJ 0.51x the HH gap upright (Inter's 0.70x)


def _ell_seg(cx, cy, rx, ry, a0, a1, k):
    """One cubic along an ellipse from a0 to a1 (degrees), which may cross a quadrant boundary.
    Its handles scale with the span from the quarter-arc squareness k, so it matches arc()."""
    t0, t1 = math.radians(a0), math.radians(a1)
    h = k / 0.5523 * 4 / 3 * math.tan((t1 - t0) / 4)
    p0 = (cx + rx * math.cos(t0), cy + ry * math.sin(t0))
    p3 = (cx + rx * math.cos(t1), cy + ry * math.sin(t1))
    return ('C', p0, (p0[0] - h * rx * math.sin(t0), p0[1] + h * ry * math.cos(t0)),
            (p3[0] + h * rx * math.sin(t1), p3[1] - h * ry * math.cos(t1)), p3)


def _steepen(seg, deg):
    """A cubic whose last handle is turned `deg` degrees counter-clockwise about its end: a terminal arriving steeper than the
    ellipse it was cut from, so a near-flat face cuts it square (a blunt end) where the round would leave a long wedge."""
    if not deg:
        return seg
    a = math.radians(deg)
    (x2, y2), (x3, y3) = seg[3], seg[4]
    dx, dy = x2 - x3, y2 - y3
    return (seg[0], seg[1], seg[2], (x3 + dx * math.cos(a) - dy * math.sin(a), y3 + dx * math.sin(a) + dy * math.cos(a)), seg[4])


def _S(g, p, w, top, ov, pen=None, term=32, spine=0.1, run=0, run_up=None, close=0, bowl=0.03, flat=0.2, deep=0, tilt=None, straight=0.0, hold=False):
    """S/s/$ spine: upper arc, a cubic spine at full stem weight, lower arc."""
    V, H = p.V, p.H
    yb, yt = -ov, top + ov
    # upper bowl height (outer); Black gives it more, or its counter closes under the heavier pen
    hu = (yt - yb) * (0.47 + bowl * p.heavy)
    wu = w * 0.94
    PV, PH = pen if pen else (V, H)
    cxu, cyu, rxu, ryu = g.box(w * 0.03, yt - hu, w * 0.03 + wu, yt, PV, PH)
    cxl, cyl, rxl, ryl = g.box(0, yb, w, yb + (yt - yb) - hu + PH + deep * p.heavy, PV, PH)
    pa = (cxu - rxu, cyu)
    pb = (cxl + rxl, cyl)
    dy = pa[1] - pb[1]
    # the spine runs a few units into each bowl: strokes that only touch edge to edge render
    # with an anti-aliased hairline seam
    lap = 8
    pa, pb = (pa[0], pa[1] + lap), (pb[0], pb[1] - lap)
    dy = pa[1] - pb[1]
    # Longer handles flatten the spine's middle (its slope there is (dy - handle) / dx). Heavy
    # s's lie flatter, as three near-horizontal bands, the way Geist's and Inter's do.
    heavy = p.heavy
    hd = dy * (0.55 + flat * heavy)
    spine_seg = ('C', pa, (pa[0], pa[1] - hd), (pb[0], pb[1] + hd), pb)
    # The upper bowl is short, so near 0° its inner radius of curvature drops below half the
    # stroke and the inner edge must fold. The terminal sits higher, where the curve is gentle,
    # and is cut square to the stroke (a horizontal cut there would leave a sliver).
    # `run`: degrees the heavy terminals run further round. Geist's and Inter's Black S ends each
    # bowl past its widest point, on a near-flat face low on the curve, which keeps the counters
    # small and round. That crosses a quadrant boundary, so the terminal segment is drawn as one
    # cubic (_ell_seg) in every master that needs it: the segment count stays the same.
    # `close`: degrees every weight's terminals sit further round; the heavy run shrinks by as
    # much, so Black's terminals stay put
    # `hold`: the Display master's closing (P.ap < 0) does not move the terminals (the upright S, round 5, upright 3). Black's are cut level
    # where the bowl turns vertical; run 4 degrees further round at Display, the corner Black + Display ended past the vertical, its faces
    # tipped 2-3 degrees and the lower terminal's inner edge curled back from the face: a lump and a step at 120 px.
    ap = 0.0 if hold and p.ap < 0 else p.ap
    a_up = term - close - (8 + (run if run_up is None else run_up) - close) * heavy + ap * 0.8
    a_lo = -146 - close - (8 + run - close) * heavy + ap * 0.8
    up = g.arc(cxu, cyu, rxu, ryu, a_up, 180) if a_up > 0 else [_ell_seg(cxu, cyu, rxu, ryu, a_up, 90, p.k)] + g.arc(cxu, cyu, rxu, ryu, 90, 180)
    lo = g.arc(cxl, cyl, rxl, ryl, 0, a_lo) if a_lo > -180 else g.arc(cxl, cyl, rxl, ryl, 0, -90) + [_ell_seg(cxl, cyl, rxl, ryl, -90, a_lo, p.k)]
    if straight:
        # the terminal's own handle longer at Black: the curve straightens into the cut, so the inner edge, which runs inside the
        # centreline's radius of curvature there, meets the face in a clean corner instead of curling back into a nib
        e = 1 + straight * heavy
        s0, s1 = up[0], lo[-1]
        up[0] = (s0[0], s0[1], tuple(lerp(a, b, e) for a, b in zip(s0[1], s0[2])), s0[3], s0[4])
        lo[-1] = (s1[0], s1[1], s1[2], tuple(lerp(a, b, e) for a, b in zip(s1[4], s1[3])), s1[4])
    # Three strokes, so the spine gets its own pen: the default angle pen thins a diagonal spine
    # too far at Regular, while a constant full stem closes the counters at Black. A heavier
    # hairline (1.15 H) does both. The joins sit at the bowls' vertical extremes, where every
    # pen is exactly one stem wide, so they are seamless.
    # heavy terminals are cut square and tipped only as far as keeps the face near flat (cut='t'): the old
    # half-way turn pivoted on the outer edge and stretched the inner one into a tongue
    cut = 't'
    g.stroke(up, caps=('b', 'b'), pen=pen, cut=cut, tilt=tilt, taper=(term_taper(p), 1))
    # Heavier, the spine carries more: at 1.15 H a Black spine was 60% of a stem and the s read
    # as a lightning bolt beside Geist's and Inter's near-full-weight spines.
    g.stroke([spine_seg], pen=(PV, PH * (1.15 + spine * heavy)))
    g.stroke(lo, caps=('b', 'b'), pen=pen, cut=cut, tilt=tilt, taper=(1, term_taper(p)))


def _s_extra(p):
    # s stacks three horizontals plus a diagonal spine inside one x-height, so it runs out of
    # counter before any other letter as weight rises; heavy weights give it extra width
    return 1.1 * max(0.0, p.V - 90)


# Black's S (round 4, cycle 2): its upper bowl takes 0.03 - S_BOWL more of the height (S_BOWL was 0.03, which put the spine's middle
# 0.56 up and left the upper counter 0.47x the lower, Inter's 0.91x) and its lower terminal runs S_RUN_CAP degrees round, not 34, so
# the smaller lower bowl keeps its counter (upper / lower 0.95 upright and 0.94 italic). No master's outline crosses itself.
S_BOWL = -0.15
S_RUN_CAP = 32
CAP_S_TILT = 12
# CAP_S_UP (round 5): the upright Black S's (horizontals' extra weight, spine's extra weight, spine flatness, upper bowl share,
# terminal tilt, upper and lower terminals' run, terminal handle `straight`). Round 4's (0.1, 0.3, 0.2, 0.18, 12, 14, 32, -0.3) left a
# spine 184 units thick at the middle under horizontals of 150 (Inter's 170 and 162), a diagonal spine that pinched the upper counter
# to a slit at its left end, and a lower terminal run past the vertical and cut on a tilt, whose inner edge curled back from the face:
# a step into the counter. Lighter and flatter, the spine leaves both counters round-ended, 116 and 122 units tall (Inter's 121 and
# 130), and each terminal ends where its bowl turns vertical, cut level (quality.py reads both faces square, 190 thick), as Inter's.
CAP_S_UP = (0.2, 0.0, 0.4, 0.14, 0, 24, 26, 0.0)
CAP_S_RUN_UP = 14
# Black's s: see _s. S_LIGHT: its horizontals are this much lighter (the upper counter's throat read 0.70x Inter's).
S_FLAT_IT = 0.2
S_WIDE, S_WIDE_IT, S_SB = 0.04, 0.06, 0.1
S_LIGHT, S_LIGHT_IT = 0.14, 0.25
# Round 7: S_CAP8, share of the s's horizontals the upright Caption master takes off (as A_CAP8): its flatter contrast thickened the
# spine and terminals by 12 units, and at 900/8 the s's upper counter was 0.89x Text Black's (now 1.01x).
S_CAP8 = 0.15 if R7 else 0.0
S_RUN = (14, 0, 4, -2)
S_STRAIGHT = -0.3


# Round 29: curves and a spine thin a stroke more than stems do, and at Regular the S stood 0.83 (Serif) to 0.92 of the references' weight
# beside its H in every family, a pale letter in each "Settings". Its pen gains this much there, nothing at Thin and Black.
S_DARK = {'serif': 0.14, 'mono': 0.09, 'condensed': 0.06}.get(family.NAME, 0.08)


@glyph('S', 0x53)
def _S_(g, p):
    # capitals have room, so half the s's extra width; a heavier spine, as Geist's and Inter's S
    # and heavier horizontals: Black's top and bottom were 12% thinner than theirs, and the S
    # carried 0.86x their ink
    # (Regular's terminals sit 14° further round too: the S carried 0.80x their ink at Regular)
    # Black's upper terminal runs 20 degrees round, not 34: run on as far, its inner edge folded into a long beak (see S_BOWL)
    # Round 5, upright Black (the italic keeps round 4's): see CAP_S_UP
    k = 1 + S_DARK * thin_blend(p) * (1 - p.heavy)
    hk, spine, flat, bowl, tilt, run_up, run, straight = (0.1, 0.3, 0.2, 0.03 - S_BOWL, CAP_S_TILT, CAP_S_RUN_UP, S_RUN_CAP, S_STRAIGHT) if p.italic else CAP_S_UP
    _S(g, p, p.Hd * 0.94 + _s_extra(p) * 0.5, p.cap, p.ov, pen=(p.V * k, p.H * k * (1 + hk * p.heavy)), spine=spine, run=run, close=26, bowl=bowl, run_up=run_up, tilt=tilt, straight=straight, flat=flat, hold=not p.italic)
    g.ht = 'c'
    g.sb = (0.5, 0.5)


# ============================================================================================
# Lowercase
# ============================================================================================


def caption(p):
    """1 at the Caption master (opsz 8), 0 elsewhere."""
    return 1.0 if p.opsz == 8 else 0.0


def join_taper(p):
    """How much a bowl or arch thins where it flows into its stem (1 = not at all).

    The stroke leaves the stem tangentially, so the counter arches round into the stem and this
    only lightens the join. Thin has no room to thin; Regular thins most, where a full-weight join
    clots the stem's side. The more it thins, the more obliquely the stroke's inner edge crosses the
    stem's edge, so thinning is paid for in counter_join_angle: 0.7 left the Regular italic bowls
    3 deg under Inter's tolerance and 0.8 at Black left the counter's corner a chamfer again (38 deg
    against Inter's 48). The tangent join cuts no V at Black, so it needs little thinning."""
    V = min(max(p.V, 22.0), 190.0)
    return 1.0 - 0.17 * (V - 22) / (84 - 22) if V <= 84 else 0.83 + (BLACK_JOIN - 0.83) * (V - 84) / (190 - 84)


# Black's arch and bowl joins (round 4). At 0.95 an arch left the stem at full weight and its counter's crotch read dark and blunt
# (quality.join_ratio 0.76-0.81 against Inter's 0.45-0.46): the taper only thinned the end buried in the stem, since the stroke
# ramped back to full weight in the first sixth of its quarter (geom._ease). Black now thins to BLACK_JOIN and ramps back across
# JOIN_REACH quarters (join_reach), and the near quarter starts JOIN_FLUSH of half the thinning off the stem's centre (join_flush),
# so the inner edge still leaves the stem low and round and the thinning comes off the outside: n 0.57, m 0.59, b 0.69 (italic
# 0.71-0.74), the counters' corners 51-61 deg. Regular is unchanged (join_reach and join_flush are Regular's at heavy 0).
BLACK_JOIN, JOIN_REACH, JOIN_FLUSH = 0.45, 2.0, 1.0

# n h u: arch height over its half-width (m's is 1.12). At 0.93 the counter's ceiling met the stem at
# 51 deg at Regular where Inter's meets it at 66: a squat arch turns its corner too early.
ARCH_RY = 1.10

# How far short of the stem's tangent point (degrees) a bowl or arch stroke starts. The end is buried
# in the stem, so it never shows; stopping short keeps the end segment partial, which the quadratic
# conversion codes in fewer points (a full quarter at both ends of every bowl cost the italic 324 B
# of woff2 and broke its budget). The cap's corner stays inside the stem up to about 18 degrees; 8 is
# the value, among those that keep every join check passing, that put the italic under its budget.
JOIN_RUN = 8

# The face of the 6 and 9 terminals at Black, degrees from horizontal (the shared HEAVY_TILT is 28; the a uses
# that, and the g has its own literal values in _g). Inter's end in a face under 10; at 28 the cut left a beak.
FLAT_TILT = 18
A_END = 18  # degrees further round at Black: the top arc of the æ's a half (the g's tail has its own run in _g)
AE_A, AE_E = 0.1, 0.05  # Black's wider a and e halves of æ, as shares of the n width
AEI_CUT = 1.15
AEI_A, AEI_E = -0.04, 0.14  # the italic's single-storey a half is a little narrower and its e wider: its eye closed to 0.65x Inter's
A_ARC_IN = 0.24  # Black's top arc starts this many stems further right: its terminal sat 0.15 x-heights left of the bowl, a beak (Inter's sits inside)
A_BOWL_SLOPE = 0.15  # extra slope of the bowl's top at Black, so its counter rises toward the stem like Inter's (Black read 3.6 deg, Inter 12)
A_BOWL_WALL = -0.06  # Black's bowl wall is thinner than the stem (as Inter's is), so the counter is a wide teardrop and not a slot
A_BOWL_LOW, A_BOWL_LOW_AE = 0.03, 0.015  # Black's bowl top sits this share of the x-height lower than the +0.05 lift (0.015 -> 0.02 opened the a's mouth 46 -> 49, Inter 51; 0.03 with round 5's level top, which raised the bowl under the arc's end: 27 -> 41; æ keeps 0.015), and
# Round 7: A_BOWL_UP, share of the x-height Regular's bowl top rises (faded out toward Thin and Black, whose bowls sat at or over
# Inter's): at 400 its top edge sat 0.007-0.014 x-heights under Inter's across the bowl, so the bowl read small and low.
A_BOWL_UP = 0.015 if R7 else 0.0
A_BOWL_FLOOR = 0.10  # its floor is this much of a bar thicker (not thinner): the counter stays short against its width, as Inter's does, which keeps its area under the cap
# (round 5, upright 3: 0.14 -> 0.10, a touch more counter, as the judge's 120 px a read small beside Inter's D: 0.052 -> 0.054 of the x-height squared, COUNTER_MAX's 1.3x Inter is 0.056)
A_FILLET = 0.18  # extra share of a stem in the radius where the bowl's top meets the stem at Black: a steeper top left a spur there, not a U
A_TOP_LIFT = 0.35  # how far up the stem the counter's top meets it, in the round's radius (none at Black, where it rises along the slope)
A_TOP_ROUND, A_TOP_HANDLE = 0.12, 0.5  # the bowl top's round into the stem, at least this share of the x-height; its handle at the crown, a share of the run to the stem
A_FOOT, A_NOTCH = (0.13, 0.12), (70, 55)  # (Regular, Black): where the bowl's bottom meets the stem's edge (x-heights up) and the angle it rises at there, as Inter's
A_JOIN, A_FLOOR = (0.9, 0.6), (62, 88)  # (Regular, Black): see _a_bowl
A_BELLY = 0.6  # see _a_bowl
A_TIP = 5  # units: see _a_bowl
# Round 5 (2): Black's bowl redrawn as Inter's. Its top was one straight diagonal from the stem to the left side (the crown sat over
# the counter's right end, 0.76 of the way to the stem, on a 0.22 slope), and the counter a teardrop pointed at the stem: its floor
# rose 88 units along a diagonal into the stem, and its top fell away on the same 0.22 slope. Now the outer top runs level
# (A_TOP_SLOPE) to a crown A_CROWN of the way to the stem (under the arc's end, which keeps the mouth open), then turns round into the left side; the counter's top slopes A_IN_SLOPE
# (12 deg against Inter's 12), the bowl's top is A_TOP_THIN lighter by the stem, and the floor meets the stem lower (A_JOIN) and
# arrives along it (A_FLOOR) on a quarter-ellipse's handles (A_FLOOR_K), so the counter is a D, round on the left and on the floor.
# The bottom's handle into the notch is A_CHIN of the run (0.8 left a chin where it turned).
A_TOP_SLOPE, A_CROWN, A_IN_SLOPE, A_TOP_THIN, A_FLOOR_K, A_CHIN = 0.0, 0.7, 0.11, 0.15, 0.55, 0.6
A_TUCK = (0.6, 0.3)  # (Regular, Black) the italic a's last quarter: see _a
# Round 7 (apertures): x-heights Black's top arc is shorter, so its end sits higher over the bowl (whose top test_r7_latin holds).
# The mouth between them was 30 units, 0.70x Inter Black's per x-height (46; ends 0.64 / 0.59 x-heights up, Inter's 0.68 / 0.61).
# Running the arc less far round (A_ARC_END) alone reached 0.9x at 0 degrees and blunted the terminal.
A_ARC_LIFT = 0.045 if R7 else 0.0
A_ARC_END = 13  # the a's arc runs less far round than the g's tail: ending higher keeps its mouth open once the end moved inward


# The italic's Black arches (n h m u r) are not the upright's half-ellipse. Their crown sits ARCH_LEAN of the half-span toward
# the stem they leave, on a quarter ARCH_DEEP taller than the far one, and they leave that stem thinned to ARCH_JOIN. The far
# quarter is then the wider one, so the counter's ceiling still comes down round into the far stem when the body narrows
# (round 2's counter trim): on the half-ellipse, slanted, a body trimmed by 5 to 12 units met the h's far stem and the u's
# near one 1-6 deg under quality.py's join-angle floor, which kept the italic's Black counters as wide as Regular's stems
# allowed and its rhythm at 0.30. The upright keeps the half-ellipse: thinned to 0.6 its join read 30 deg (floor 29) for no
# gain in white. ARCH_JOIN 0.85 -> 0.4 (round 4), ramped and set off the stem as the upright's (BLACK_JOIN): join 0.88 -> 0.71.
# Round 4, cycle 3: ARCH_DEEP 0.2 -> 0 and ARCH_LEAN -0.18 -> 0. The tall narrow quarter at the stem, thinned to ARCH_JOIN, left the
# counters of n h m u a teardrop at 230-300 px, pointed where they meet the stem (the u's at its foot); on the half-ellipse they are
# round there, as Inter Italic's are.
ARCH_JOIN, ARCH_DEEP, ARCH_LEAN, ARCH_LIFT = 0.4, 0.0, 0.0, 1.0


def drawn_h(p):
    """The round 7 drawn shoulders' and bowls' share (drawn_shoulder): the upright's heavy (0 to Regular, 1 at Black)."""
    return 0.0 if p.italic else p.heavy


def arch_join(p):
    return lerp(join_taper(p), ARCH_JOIN, p.heavy) if p.italic else join_taper(p)


def join_flush(p, taper):
    """How far off its stem's centre a thinned arch or bowl starts (see _arch): half what the taper takes off, at Black."""
    return p.V * (1 - taper) / 2 * p.heavy * JOIN_FLUSH


def bowl_arc(g, cx, cy, rx, ry, stem_left, round_in=False, run=JOIN_RUN):
    """A bowl closing on a stem, its two quarters at the stem narrowed by join_flush (b p left, d q g right).

    `round_in` (b d p q): the narrowed quarters keep the full quarter's handle at the top and bottom, so they narrow only toward the
    stem. Narrowed all along, the counter's corners on the stem side were cut off at Black (its inner edge 10 units in at 45 degrees,
    where the far side is round), a chamfer and a straight run into the stem; now the counter is round on both sides, as Inter's."""
    d = join_flush(g.p, join_taper(g.p))
    near = (lambda a0, a1: _round_in(g.arc(cx, cy, rx - d, ry, a0, a1), cx, 1 + (rx / (rx - d) - 1) * round_in)) if round_in else (lambda a0, a1: g.arc(cx, cy, rx - d, ry, a0, a1))
    if stem_left:
        return near(180 - run, 90) + g.arc(cx, cy, rx, ry, 90, -90) + near(-90, -180 + run)
    return near(run, 90) + g.arc(cx, cy, rx, ry, 90, 270) + near(270, 360 - run)


def _round_in(segs, cx, k):
    """A narrowed quarter's handle at its top or bottom (the end on x = cx) lengthened by k, as the full quarter's."""
    out = []
    for sg in segs:
        q0, q1, q2, q3 = sg[1:]
        if abs(q3[0] - cx) < 1e-6:
            q2 = (cx + (q2[0] - cx) * k, q2[1])
        if abs(q0[0] - cx) < 1e-6:
            q1 = (cx + (q1[0] - cx) * k, q1[1])
        out.append((sg[0], q0, q1, q2, q3))
    return out


def join_reach(p):
    """Segments an arch's or bowl's thinning ramps across from its stem: Regular's first 1/1.6 of the quarter at the stem
    (geom._ease), Black's JOIN_REACH quarters."""
    return lerp(1 / 1.6, JOIN_REACH, p.heavy)


def _arch(g, a, b, y, ry, up=True, run=JOIN_RUN, join=None):
    """The two quarters of an arch from a stem centred on a to one centred on b, crown (or, for the u, floor) centreline at y."""
    h = g.p.heavy if g.p.italic else 0.0
    rx = (b - a) / 2
    cx = a + rx * (1 + ARCH_LEAN * h)
    s = 1 if up else -1
    ryl = ry * (1 + ARCH_DEEP * h)
    # the near quarter leaves the stem off its centre by half what the taper takes off, so the thinned stroke's inner edge still
    # leaves the stem's edge low and the counter's corner stays round: the thinning comes off the outside (see BLACK_JOIN)
    a1 = a + join_flush(g.p, arch_join(g.p) if join is None else join)  # join: the stroke's own taper (shoulder_join)
    # The italic's Black crown sits higher (the u's floor lower) by what the thinning takes off its outside (ARCH_LIFT of it): thinned
    # across both quarters, the crown's outer edge came 18 units under the stem's end, and the stem's corner stood above the arch as a
    # notch at display sizes. The counter is that much taller.
    y += s * ARCH_LIFT * h * (1 - lerp(arch_join(g.p), 1.0, _smooth(1 / join_reach(g.p)))) * g.p.H / 2
    return g.arc(cx, y - s * ryl, cx - a1, ryl, s * (180 - run), s * 90) + g.arc(cx, y - s * ry, b - cx, ry, s * 90, 0), y - s * ry


def shoulder(g, xl, xr, top, ry_k=None, tail=None, xh=None):
    """n-arch from a stem whose left edge is xl to a right stem whose left edge is xr.

    `tail(b, cy)`: the segments the right stem runs on with after the arch (default a straight leg to the baseline; ђ's hooks);
    `xh`: the stem's top where it is not the x-height (Ћ's arch sits under the capital's bar), drawn as an x-height arch there."""
    p = g.p
    a, b = xl + p.V / 2, xr + p.V / 2
    ry = (b - a) / 2 * (ARCH_RY if ry_k is None else ry_k)
    drawn = top >= p.xh or xh is not None  # an arch at the stem's top (not Һ's, which leaves its stem halfway up)
    join = shoulder_join(p) if drawn else arch_join(p)
    segs, cy = _arch(g, a, b, top - p.H / 2, ry, join=join)
    g.stroke(segs + (tail(b, cy) if tail else [L((b, cy), (b, 0))]), taper=(join, 1), reach=(join_reach(p), None))
    if drawn_h(p) and drawn:
        g.strokes[-1].post = lambda cs, xs=xl + p.V: drawn_shoulder(cs, p, xs, xh=xh)


# Round 7: the heavy upright shoulder's outer edge, drawn. Expanded from the centreline, the edge left the stem 0.06 x-heights under
# its top (Inter Black: 0.26), on a curve as round as the rest of the arch, so the join read as a thin, abrupt nick and the arch as a
# superellipse stamped on a stem. The near quarter's outer edge (the expanded contour's first segment, stem to crown) is redrawn as
# one cubic that comes out of the stem's edge SHOULDER_NOTCH x-heights under the top (Inter 0.26; deeper fails quality.join_ratio),
# rising at SHOULDER_ANGLE degrees, and runs level
# into the crown on SHOULDER_FULL of the run (fuller at the top, tapering into the stem). Blended in by drawn_h, so Regular is
# unchanged and the Bold master takes the share its weight sets; the segment count is the same, so the masters stay compatible.
# SHOULDER_CROWN: the crown (the outer edge's top) moves this share of the way toward the far stem's outer edge, along the level top.
SHOULDER_NOTCH, SHOULDER_ANGLE, SHOULDER_FULL, SHOULDER_IN, SHOULDER_CROWN, SHOULDER_RISE, SHOULDER_OV = 0.16, 61.0, 0.6, 0.35, 0.25, 0.6, 0.5
SHOULDER_JOIN = 1.0


def shoulder_join(p):
    """arch_join for the n h m u stroke: with its outer edge redrawn (drawn_shoulder), the upright's Black stroke thins only to
    SHOULDER_JOIN (1: not at all; the redrawn edge does the thinning), so its inner edge meets the stem lower (Inter Black's counter
    meets it at 0.56 x-heights) and the join keeps its weight: thinned to BLACK_JOIN under the redrawn edge it read 0.26 of the arch
    (quality.join_ratio, floor Inter's 0.45 - 0.1; now 0.40, m 0.41)."""
    return lerp(arch_join(p), SHOULDER_JOIN, drawn_h(p) * (SHOULDER_NOTCH > 0))


def drawn_shoulder(cs, p, xs, idx=(0, 1, -1), f=None, knobs=None, lift=True, xh=None):
    """Redraw the outer near segment of an expanded n-arch (see SHOULDER_NOTCH). xs: the stem's right edge; idx: the near and far
    outer segments and the end cap's line, each index negated with ~ when the contour runs it the other way (far side to stem); f: a
    self-inverse map into the n's frame (the u's arch is the n's turned half a turn, a bowl's quarters the n's mirrored); xh: the
    stem's height in that frame (default the x-height)."""
    xh = p.xh if xh is None else xh
    notch, angle, full, inset, crown, rise_k = knobs or (SHOULDER_NOTCH, SHOULDER_ANGLE, SHOULDER_FULL, SHOULDER_IN, SHOULDER_CROWN, SHOULDER_RISE)
    h = drawn_h(p) * (notch > 0)
    c = cs[0]
    (i0, v0), (i1, v1) = ((~k, True) if k < 0 else (k, False) for k in idx[:2])
    ic = idx[2]
    if not h or c[i0][0] != 'C' or c[i1][0] != 'C' or c[ic][0] != 'L':
        return cs
    f = f or (lambda q: q)
    get = lambda k, rev: [f(q) for q in (c[k][4:0:-1] if rev else c[k][1:])]  # noqa: E731
    q0, q1, q2, q3 = get(i0, v0)
    r0, r1, r2, r3 = get(i1, v1)
    # the crown slides along the level top and (arches) rises to the stem's top plus the overshoot: thinned across both quarters it
    # stopped 13 units under the stem's top (Inter Black's is 7 over: SHOULDER_OV of the overshoot)
    q3n = (q3[0] + crown * (r3[0] - q3[0]), max(q3[1], xh + SHOULDER_OV * p.ov) if lift else q3[1])
    t = math.radians(angle)
    yn = xh - notch * p.xh  # the notch is the x-height's share wherever the stem ends, so Ћ's join is h's
    d = inset * p.V  # how far inside the stem the edge starts, along its own direction
    n0 = (xs - d, yn - d * math.tan(t))
    reach, rise = q3n[0] - xs, q3n[1] - n0[1]
    n1 = (n0[0] + math.cos(t) * rise * rise_k, n0[1] + math.sin(t) * rise * rise_k)
    n2 = (q3n[0] - full * reach, q3n[1])
    # the far quarter's top handle keeps its share of the far quarter's run, so the crown stays round
    m1 = (q3n[0] + (r1[0] - q3[0]) * (r3[0] - q3n[0]) / (r3[0] - q3[0]), q3n[1])
    a0, a1, a2, a3, b1 = (f(lerp_pt(o, n, h)) for o, n in zip((q0, q1, q2, q3, r1), (n0, n1, n2, q3n, m1)))
    b2, b3 = f(r2), f(r3)
    c[i0] = ('C', a3, a2, a1, a0) if v0 else ('C', a0, a1, a2, a3)
    c[i1] = ('C', b3, b2, b1, a3) if v1 else ('C', a3, b1, b2, b3)
    # the cap's line ends (or starts) where the near segment meets the stem
    c[ic] = ('L', a0, c[ic][2]) if v0 else ('L', c[ic][1], a0)
    return cs


def lerp_pt(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


@glyph('n', 0x6E)
def _n(g, p):
    g.vstem(0, 0, p.xh)
    shoulder(g, 0, p.nw - p.V, p.xh + p.ov * 0.4)


@glyph('h', 0x68)
def _h(g, p):
    g.vstem(0, 0, p.asc)
    shoulder(g, 0, p.nw - p.V, p.xh + p.ov * 0.4)
    g.ht = 'a'


@glyph('m', 0x6D)
def _m(g, p):
    c = p.cn * 0.86
    g.vstem(0, 0, p.xh)
    shoulder(g, 0, c + p.V, p.xh + p.ov * 0.4, ry_k=1.12)
    shoulder(g, c + p.V, 2 * c + 2 * p.V, p.xh + p.ov * 0.4, ry_k=1.12)


# Round 4, cycle 3: Black's u runs its quarter at the right stem all the way round (JOIN_RUN 8 -> 0, as the b d p q bowls'): stopped
# short, the counter's wall turned off the stem's edge at an 8-degree kink a third of the way up, a step at 300 px.
U_RUN = 1.0


def u_arch(g, p, w, xh=None, dy=0.0, ry_k=None):
    """The u's left stem and arch (not its right stem), drawn on a floor dy above the baseline from a stem whose top is xh + dy:
    the n's arch turned half a turn. Ч ч hang it under the capital, as an upside-down h."""
    xh = p.xh if xh is None else xh
    a, b = p.V / 2, w - p.V / 2
    # the n's arch turned half a turn: it leaves the right stem and runs down into the left one
    segs, cy = _arch(g, a, b, -p.ov * 0.4 + p.H / 2 + dy, (b - a) / 2 * (ARCH_RY if ry_k is None else ry_k), up=False, run=JOIN_RUN * (1 - U_RUN * p.heavy), join=shoulder_join(p))
    segs = [(s[0],) + tuple((a + b - q[0], q[1]) for q in s[1:]) for s in segs]
    g.stroke([L((a, xh + dy), (a, cy))] + [reverse_seg(s) for s in reversed(segs)], taper=(1, shoulder_join(p)), reach=(None, join_reach(p)))
    if drawn_h(p):
        # the u's arch is the n's turned half a turn about the centre of (w, xh): its near quarter (stem to floor) is segment 4
        g.strokes[-1].post = lambda cs: drawn_shoulder(cs, p, p.V, (4, 5, 3), lambda q: (w - q[0], xh + dy - q[1]), xh=xh)


@glyph('u', 0x75)
def _u(g, p):
    w = p.nw
    u_arch(g, p, w)
    g.vstem(w - p.V, 0, p.xh)
    g.anchors['horn_x'], g.anchors['horn_y'] = w - p.V * 0.35, p.xh - p.V * 0.3  # ư


# Round 4, cycle 3. Black's arm thinned from the stem across both its quarters (join_reach 2) and so thickened again toward its end,
# where the vertical cut, on a stroke still rising at 28 degrees, hung the face's lower corner 40 units under the arm's inner edge:
# a beak at 230-300 px. The thinning now stays in the quarter at the stem (R_REACH), the arm ends R_END degrees further round
# (62 -> 78), and its radius grows R_GROW so the arm's ink ends where it did (advance held): a flat arm cut square, as Inter's.
R_END, R_REACH, R_GROW = 16, 1.0, 0.12
# R_JOIN (round 5, upright): Black's arm leaves the stem at this share of its weight, not the arches' BLACK_JOIN 0.45. The r has no
# second stem to keep a counter open, and at 0.45 its arm hung from the stem on a neck half as thick as the arm (Inter's r keeps
# about two thirds of its arm's weight at the join).
R_JOIN = 0.65


@glyph('r', 0x72)
def _r(g, p):
    # Regular's arm is shorter: it ran 1.5x Geist's and Inter's width and 1.3x Inter's and Plex's
    # italic, and Helvetica's r is as narrow as theirs (Black, at 1.02, is unchanged)
    w = p.nw * (0.64 - 0.13 * (1 - p.heavy))
    g.vstem(0, 0, p.xh)
    a = p.V / 2
    rx = w - a - p.V * 0.2
    ry = p.xh * 0.42
    cy = p.xh + p.ov * 0.4 - p.H / 2 - ry
    rx *= 1 + R_GROW * p.heavy
    taper = arch_join(p) if p.italic else lerp(arch_join(p), R_JOIN, p.heavy)
    g.stroke(g.arc(a + rx, cy, rx, ry, 180 - JOIN_RUN, 62 - p.ap * 0.5 + R_END * p.heavy), taper=(taper, 1 + (0 if p.italic else R_KNOB) * p.heavy), caps=('b', 'b'), reach=(min(join_reach(p), R_REACH), None))
    g.sb = (1, 0.35 + (0.25 if p.italic else 0) * p.heavy)  # ra, re, ro sat 10% tighter than in the references


@glyph('dotlessi', 0x131)
def _dotlessi(g, p):
    g.vstem(0, 0, p.xh)


@glyph('l.ss02')
def _l_ss02(g, p):  # plain l: opt-in
    g.vstem(0, 0, p.asc)
    g.ht = 'a'


# Round 5, italic 2: the italic's tail is less tall (L_FLAT -0.15 -> 0) and reaches L_TOE further (26 -> 40): turning on a tall narrow
# quarter, it curled in under the stem and the l read as a ( at 700 (the judge's flaw 3). It now runs out along the baseline as a foot,
# as the t's does, and L_RSB_IT (0.95 -> 0.62 stem sidebearings) gives back what the tail took, so the advance is unchanged and the
# toe stands as far from an m or l after it as the n's stems do (lm 1.0x -> 0.85x Inter Italic's closest white, nn 0.84x).
L_TOE, L_FLAT, L_RSB_IT = 40, 0.0, 0.62
# The upright's Black tail is flatter (its height L_FLAT_UP of its reach shorter) and the white after it L_RSB stems wider: as
# round as it was long it read as a ( at 700-900 and crowded the next letter (klm, ll). After it now the nn gap (0.80 -> 1.0).
# Bold's own L_BOLD_OPEN (the h (1 - h) term is nothing at Regular and Black): on the line between them 700 kept 0.79 (now 0.84).
L_FLAT_UP, L_RSB, L_BOLD_OPEN = 0.27, 0.6, 1.0
# Round 8: the tail still ran into the next letter at small sizes (hello, skills, calm at 16-22 px): the white after it in ln / lm sat
# 0.83, 0.87 and 0.94x the nn gap at 700, 800 and 900 upright, 0.81, 0.90, 1.00 italic, where Inter's plain l keeps 1.0x. The white after
# the toe opens (L_RSB at Black, L_BOLD_OPEN and the italic's own L_BOLD_OPEN_IT at Bold): 0.92-1.0x at 700-900 in both; the tail's reach
# and shape are unchanged.
L_BOLD_OPEN_IT = 0.0
if R8:
    L_RSB, L_BOLD_OPEN, L_BOLD_OPEN_IT = 0.72, 2.3, 1.6
# Round 5 (2): L_FLAT_UP and L_BOLD_OPEN above, L_LONG, L_TOE_THIN and L_LIFT below. Black's tail ran 30 units past a 190-unit stem
# on a toe 109 tall, its inner edge a 30 x 108 tick into the toe: a stubby hook with a pinched step. It reaches 13 units further, its
# turn 0.78 as tall as it is long (it was 1.3x, L_FLAT_UP -0.25 -> 0.27), on a toe a tenth lighter than the bar (0.2 before), and its
# inner edge leaves the stem L_LIFT of the turn higher on one quarter-ellipse (glyphs._l, even_inner): one calm curve. The white after
# the toe holds (L_RSB), so Black's advance grows by the reach (Black's space gives it back, SPACE_BLACK); Bold's L_BOLD_OPEN 0.8 -> 1.0
# keeps the white after the tail 0.84x the nn gap once Bold's n opened (build.BOLD_OPEN_SB).
# Round 4, cycle 2: the upright's Black tail ran 21 units past the stem as a toe as tall as a bar, and its inner edge folded
# back 7 units where it left the stem: a nib stuck on the stem at display sizes. It reaches L_LONG further (30 units, Bold's 31
# before) on a toe L_TOE_THIN lighter than the bar, and L_FLAT_UP 0.35 -> 0.15 gives the turn the room it needs (an ellipse
# flatter than that folds a 190-unit pen's inner edge): it reads as a tail, as 700's does. Each unit it reaches is a unit of
# advance (the white after it holds), and 600 sets "Billing" within 7 units of its +2%.
L_LONG, L_TOE_THIN = 22, 0.1
# Round 4, cycle 3: Black's tail still read as a wart at 230-300 px, a tick then a block. The angle pen thinned the stroke from the
# stem's 190 to the toe's 110 as soon as the turn began, so its inner edge left the stem on a 7-unit radius (the tick) and then
# swept flat into a toe face 110 tall (the block). Black's pen is now even (the stem's width) and thins to the toe over the turn's
# last L_REACH (geom._smooth), so the inner edge leaves the stem on a wide radius and runs in one concave curve into the toe; the
# turn is taller for it (L_FLAT_UP 0.15 -> -0.25, italic L_FLAT 0.35 -> -0.15), and the italic's toe is cut along the slant
# (L_FACE), as its t's foot is, where its vertical face met a leaning stem in a notch. Reach, toe and advance are unchanged.
L_REACH, L_FACE = 0.5, 's'
L_INNER = 0.55
L_LIFT = 0.9


@glyph('l', 0x6C)
def _l(g, p):  # tailed by default
    a = p.V / 2
    # A short tail that grows slower than the stem: a long heavy tail turns ill into iʟʟ at Black. It
    # ends square (a vertical face, not the oblique butt of a stroke still rising) and inside its own
    # advance: the tail used to overhang by 12-21 units and met the next letter.
    # Heavier, a little shorter and further from the next letter: Black's tail ran into m, l and u (lm, ll), and the italic's read as a ( beside k
    rx = 52 + p.V * 0.4 - 12 * p.heavy  # -30 folded the inner edge of Black's tail into a spur (inner radius 3 units)
    ry = rx * (1.05 - L_FLAT_UP * p.heavy)
    toe = p.H
    if p.italic:
        # The italic's Black tail is longer and flatter: at the upright's size it was a rounded corner with a toe a ninth of a stem long
        # under a leaning stem, and the l read as a ( in Il1 and klm. A toe a quarter of a stem long on a quick turn reads as a foot.
        rx += L_TOE * p.heavy
        ry = rx * (1.05 - L_FLAT * p.heavy)
    else:
        rx += L_LONG * p.heavy
        ry += L_LONG * p.heavy * (1.05 - L_FLAT_UP)
        toe *= 1 - L_TOE_THIN * p.heavy
    cy = -p.ov * 0.4 + toe / 2 + ry
    h = p.heavy
    face = L_FACE if p.italic and h else 'v'
    g.stroke([L((a, p.asc), (a, cy))] + g.arc(a + rx, cy, rx, ry, 180, 270), caps=('b', face), pen=(p.V, lerp(toe, p.V, h)), taper=(1, lerp(1, toe / p.V, h)), reach=(None, L_REACH))
    if not p.italic:
        # Round 5: the upright's tail evens out its expanded inner edge. The pen thins to the toe over the turn's last half, so at
        # Black the expansion left that edge's first handle 0.14 of its drop (Regular's 0.48): it ran straight down from the stem
        # and turned into the toe in a 30-unit corner, a flat on the curve at display sizes. It is L_INNER of the drop now, as an
        # ellipse's quarter; Regular and Thin are unchanged.
        def even_inner(cs, h=h):
            c = cs[0]
            i = next(j for j, sg in enumerate(c) if sg[0] == 'C')
            _, q0, q1, q2, q3 = c[i]
            # Round 5 (2): Black's inner edge leaves the stem L_LIFT of the turn's drop higher and runs to the toe on a quarter
            # ellipse's handles (L_INNER of the drop and of the run), so the tail is one calm curve and not a tick into a toe.
            top = (q0[0], q0[1] + L_LIFT * h * (q0[1] - q3[1]))
            q1 = (q1[0], top[1] - lerp(q0[1] - q1[1], L_INNER * (top[1] - q3[1]), h))
            q2 = (q3[0] - lerp(q3[0] - q2[0], L_INNER * (q3[0] - q0[0]), h), q2[1])
            c[i] = ('C', top, q1, q2, q3)
            c[i - 1] = c[i - 1][:-1] + (top,)
            return cs

        g.strokes[-1].post = even_inner
    g.ht = 'a'
    g.sb = (1, 0.28 + (0.08 + L_RSB_IT * p.heavy + L_BOLD_OPEN_IT * p.heavy * (1 - p.heavy) if p.italic else L_RSB * p.heavy + L_BOLD_OPEN * p.heavy * (1 - p.heavy)))


@glyph('dotlessj', 0x237)
def _dotlessj(g, p):
    x = p.V * 0.5 + 70
    rx = 70 + p.V * 0.3
    ry = rx * 1.15
    cy = p.desc + p.H / 2 + ry
    g.stroke([L((x, p.xh), (x, cy))] + g.arc(x - rx, cy, rx, ry, 0, -90) + [L((x - rx, p.desc + p.H / 2), (x - rx - 12, p.desc + p.H / 2))])
    # the dotted j's ink is wider than this stem (the dot), so 0.5 here reads as the 0.6 of the n's that the other three letters have
    g.sb = (0.5 + (0.04 + 0.55 * p.heavy if p.italic else 0), 1)
    g.anchors['top_x'] = x


BOWL_THIN = 0.14
# Round 4, cycle 3. Black's b d p q bowls run their stem-side quarters all the way round (JOIN_RUN 8 -> 0 degrees, BOWL_RUN): stopped
# 8 degrees short, the two quarters left a gap at mid-height that only the stem filled, and where the thinned bowl's inner edge
# stood a few units off the stem's edge (5 at 900 opsz 48) the counter had a notch there, a point on its stem side. The italic's
# narrowed quarters keep BOWL_ROUND_IT of the full quarter's handle (glyphs.bowl_arc round_in): the whole of it, slanted, made
# the counter's corner at the foot of the stem (b p) and at its head (d q) a point.
BOWL_RUN, BOWL_ROUND_IT = 1.0, 0.5


def bowl_pen(p):
    """The pen of a bowl that closes on a stem (b d p q, the 6 and 9): Black's top and bottom are BOWL_THIN lighter than its arches.
    Their counters read 0.90-0.92x Inter's as a share of the x-height squared, the o's 1.19x, so bdpq were darker than the o beside them."""
    return (p.V, p.H * (1 - BOWL_THIN * p.heavy))


def _bowl_lc(g, p, w, stem_left):
    """b/p (stem_left) or d/q bowl. Returns nothing; draws the open arc meeting the stem."""
    V = p.V
    if stem_left:
        x0, x1 = V / 2 - V / 2, w  # left centerline sits on the stem centre
        cx, cy, rx, ry = g.box(x0, -p.ov, x1, p.xh + p.ov)
        g.stroke(g.drawn(bowl_arc(g, cx, cy, rx, ry, True, BOWL_ROUND_IT if p.italic else 1.0, JOIN_RUN * (1 - BOWL_RUN * p.heavy)), cx, cy, rx, ry), taper=(join_taper(p),) * 2, pen=bowl_pen(p), reach=(join_reach(p),) * 2)
    else:
        cx, cy, rx, ry = g.box(0, -p.ov, w, p.xh + p.ov)
        g.stroke(g.drawn(bowl_arc(g, cx, cy, rx, ry, False, BOWL_ROUND_IT if p.italic else 1.0, JOIN_RUN * (1 - BOWL_RUN * p.heavy)), cx, cy, rx, ry), taper=(join_taper(p),) * 2, pen=bowl_pen(p), reach=(join_reach(p),) * 2)
    if drawn_h(p):
        g.strokes[-1].post = lambda cs, w=w: drawn_bowl(cs, p, w, stem_left)


# Round 7: the heavy upright b d p q bowls leave their stem as the n's shoulder does (drawn_shoulder): the outer edge comes out of
# the stem 0.09 x-heights from the top and bottom, rising at 60 degrees (Inter Black's d: 0.18 at 70, but its counter is smaller;
# ours reaches 0.19 x-heights from the top and bottom, and Inter's notch pinched it to a neck at the stem), and the crown moves away from the stem
# (it sat 0.77 of the way from the round's edge to the stem's, Inter's 0.58). The bowl keeps its height (no lift: BOWL_THIN keeps its top and bottom light).
BOWL_KNOBS = (0.09, 60.0, 0.55, 0.35, 0.22, 0.45)  # notch, angle, full, inset, crown, rise: see SHOULDER_NOTCH


def drawn_bowl(cs, p, w, stem_left):
    """The b d p q bowl's two joins, top and bottom, in the n's frame (stem on the left, crown above). Segment indices are the expanded
    bowl's (bowl_arc): b p run outer top-near 0, far 1 and 2, bottom-near 3; d q run the inner ring first and the outer from 5 to 8."""
    k = dict(knobs=BOWL_KNOBS, lift=False)
    if stem_left:
        cs = drawn_shoulder(cs, p, p.V, (0, 1, 9), None, **k)
        return drawn_shoulder(cs, p, p.V, (~3, ~2, 4), lambda q: (q[0], p.xh - q[1]), **k)
    cs = drawn_shoulder(cs, p, p.V, (~8, ~7, 9), lambda q: (w - q[0], q[1]), **k)
    return drawn_shoulder(cs, p, p.V, (5, 6, 4), lambda q: (w - q[0], p.xh - q[1]), **k)


@glyph('b', 0x62)
def _b(g, p):
    # heavy bowls narrower: at Bold and Black the counters ran 16-40% larger than Inter's, Geist's
    # and Helvetica's at equal ink, mostly from width (Regular's width is by design, section 8)
    w = p.nw * (1.08 - 0.05 * p.heavy)
    g.vstem(0, -0, p.asc)
    _bowl_lc(g, p, w, True)
    g.ht = 'a'
    g.sb = (1, 0.62)


@glyph('p', 0x70)
def _p(g, p):
    w = p.nw * (1.08 - 0.05 * p.heavy)  # as b
    g.vstem(0, p.desc, p.xh)
    _bowl_lc(g, p, w, True)
    g.sb = (1, 0.62)


@glyph('d', 0x64)
def _d(g, p):
    w = p.nw * (1.08 - 0.05 * p.heavy)  # as b
    g.vstem(w - p.V, 0, p.asc)
    _bowl_lc(g, p, w, False)
    g.ht = 'a'
    g.sb = (0.62, 1)
    g.anchors['topright_x'] = w + p.S * 0.3


@glyph('q', 0x71)
def _q(g, p):
    w = p.nw * (1.08 - 0.05 * p.heavy)  # as b
    g.vstem(w - p.V, p.desc, p.xh)
    _bowl_lc(g, p, w, False)
    g.sb = (0.62, 1)


G_TAPER = 0.6  # see _g


@glyph('g', 0x67)
def _g(g, p):
    w = p.nw * 1.07  # as e
    V, H = p.V, p.H
    xr = w - V / 2
    rx = (w - V) / 2 * 0.98
    # Upright: the tail is shallower and runs further round, ending in a 12 degree face (user decision: Black
    # a/g/9 faces 15-20), a blunt end with a 60 unit gap to the bowl. The italic keeps its own values: the same
    # change makes its corners a wedge.
    ry = 104 + p.V * 0.25
    if p.italic:
        end, tilt = -152 + p.ap - 3 * p.heavy, 24
    else:
        ry *= 1 - 0.2 * p.heavy
        end, tilt = -152 + p.ap - 18 * p.heavy, 12
    cy = p.desc - p.ov * 0.5 + H / 2 + ry
    # The tail's end rises steeply, where the pen is a stem wide, from a floor a hairline thick: the inner edge turned up in a step
    # just short of the cut (Black 137 -> 190 across the last quarter). The end thins by G_TAPER of that difference.
    te = 1 - G_TAPER * (1 - p.H / p.V)
    g.stroke([L((xr, p.xh), (xr, cy))] + g.arc(xr - rx, cy, rx, ry, 0, end), caps=('b', 'b'), cut='t', tilt=tilt, taper=(1, te), turn=p.face)
    cx, cy2, rx2, ry2 = g.box(0, 18, w, p.xh + p.ov)
    # Round 5: the italic's bowl closes on its stem as the italic d's does (bowl_arc round_in, its stem-side quarters run all the way
    # round at Black): ending 8 degrees short on the narrowed quarters, its counter ran flat and pointed along the stem
    bowl = bowl_arc(g, cx, cy2, rx2, ry2, False, BOWL_ROUND_IT, JOIN_RUN * (1 - BOWL_RUN * p.heavy)) if p.italic else bowl_arc(g, cx, cy2, rx2, ry2, False)
    g.stroke(bowl, taper=(join_taper(p),) * 2, reach=(join_reach(p),) * 2)
    g.sb = (0.62, 1.15 if p.italic else 1)  # the italic sat 10% tighter on its right than Inter's and Plex's


O_SQUARE = 0.1
# Round 5, upright 3: the upright Black o's sidebearings open by these shares of the stem sidebearing (left, right). Squarer at Black (O_SQUARE),
# it set closer to its neighbours than Inter's does while nn matched: at 900 the mean white of nn, no, on and oo read 1.01, 0.98, 0.86 and 0.94x
# Inter's (opsz 14; at 48 1.08, 1.04, 0.90, 0.96x), so in nnnonnnooo the o's sat tight. The right side gets more, as on was the tightest.
O_SB = (0.1, 0.25)
# Round 5, italic 2: the italic's heavy rounds are drawn, not sheared (G.drawn). Slanted whole, Black's o b d p q 6 9 O 0 and the
# italic a's bowl had counters pointed at their top right and bottom left, a lozenge (the counter's left extreme 0.20-0.27 of its height
# up, its right 0.72-0.80; Inter Italic's 0.29-0.31 and 0.69-0.72): the judge's "mechanical oblique". Before the slant the sides turn
# back (the right side down, the left up) by ROUND_IT x heavy of their distance from the centre, fading to nothing at the top and
# bottom, so the overshoots, the extremes' level handles and the joins on the stem stay where they were; the counters read 0.28-0.31 /
# 0.69-0.71 at Black. Regular, whose counters already matched Inter's (0.37 / 0.63), is unchanged.
ROUND_IT = 0.2


@glyph('o', 0x6F)
def _o(g, p):
    w = p.nw * (1.1 - 0.05 * p.heavy)  # as b
    g.oval(0, -p.ov, w, p.xh + p.ov, k=p.k + O_SQUARE * p.heavy, drawn=True)
    g.anchors['horn_x'], g.anchors['horn_y'] = _horn_on_bowl(p, w, p.xh)  # ơ
    g.sb = (0.62, 0.62) if p.italic else (0.62 + O_SB[0] * p.heavy, 0.62 + O_SB[1] * p.heavy)


C_RUN, C_RUN_IT, C_TILT = 16, (0, 0), 12
# Round 7 (apertures): Black's c gives back C_OPEN of C_RUN at both ends. At 16 its mouth (the least white between the two
# terminals) was 69 units, 0.78x Inter Black's per x-height (92); the ends sat 0.02 x-heights nearer the middle than Inter's.
# 3.5 opens it to Inter's and keeps the lower end further round than the 12 it ran before round 7.
C_OPEN = 3.5 if R7 else 0
C_TILT_IT = 8
# Round 5, italic 2: the italic's Black c, e and x sat closest of any lowercase to their neighbours (closest ink against Inter Italic's at
# 900: ee ec ea 0.62-0.64x, ex 0.65x, ck 0.76x, where nn is 0.84x): "ck", "ex" nearly touched. Their right (x: both) sidebearings open by
# these shares of the stem sidebearing at Black, nothing at Regular. The e pays for it in body width (E_NARROW_IT, a share of the n
# width): a mixed-case line already sat at +9.8% of Regular's width at 900 (test_weight_changes_do_not_reflow_text allows +10%) and
# the e's eye read 1.17x Inter Italic's, so its white moves from inside the letter to beside it (the eye keeps its area through the
# lighter bar, E_BAR_IT). The c, whose counter read as a slit beside Inter's, is a little wider instead (C_NARROW_IT negative).
C_RSB_IT, E_RSB_IT, X_SB_IT = 0.28, 0.23, 0.23
C_NARROW_IT, E_NARROW_IT = -0.01, 0.019
# Bold's own share (the h (1 - h) term is nothing at Regular and Black): on the line between them 700's ee read 0.61x Inter Italic's
# closest white (nn 0.83x); the 600 line, two thirds of Bold's, keeps the mixed-case string under the +2% it may run to.
CE_BOLD_IT = 0.35
C_SQUARE_IT = 0.3
# Round 5, italic 3: the italic's Black c read as a thin diagonal slit beside Inter Italic's horizontal one. Its terminals end where
# Regular's do (C_RUN_IT 0: the 6 degrees further round hung the upper end over the counter), their faces lie within C_TILT_IT of
# flat (12: they splayed into a wedge), the lower end arrives C_STEEP_IT[1] degrees steeper, so that flatter face still cuts it square
# (corners 129 / 81, 80 / 119; 154 / 62 unsteepened), and the upper end, cut on the stroke's slanted side, thins by C_TAPER_IT[0]
# (lighter at the tip, as Inter's). The mouth at opsz 48 reads 1.2x as deep (quality's bottleneck 117 -> 143 units).
C_TAPER_IT = (0.1, 0.0)
C_STEEP_IT = (5, 25)
# Bold's c, drawn upright before the slant, ends its lower terminal further right with these ends (the advance follows the upright
# drawing's bounds: 527 -> 540 at 700, while its slanted ink grew 6), and 600's mixed-case line ran over the +2% it may: Bold's right
# sidebearing gives back this share of its CE_BOLD_IT opening (nothing at Regular and Black): 600 sets +1.99%. More closed ck at 700
# under test_italic_heavy_round_pairs_keep_apart's floor (0.75 left 75 units, 0.3 leaves 78).
C_BOLD_GIVE_IT = 0.3


@glyph('c', 0x63)
def _c(g, p):
    # Regular's c was 0.81x Geist's and Inter's width. Heavier it narrows a little, as the e: on Black's untrimmed n (round 4)
    # the +0.02 it had widened by set c 10% over its Regular at Black (n 7%, Inter's c 6%)
    w = p.nw * (1.04 - (0.02 + (C_NARROW_IT if p.italic else 0)) * p.heavy)
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.xh + p.ov)
    # terminals sit 14° further round than they first did, at every weight: the open aperture left
    # the c at 0.78x Geist's and Inter's ink at Regular and 0.77x at Black, and Bold inherited it
    # Black's terminals run C_RUN (italic C_RUN_IT, upper and lower) further round: short of that, the mouth read 2.3x Inter's
    # beside an e and s at 0.7-1.0x. Both end in near-flat faces as the e's do (cut 't', C_TILT). Round 5: the italic's upper end
    # ran 30 degrees round, to the ellipse's right extreme, and was cut flat across a stroke falling vertically: a beak hanging over
    # a slot of a counter (Black's mouth 72 units at opsz 48). It then ended 6 degrees round (now 0: see C_STEEP_IT), where the slanted stroke still
    # leans enough for the face to lean as Inter's (9 deg; at 12 the slant left it 3.7), and the c reads as open as Inter Italic's.
    # Regular's cut is square.
    _c_stroke(g, p, cx, cy, rx, ry)
    g.sb = (0.62, 0.42 + (C_RSB_IT * p.heavy + (CE_BOLD_IT - C_BOLD_GIVE_IT) * p.heavy * (1 - p.heavy) if p.italic else 0))


def _c_stroke(g, p, cx, cy, rx, ry):
    """The c's round and its two terminals (c and ¢)."""
    ru, rl = C_RUN_IT if p.italic else (C_RUN - C_OPEN,) * 2
    arc = g.arc(cx, cy, rx, ry, 30 + p.ap - ru * p.heavy, 330 - p.ap + rl * p.heavy)
    if not p.italic:
        return g.stroke(arc, caps=('b', 'b'), cut='t', tilt=C_TILT, turn=p.face)
    # the first handle is turned about the upper end (the segment reversed, steepened, reversed back), the last about the lower
    first = _steepen(arc[0][:1] + arc[0][4:0:-1], -C_STEEP_IT[0] * p.heavy)
    arc[0] = first[:1] + first[4:0:-1]
    arc[-1] = _steepen(arc[-1], C_STEEP_IT[1] * p.heavy)
    return g.stroke(arc, caps=('b', 'b'), cut='t', tilt=C_TILT_IT, taper=tuple(1 - t * p.heavy for t in C_TAPER_IT))


# Black's terminal: E_RUN -14 -> -8 (italic -12) ends it lower, so the aperture opens from a slit; its last quarter is E_SQUARE
# squarer, so the stroke still rises steeply at the cut and the near-flat face (E_TILT) leaves square corners (upright 124 / 76,
# italic 125 / 73; at -6 on the round quarter they were 135 / 68). E_WIDE: Black's e keeps Regular's share of the n, not 2% less,
# so the eye grows with the width the round-4 gate allows (counter 0.0496 -> 0.0525, Inter 0.0471); at +0.02 600 ran +2.1%.
# Round 7: E_RUN -8 -> -12, C_RUN 12 -> 16: Black's e and c terminals run further round, closer to Inter Black's, whose lower terminal
# reaches nearly the bowl's full width (owner: ours ended too early). -12 is as far as test_black_e_opens allows (mouth 79 -> 56 rows, floor 55).
E_END, E_RUN, E_RUN_IT, E_TILT, E_SQUARE, E_WIDE = 322, -12, -9, 12, 0.14, 0.0
# Round 7 (apertures): Black's mouth (least white, terminal to bar) was 47 units, 0.92x Inter Black's per x-height (53): one degree
# back reaches it (52).
if R7:
    E_RUN = -11
AE_RUN = -8
# Black's bar is this much thinner than the other crossbars and drops this share of a bar below the middle: its eye read 0.78x Inter's
# (as a share of the x-height squared) while o a g read 1.0-1.2x, so the e was the dark spot of a Black word
E_BAR, E_DROP = 0.32, 0.35
E_SQUARE_IT = 0.14
E_STEEP_IT = 12
# Round 5, italic 3: the italic's Black e mouth was a slit (42 units at its narrowest at opsz 14, Inter Italic's 63; 32 at opsz 48).
# Its terminal ends 3 degrees sooner (E_RUN_IT -12 -> -9) and the bar drops E_DROP_IT of itself, not E_DROP: the mouth opens to 66 / 55
# while the eye, which read 1.2x Inter Italic's, keeps 1.07x (test_black_counters_hold_against_inter asks 1.03x). A shorter terminal
# cut flatter leaves a wedge (corners 137-166 at -4 to -8); this one keeps 120 / 81.
E_DROP_IT = 0.25
E_BAR_IT = 0.2  # the italic's bar is lighter still: its eye read 0.98x Inter Italic's at E_BAR. Round 5: 0.06 -> 0.12, Black's eye
# 108 -> 115 units tall (0.0496 -> 0.0538 of the x-height squared, Inter Italic 0.0458): it read small beside Inter's. Round 5, italic
# 2: 0.12 -> 0.2, so the eye stays as tall as the e narrows (E_NARROW_IT) and grows (0.050 -> 0.056 at opsz 14). A lower bar
# would close the mouth (test_black_e_opens) and open ef (test_heavy_f_leaves_no_hole)
AE_BAR = (0.2, 0.5)  # the e half of æ keeps the bar E_BAR and E_DROP were before round 4, cycle 2: its counter tip against the a half is held to that drawing's
# Caption (opsz 8) draws its horizontals 0.94 of a stem against Regular's 0.87, which closed the e's eye and the a's counter
# (0.109 and 0.124 of the x-height squared, Regular's 0.123 and 0.137) and, through the Caption delta, Black's at opsz 8 (0.046
# and 0.044 against 0.053 and 0.050 at 14). The e's bar and the a's bowl are lighter there by these shares.
E_CAP8, A_CAP8 = 0.25, 0.25
E_TRIM = 0.03  # stems the heavy bar stops short of the outer edge, so its corner sits inside the curve


def _e_body(g, p, x0, w, bar_k=None, run=None):
    """The e's bowl and bar in a box from x0, w wide: shared by e and by the e half of æ."""
    cx, cy, rx, ry = g.box(x0, -p.ov, x0 + w, p.xh + p.ov)
    # flush with where the bowl stroke ends, or its butt end shows below the bar; heavy bars drop
    # half their height (still covering that end) so the eye above stays open
    thin, drop = bar_k or (E_BAR + (E_BAR_IT if p.italic else 0), E_DROP_IT if p.italic else E_DROP)
    bar = p.bar * (1 - thin * p.heavy - E_CAP8 * caption(p))
    yb = cy - p.bar * drop * p.heavy
    # the italic's narrower, slanted eye closed to 0.69x Inter's and Plex's at Regular: its bar
    # sits lower at every weight short of Black (every italic master starts with the one cubic)
    if p.italic:
        yb -= p.bar * 0.4 * (1 - p.heavy)
    else:  # the upright's too: 0.73-0.79x the eye of Inter, Geist and Helvetica at Regular
        yb -= p.bar * 0.35 * (1 - p.heavy)
    # The bowl starts at the dropped bar's underside, or the bar's lower right corner shows below
    # the bowl as a step (Bold). Below 0° that crosses a quadrant, so the first segment is one
    # cubic (_ell_seg) and every master keeps the same segments.
    a0 = -math.degrees(math.asin(min(1.0, (cy - yb) / ry)))
    first = [_ell_seg(cx, cy, rx, ry, a0, 90, p.k)] if a0 < 0 else g.arc(cx, cy, rx, ry, 0, 90)
    # the start is a join hidden in the bar, cut flat along the bar's underside, not a terminal
    tail = g.arc(cx, cy, rx, ry, 270, E_END - (E_RUN_IT if p.italic else E_RUN if run is None else run) * p.heavy - p.ap, p.k + (E_SQUARE_IT if p.italic else E_SQUARE) * p.heavy)
    tail[-1] = _steepen(tail[-1], (E_STEEP_IT if p.italic else 0.0) * p.heavy)
    g.stroke(first + g.arc(cx, cy, rx, ry, 90, 270) + tail, caps=('h', 'b'), cut='t', tilt=E_TILT, turn=p.face, taper=(1, term_taper(p)))
    # ends on the bowl's centreline, so the bowl stroke covers it; in the italic the stroke's end
    # is cut on a slant, so the bar stops short of it
    # A heavy bar drops below the middle, where the bowl's outer edge has already turned in: its lower right corner stopped at
    # the centreline and stood out past the bowl, a step at the aperture (Black). It now stops on the outer edge at that height.
    dy = min(1.0, (cy - yb) / (ry + p.H / 2))
    x1 = min(cx + rx, cx + (rx + p.V / 2) * math.sqrt(1 - dy * dy) - E_TRIM * p.V * p.heavy)
    g.hbar(cx - rx, x1 - (p.V * 0.18 if p.italic else 0), yb, h=bar)


@glyph('e', 0x65)
def _e(g, p):
    _e_body(g, p, 0, p.nw * (1.06 + (E_WIDE - (E_NARROW_IT if p.italic else 0)) * p.heavy))
    g.sb = (0.62, 0.5 + (E_RSB_IT * p.heavy + CE_BOLD_IT * p.heavy * (1 - p.heavy) if p.italic else 0))


def _a_bowl(g, p, xs, wf, stem=True):
    """The double-storey a's bowl, left of a stem centred on xs (in æ, the e's left stroke: `stem` False).

    An outer shape and a counter drawn directly, not a stroke. As a stroke, the bowl's thickness
    followed the pen and its diagonal join into the stem, and at Black the counter shrank to a
    slit with a nick at its lower right. Drawn, each thickness is its own master parameter, and
    the counter's right side runs flat against the stem as in Geist and Inter. Regular keeps its
    proportions. Heavy weights lift the bowl a little. (They once also lightened its left side and
    lifted it more; set against Inter, Geist and Helvetica, Black's counter was then 1.5x theirs.)
    """
    V = p.V
    h = p.heavy
    k = p.k
    ybt = p.xh * (0.57 + 0.05 * h - (A_BOWL_LOW if stem else A_BOWL_LOW_AE) * h + (A_BOWL_UP * thin_blend(p) * (1 - h) if stem else 0.0))  # top of the bowl
    yb0 = -p.ov  # bottom of the bowl
    xe = xs - V / 2  # stem's left edge
    rxb = (xs - V / 2) / 2 * wf
    cxb = V / 2 + rxb  # horizontal centre of the bowl's round left half
    th = p.bar * (1 - A_CAP8 * caption(p))  # top and bottom of the bowl
    tl = V * (1 + A_BOWL_WALL * h)  # left side of the bowl
    cy = (ybt + yb0) / 2
    ry = (ybt - yb0) / 2
    # the bowl's top rises toward the stem, as Inter's and Geist's do: a flat top meeting a vertical
    # stem read as a slab at Black
    slope = 0.07 + (A_IN_SLOPE if stem else A_BOWL_SLOPE) * h
    slope_o = 0.07 + A_TOP_SLOPE * h if stem else slope
    xc = cxb + (A_CROWN * xe - cxb) * h if stem else cxb  # the outer top's crown
    rise_i = slope * (xe - cxb)
    # The top ends against the stem's left edge in a rounded corner, so the aperture closes in a U
    # (Inter's) and not in a spur where the line crossed the arc's inner round
    # (clamped to the room left of the stem: in the narrower æ half a bigger round ran the top backwards)
    fr = max(A_TOP_ROUND * p.xh, min((0.32 + A_FILLET * h) * V, 0.8 * (xe - cxb)))
    yE = ybt + rise_i
    yq = ybt + slope_o * (xe - xc) + fr * 0.6
    # The top leaves the stem as one curve, tangent to the stem's edge, and turns into the sloped top at the bowl's crown, as
    # Inter's does: a fillet of a third of a stem (7 units at Thin) on a straight top read as a ruled line into the stem.
    xh_, xhi = (xe - xc) * A_TOP_HANDLE, (xe - cxb) * A_TOP_HANDLE
    # The bottom meets the stem's edge at A_FOOT of the x-height, rising at A_NOTCH degrees: a clean notch over a foot, as Inter's.
    # Arriving vertically at the stem's centre it crossed the edge at 20 degrees, 0.09 x-heights up (a sliver of white over a stub).
    tn = math.radians(A_NOTCH[0] + (A_NOTCH[1] - A_NOTCH[0]) * h)
    yx = p.xh * (A_FOOT[0] + (A_FOOT[1] - A_FOOT[0]) * h)
    # Black's bowl is lowest A_BELLY of the way to the stem, not at cxb (0.76 of the way): from there it had 75 units to turn
    # through 60 degrees into the notch, and turned in a corner (a chin); Inter's is lowest about half way
    xb = cxb + (min(cxb, A_BELLY * xe) - cxb) * h
    xX = xe - (yx - yb0) / math.tan(tn)  # where the bottom's tangent meets the notch's: the curve between stays convex
    # The notch's tip is a flat A_TIP units wide at Black (1 at Regular), as Inter's: a sharp one is a slit of white the spur check
    # reads (2.9 units^2 at Black), and the round it was until round 5 turned 145 degrees in 5 units, a bead of ink on the chin
    # that read as a nick at display sizes.
    tip = 1 + (A_TIP - 1) * h
    t1 = (xe - tip, yx)
    xX -= tip
    dt = 0.55 * (yx - yb0) / math.sin(tn)
    outer = [
        L((xs, yq), (xe, yq)),
        ('C', (xe, yq), (xe, yq - fr * 0.9), (xc + xh_, ybt + slope_o * xh_), (xc, ybt)),
        ('C', (xc, ybt), (xc - xc * k, ybt - slope_o * xc * k), (0, cy + ry * k), (0, cy)),  # leaves the sloped top along its own direction
        ('C', (0, cy), (0, cy - ry * k), (xb - xb * k, yb0), (xb, yb0)),
        ('C', (xb, yb0), (xb + (xX - xb) * lerp(0.8, A_CHIN, h), yb0), (t1[0] - dt * math.cos(tn), t1[1] - dt * math.sin(tn)), t1),
        L(t1, (xe, yx)),
        L((xe, yx), (xs, yq)),
    ]
    yti, ybi = ybt - th * (1 - A_TOP_THIN * h * stem), yb0 + th * (1 + A_BOWL_FLOOR * h)  # a heavy bowl's floor is thicker, as Inter's
    cyi, ryi = (yti + ybi) / 2, (yti - ybi) / 2
    rxi = cxb - tl
    # The counter's floor meets the stem A_JOIN[0] (Regular) to A_JOIN[1] (Black) stems above the outline's notch, rising at
    # A_FLOOR degrees, as Inter's (62 and 36 read by quality.counter_join_angle): the bowl is one stroke of even weight curving
    # into the stem. It used to arrive along the stem 0.62 of the counter up, which with the notch lower left a dark wedge.
    yji = yx + V * (A_JOIN[0] + (A_JOIN[1] - A_JOIN[0]) * h)
    ti = math.radians(A_FLOOR[0] + (A_FLOOR[1] - A_FLOOR[0]) * h)
    yi0, di0 = yti + rise_i + fr * A_TOP_LIFT * (1 - h), fr * 0.5
    di = (yji - ybi) * (0.5 + (A_FLOOR_K - 0.5) * h) / math.sin(ti)
    inner = [
        # the counter's top rises into the stem with the outline's round, so the stroke keeps its weight through the join
        ('C', (xe, yi0), (xe - di0 * 0.7, yi0 - di0 * 0.7 * lerp(1.0, slope, h)), (cxb + xhi * 0.8, yti + slope * xhi * 0.8), (cxb, yti)),
        ('C', (cxb, yti), (cxb - rxi * k, yti - slope * rxi * k), (tl, cyi + ryi * k), (tl, cyi)),
        ('C', (tl, cyi), (tl, cyi - ryi * k), (cxb - rxi * k, ybi), (cxb, ybi)),
        ('C', (cxb, ybi), (cxb + (xe - cxb) * 0.6, ybi), (xe - di * math.cos(ti), yji - di * math.sin(ti)), (xe, yji)),
        L((xe, yji), (xe, yi0)),
    ]
    if not stem:
        # æ: the e's round left side has no foot to notch, and no edge to curve the top into: the round-4 joins (a straight top
        # with a fillet, a bottom arriving vertically inside the e's stroke) stay
        fr = max(0.32 * V, min((0.32 + A_FILLET * h) * V, 0.8 * (xe - cxb)))
        xf, yf, yq = xe - fr, ybt + slope * (xe - fr - cxb), yE + fr * 0.6
        yjo = yb0 + (ybt - yb0) * (0.3 + 0.15 * h)
        yji = lerp(yjo, ybi + (yti - ybi) * 0.62, thin_blend(p))
        outer = [
            L((xs, yq), (xe, yq)),
            ('C', (xe, yq), (xe, yq - fr * 0.55), (xf + fr * 0.55, yf + slope * fr * 0.55), (xf, yf)),
            L((xf, yf), (cxb, ybt)),
            outer[2],
            ('C', (0, cy), (0, cy - ry * k), (cxb - cxb * k, yb0), (cxb, yb0)),
            ('C', (cxb, yb0), (cxb + (xs - cxb) * 0.6, yb0), (xs, yjo - (yjo - yb0) * 0.6), (xs, yjo)),
            L((xs, yjo), (xs, yq)),
        ]
        inner = [
            L((xe, yti + rise_i), (cxb, yti)),
            inner[1],
            inner[2],
            ('C', (cxb, ybi), (cxb + (xe - cxb) * 0.5, ybi), (xe, yji - (yji - ybi) * 0.85), (xe, yji)),
            L((xe, yji), (xe, yti + rise_i)),
        ]
    g.raw += [orient(outer, outer=True), orient(inner, outer=False)]


@glyph('a', 0x61)
def _a(g, p):
    if p.italic:  # single-storey: a bowl closed by a stem at x-height, as in Plex and Source italics
        w = p.nw * 1.04
        g.vstem(w - p.V, 0, p.xh)
        # The bowl's last quarter runs A_TUCK stems inside d's (bowl_arc) and swings out into the stem only at its end, so its outer
        # edge crosses the stem's edge steeply, a clean notch over a foot as in the upright and in Inter Italic. d's quarter ran
        # tangent into the stem and crossed its edge 0.04 x-heights up at Black: a sliver of white over a stub of stem.
        cx, cy, rx, ry = g.box(0, -p.ov, w, p.xh + p.ov)
        tuck = (A_TUCK[0] + (A_TUCK[1] - A_TUCK[0]) * p.heavy) * p.V
        q = g.arc(cx, cy, rx - join_flush(p, join_taper(p)) - tuck, ry, 270, 360 - JOIN_RUN)[0]
        last = [(q[0], q[1], q[2], (q[3][0] + tuck, q[3][1]), (q[4][0] + tuck, q[4][1]))]
        taper = join_taper(p)
        segs = bowl_arc(g, cx, cy, rx, ry, False)[:-1] + last
        # Black's bowl is the d's (round 5, italic 2). The round 4-5 ring (a lighter left wall, a heavier top and bottom, set clear
        # of the stem) left the counter a teardrop with a straight top and a V where the bowl met the stem at the baseline; d's bowl
        # runs round into the stem top and bottom (round_in, BOWL_RUN) and takes the italic's drawn round (ROUND_IT), as Inter's.
        hb = bowl_pen(p)[1] * (1 - A_CAP8 * caption(p))
        ring = g.drawn(bowl_arc(g, cx, cy, rx, ry, False, BOWL_ROUND_IT, JOIN_RUN * (1 - BOWL_RUN * p.heavy)), cx, cy, rx, ry)
        vp, hp = p.V, hb
        segs = [(a[0],) + tuple((lerp(u[0], v[0], p.heavy), lerp(u[1], v[1], p.heavy)) for u, v in zip(a[1:], b[1:])) for a, b in zip(segs, ring)]
        g.stroke(segs, taper=(taper,) * 2, pen=(vp, hp), reach=(join_reach(p),) * 2)
        g.sb = (0.62, 1)
        return
    w = p.nw * 0.98  # no narrower at Black: a narrower bowl met its stem at 25 deg, under Inter's 36 - 10
    V, H = p.V, p.H
    xs = w - V / 2  # stem centre
    # top arc
    cxt = xs * 0.5 + 6 + A_ARC_IN * V * p.heavy
    rxt = xs - cxt
    # The arc is no taller at Black (at +18% its end dropped onto the bowl's shoulder and the mouth narrowed to
    # 19 units, Inter's 40): it starts further right (A_ARC_IN) and runs A_ARC_END further round, so the end
    # meets the cut square; forcing a flat face on a stroke still falling at 49 degrees left a pointed wedge
    ryt = p.xh * (0.26 - A_ARC_LIFT * p.heavy)
    cyt = p.xh + p.ov * 0.5 - H / 2 - ryt
    g.stroke([L((xs, 0), (xs, cyt))] + g.arc(cxt, cyt, rxt, ryt, 0, 154 - p.ap + A_ARC_END * p.heavy), caps=('b', 'b'), cut='t')
    _a_bowl(g, p, xs, 0.94)
    g.sb = (0.55, 1)


@glyph('s', 0x73)
def _s(g, p):
    # Heavy terminals run round as the S's do (the short upper bowl folds inside past 16°, 8° once
    # slanted), and they carry part of the extra width's job, so the s takes 70% of it.
    # Regular's terminals also sit 14° further round, and its s is 4% wider: it carried 0.77x
    # Geist's and Inter's ink at 0.90x their width
    # Black takes 0.10 off (0.04 before round 4): on the untrimmed n its s set 21% over its Regular (Inter's 11%)
    # Round 4, cycle 2: Black's s read narrow beside Inter's with slits for counters (upper throat 0.70x Inter's, italic spine
    # 0.85x): it is S_WIDE of the n wider (S_SB of the sidebearing pays for most of it), its terminals end S_RUN higher (upright,
    # upright upper, italic, italic upper; they were 18, 16, 10, 8) and the italic's spine lies flatter (S_FLAT_IT; 0.1)
    w = p.nw * (0.92 - (0.10 - (S_WIDE_IT if p.italic else S_WIDE)) * p.heavy) + _s_extra(p) * 0.7
    _S(g, p, w, p.xh, p.ov, run=S_RUN[2] if p.italic else S_RUN[0], run_up=S_RUN[3] if p.italic else S_RUN[1], close=26, bowl=0.22, flat=S_FLAT_IT if p.italic else 0.1, deep=70, pen=(p.V, p.H * (1 - (S_LIGHT_IT if p.italic else S_LIGHT) * p.heavy - (0.0 if p.italic else S_CAP8) * caption(p))))
    g.sb = (0.55 - S_SB * p.heavy,) * 2


F_BOLD_TUCK, F_BOLD_OPEN = 1.0, 0.5
F_STEM_IN, F_HOOK_IN, F_HOOK_IN_IT, F_RSB, F_TAIL = 0.23, 0.126, 0.25, -0.25, 0.35
# Round 4, cycle 2. F_ARM, F_ARM_IT: stems the crossbar's left arm is shorter by at Black. The italic's reached under the letter
#   before it (Black's a, c, g at 0.44-0.56x Inter Italic's white before the crossbar, as shares of the nn gap; now >= 0.85x); the
#   upright's stem moves with it, closer to the letter before, so f's white sits nearer Inter's (ff 1.6x Inter's at Black).
# F_BOLD_RSB: Bold's right sidebearing (the h (1 - h) term is nothing at Regular and Black). With F_RSB 0.2 -> -0.14 the white
#   after the crossbar, fu, is 0.92-0.95x the nn gap at 600-900 (it was 1.04-1.09x, Inter's 0.75x), fi and fl 1.0-1.1x Inter's.
# F_HOOK_CAP: stems the hook's radius grows by at the Caption master (opsz 8), its height held: a longer, flatter hook that reads
#   at 12-13 px, where "of" read as "ot". The right sidebearing gives it back, so the advance holds and the hook overhangs.
F_ARM, F_ARM_IT, F_BOLD_RSB, F_HOOK_CAP = 0.14, 0.145, -0.5, 0.36
# Round 4, cycle 3. F_END (upright, italic), F_TAIL_END, F_CUT: Black's hook ended 30 (italic 24) degrees short of the top on a
#   square cut, and the italic's tail 50 past the bottom: both ends turned back on themselves, so the cut's inner corner stood out
#   as a beak under the hook and a lip on the tail (a tangent break at 300 px), and the hook ran 35 units past the crossbar, which
#   left fi with the hook over the i's dot and f) with a hole under it. They end 10 and 5 degrees from flat now, cut toward the
#   vertical (the italic's along its slant), as Inter's: the hook's face stands over the crossbar's end and the tail is Inter's
#   length (140 units left of the stem, 190 before). F_GIVE (right, italic left) gives the units the hook and the tail took off the
#   ink back to the sidebearings at Black, so the stem keeps its place in the advance (fu, ef unchanged).
F_END, F_TAIL_END, F_CUT, F_GIVE = (42, 42), 45, 'v', (36, 56)
# Round 5: F_TAIL_REG, degrees short of 140 the descender's hook ends at Regular. At 140 it curled back up past the horizontal, a
# fussy upturned tip under the letter before (Inter Italic's and Plex Italic's end level, 110-120 round); now it ends falling flat.
F_TAIL_REG = 22


def _f_hook(p):
    """The f's width, stem position, hook end angle and hook radius."""
    w = p.cn * 0.47 + p.V * 1.69  # heavier stems need a wider f, or the hook has no room to turn
    # Black's stem sits F_STEM_IN stems further left: on Regular's share the crossbar's left arm ran 129 units and its right 57
    # (Inter's Black 84 and 101), so the white under the right arm sat past the hook, a hole before the next letter ("craf t")
    xs = w * 0.28 + p.V * (0.1 - F_STEM_IN * p.heavy)
    # size the hook so its terminal ends above the crossbar's end: a wider hook overhangs empty
    # space and opens a gap before the next letter ("def ault")
    # Heavier weights end the hook higher: near its tip the hook turns tighter than half a Black
    # stroke, and the inner edge folds into a pinhole. The angle stays in one quadrant, so the
    # outline structure (and master compatibility) is unchanged.
    end = 38 + (F_END[1] if p.italic else F_END[0]) * p.heavy
    # The hook reaches 0.15 stems past the crossbar's end at Regular and F_HOOK_IN less at Black (the italic F_HOOK_IN_IT, its slant
    # carries the hook further out): Black's +0.12 overhung its crossbar by 92 units (Inter's 20), and the f is spaced from the hook,
    # so the white under it was a hole after the f. Now 35 (italic 40); round 4 cycle 3, 0.10 -> 0.126 with F_END, F_GIVE: 2 at Black
    # (0.18 opened ff and fu at Black, under 0.125 the crevice under the hook grew past 1.15x Inter's). With the stem moved left the hook's own radius is about as
    # wide as before (151 at Black, 160 with the old +0.12 stems), so its inner edge stays clear of the stem.
    rx = (w * 0.96 - xs - p.V / 2) / (1 + math.cos(math.radians(end))) + p.V * (0.15 - (F_HOOK_IN_IT if p.italic else F_HOOK_IN) * p.heavy)
    return w, xs, end, rx


def _italic_descender(g, p, x, turn=20):
    """Italic f, long s and sharp s: the stem at x runs below the baseline and hooks left under
    the preceding letter, the same size in all three. Returns the hook and the y where it meets
    the stem. `turn`: degrees short of 140 the hook ends at Black (the f's F_TAIL_END), F_TAIL_REG at Regular."""
    rx = _f_hook(p)[3]
    # a wider hook at Black, turned a little less far: at Regular's size the inner edge of Black's hook curled up
    # against the stem and nicked it. F_TAIL 0.5 -> 0.35 (round 4): it ran 303 units left of the stem (Inter's 193), and the f,
    # spaced from it, stood 82 units right of Inter's with a hole before it ("e f g")
    rxb, ryb = rx * (0.9 + F_TAIL * p.heavy), rx * (0.99 + 0.2 * p.heavy)
    cyb = p.desc + p.H / 2 + ryb
    g.tail_was = g.arc(x - rxb, cyb, rxb, ryb, -140 + turn * p.heavy, 0)  # the round-4 tail, which the spacing keeps (tail_give)
    return g.arc(x - rxb, cyb, rxb, ryb, -140 + lerp(F_TAIL_REG, turn, p.heavy), 0), cyb


def tail_give(g, p, hook, rest, **kw):
    """What the shorter Regular tail (F_TAIL_REG) takes off the ink on the left, in sidebearings: given back, so the stem keeps its
    place and the advance its value (test_advances_at_regular_match_a855b5e0). Nothing at Black, whose tail is unchanged."""
    left = lambda segs: min(contour_bounds(c)[0] for c in expand(Stroke(segs + rest, **kw), p.V, p.H))  # noqa: E731
    return (left(hook) - left(g.tail_was)) / p.S


@glyph('f', 0x66)
def _f(g, p):
    V, H = p.V, p.H
    w, xs, end, rx = _f_hook(p)
    # Black's hook is rounder than tall: a tall narrow arc left a slit between its tip and the stem (the bite)
    ry = rx * (1.15 - 0.32 * p.heavy)
    top = p.asc + p.ov * 0.3
    cy = top - H / 2 - ry
    sx = xs + V / 2
    ext = F_HOOK_CAP * V * max(0.0, p.ap) / 7  # Caption only (ap 7); Regular and Display are unchanged
    give = ext * (1 + math.cos(math.radians(end))) / p.S  # what the longer hook adds to the ink's width, in sidebearings
    top_hook = g.arc(sx + rx + ext, cy, rx + ext, ry, 180, end)
    g.anchors['stem_x'] = sx  # ƒ's hook
    if p.italic:
        # the italic f descends and hooks left under the preceding letter
        hook, cyb = _italic_descender(g, p, sx, F_TAIL_END)
        # square ends (cut='n'): the heavy 'v' cut turned the descender's tip into a spike and left a sliver
        g.stroke(hook + [L((sx, cyb), (sx, cy))] + top_hook, caps=('b', 'b'), cut=F_CUT if p.heavy else 'n')
        give_tail = tail_give(g, p, hook, [L((sx, cyb), (sx, cy))] + top_hook, caps=('b', 'b'), cut=F_CUT if p.heavy else 'n')
        # heavier, the hook ran into the feet of x, y, k, r; and the arm, 9% tight at Bold, met a T
        # The heavy hook is wider (_italic_descender) and pushed the stem right: ef, af, gef read as two words at 600-900. The f
        # sits closer instead; kern.py keeps the hook off the feet of x, y, k, r.
        # Bold sits closer still (the h (1 - h) term is nothing at Regular and at Black): between the two masters the hole was back at 600-700
        # Round 4 (narrower top hook and tail): -1.0 / +0.3 -> -1.6 / +0.8 at Black, so the white after the crossbar matches Regular's
        # (fu 0.68 -> 0.95 of the nn gap) and the stem sits as close to the letter before as Inter's; Bold's tuck 1.8 -> 1.0 and its
        # right side F_BOLD_OPEN wider, or 700 set ef and fu at 0.79 and 0.83 of the nn gap (Regular 0.91, 0.93)
        g.sb = (-0.2 - 1.6 * p.heavy - F_BOLD_TUCK * p.heavy * (1 - p.heavy) + F_GIVE[1] * p.heavy / p.S + give_tail, 0.15 + 0.8 * p.heavy + F_BOLD_OPEN * p.heavy * (1 - p.heavy) - give)
        arm = F_ARM_IT * V * p.heavy
        # Heavy, the crossbar's left end follows the slant (as Inter Italic's does), so its top corner stands back from an r's arm
        # (rf 0.61x Inter Italic's white at Black, now 0.97x) while its bottom one keeps the e's (ef at most 1.15x the nn gap). The
        # right end stays square: slanted, its top corner closed ft to 0.26x the nn gap.
        g.hbar(arm, w * 0.96, p.xh - H, caps=('s' if p.heavy else 'b', 'b'))
        g.ht = 'a'
        return
    else:
        g.stroke([L((sx, 0), (sx, cy))] + top_hook, caps=('b', 'b'), cut=F_CUT if p.heavy else 'n')
        g.sb = (0.45, 0.2 + F_RSB * p.heavy + F_BOLD_RSB * p.heavy * (1 - p.heavy) + F_GIVE[0] * p.heavy / p.S - give)  # crossbar overhang, as for t (fo, ft sat 15% tighter than the references'); F_RSB 0.4 -> 0.2 with the shorter hook (round 4)
        arm = F_ARM * V * p.heavy
    g.hbar(arm, w * 0.96, p.xh - H)
    g.ht = 'a'


if family.NAME == 'serif':
    @glyph('f.hook')
    def _florin(g, p):
        """ƒ upright: the f with the j's tail, no foot. The other families lay f and j over each other (build.add_composites)."""
        if p.italic:
            return _f(g, p)
        _f(g, p)
        s, x = g.strokes[0], g.anchors['stem_x']
        rx = 70 + p.V * 0.3
        cy = p.desc + p.H / 2 + rx * 1.15
        g.strokes[0] = Stroke(g.arc(x - rx, cy, rx, rx * 1.15, -120, 0) + [L((x, cy), s.segs[0][2])] + s.segs[1:], caps=('b', 'b'), cut=s.cut)


T_STEM_IN = 0.25
# Round 4, cycle 3: how far Black's inner corner closes from Regular's round (0.88 left an 18-unit radius, Inter's Black 44): at
# 230-300 px the stem's edge ran into the foot through a pinch, a nub in the italic, where the slant turns it 100 degrees. 0.73: 40.
T_SQUARE = 0.73


@glyph('t', 0x74)
def _t(g, p):
    heavy = p.heavy
    # Heavy t's widen so the crossbar still reaches past the stem on the right.
    w = p.nw * (0.6 + 0.14 * heavy)
    V, H = p.V, p.H
    # Black's stem sits T_STEM_IN stems further left, as the f's: its crossbar's left arm ran 117 units and its right 69 (Inter's
    # Black 67 and 91), so the t read narrow on the right with white before it
    xs = w * 0.24 + V * (0.12 - T_STEM_IN * heavy)
    g.hbar(0, w * 0.96, p.xh - H)
    # Stem and foot are one outline, drawn directly rather than as a stroke: a stroke turning a
    # corner tighter than half its width folds on the inside, and Geist's and Inter's heavy t
    # turns with an almost square inner corner. Every radius is a master parameter, so the same
    # points interpolate from Regular's round hook to Black's square foot.
    xl, xr = xs, xs + V  # stem edges
    yb = -p.ov * 0.4  # underside of the foot
    ytop = p.xh + (p.asc - p.xh) * 0.62
    hf = H * (1 - 0.1 * heavy)  # foot thickness at the corner
    yi = yb + hf  # top of the foot
    rx = w - xs - V * 0.4  # the Regular hook's centreline radius
    ri = (rx - V / 2) * (1 - T_SQUARE * heavy)  # inner corner: round at Regular, near square at Black
    xe = xr + V * (2.1 - 1.55 * heavy)  # end of the foot
    # Thin keeps its hook short and tight. Regular's radius on a 22-unit stem is wider than the
    # foot is long (the inner arc ran past the foot's end and the outline folded into a blob), so
    # the radius halves and the foot always reaches past the end of the inner arc, as Regular's does.
    f = thin_blend(p)
    ri = lerp(ri * 0.5, ri, f)
    xe = lerp(xr + ri + V * 1.8, xe, f)
    rise = hf * 0.25 * (1 - heavy)  # Regular's foot lifts a little toward its end, Black's is flat
    end_bot = yb + hf * 0.2 * (1 - heavy)
    roy = (rx * 0.9 + H / 2) * (1 - 0.45 * heavy)  # outer corner, up the stem
    rox = min(roy * 1.1, (xe - xl) * 0.7)  # outer corner, along the foot
    # At Thin the outer corner must run concentric with the inner one (a stroke's width apart),
    # or the two arcs drift apart across the bend and fill it with a dark blob. From Regular up
    # the heavier corner is deliberate, so this fades out by wght 400.
    roy, rox = lerp(ri + hf, roy, f), lerp(ri + V, rox, f)
    k = p.k
    inner_end = (xr + ri, yi)
    d = xe - inner_end[0]
    bot = (xl + rox, yb)
    db = xe - bot[0]
    contour = [
        L((xl, ytop), (xr, ytop)),
        L((xr, ytop), (xr, yi + ri)),
        ('C', (xr, yi + ri), (xr, yi + ri * (1 - k)), (xr + ri * (1 - k), yi), inner_end),
        ('C', inner_end, (inner_end[0] + d * 0.5, yi), (xe - d * 0.2, yi + rise), (xe, yi + rise)),
        L((xe, yi + rise), (xe, end_bot)),
        ('C', (xe, end_bot), (xe - db * 0.35, yb), (bot[0] + db * 0.3, yb), bot),
        ('C', bot, (xl + rox * (1 - k), yb), (xl, yb + roy * (1 - k)), (xl, yb + roy)),
        L((xl, yb + roy), (xl, ytop)),
    ]
    g.raw.append(orient(contour, outer=True))
    # the crossbar reaches left: 0.3 let it touch the stem before it at Black ("ht"). On the right,
    # Regular's foot lifts away from the next letter; Black's runs flat along the baseline and
    # touched a following z. The italic's z slants its baseline bar further under the t.
    # the italic t sat 15-25% looser than Inter's and Plex's on both sides, and Bold's left side
    # 15% looser in both styles. Where that brings a diagonal's foot against the crossbar at
    # Black, kerning opens the pair (kern.OWN_SHAPE_PAIRS).
    g.sb = ((0.4 - 0.3 * heavy) if p.italic else (0.55 - 0.25 * heavy), (0.05 + 0.25 * heavy) if p.italic else (0.25 + 0.35 * heavy))  # Black's right 0.2 -> 0.35 with the longer right arm (T_STEM_IN): tu 0.73 -> 0.8 of the nn gap, Inter's 0.80
    g.anchors['topright_x'] = xs + V + p.S * 0.4
    g.anchors['edge_x'] = xs + V
    # ť's comma reaches the ascender, as ď's and ľ's (and Inter's, Geist's); Black's stands higher, off the crossbar
    # (round 20: the Caption master's too, whose lower crossbar and longer comma met in Sans and Condensed)
    g.anchors['topright_y'] = p.asc + 30 * black_share(p) + (30 * caption(p) if R11 and R20 else 0)


# Black's k and w thin their strokes into the joints, as Inter's do: the arm toward the stem and the leg toward the arm (K_JOIN of
# the stroke at that end, on a straight taper), the w's four strokes toward their feet (W_JOIN). At full weight the crotches
# were clotted: the white between the k's stem and arm reached 0.29 x-heights down at Black (Inter's 0.38; the italic's 0.24), the
# w's top crotches 0.50 (Inter's 0.59). The italic's arm leans closer over its stem, so it thins further (K_JOIN_IT) and along its
# whole length (the italic's sliver allowance, Inter Italic's 62, has the room).
K_JOIN, K_JOIN_IT, W_JOIN = 0.55, 0.65, 0.8
# Round 4, cycle 3: the upright leg thins along its whole length, as the italic's does (K_LEG_REACH halves; it was 1). Thinned over
# its first half only, drawn as two straight sides, its left edge bent where the thinning stopped: a step halfway down the leg.
K_LEG_REACH = 2


def _k_taper(g, kj, reach):
    """The last diagonal drawn, thinned to kj at its start over `reach` halves of it: the upright's over its first half only, as
    tapered all along its arm's far end turned into a wedge at Black (quality's sliver 52 against Inter's 46)."""
    st = g.strokes.pop()
    (_, q0, q1), = st.segs
    m = ((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2)
    g.stroke([L(q0, m), L(m, q1)], ws=st.ws, caps=st.caps, taper=(kj, 1), reach=(reach, None))


@glyph('k', 0x6B)
def _k(g, p):
    w = p.nw * (0.94 + 0.08 * p.heavy)
    g.vstem(0, 0, p.asc)
    kj = 1 - (1 - (K_JOIN_IT if p.italic else K_JOIN)) * p.heavy
    a0, a1 = g.diag(p.V / 2, p.xh * (0.3 - 0.04 * p.heavy), w - 6, p.xh, 'c', 'r', ws=0.92, caps=('v', 'h'))  # as K
    _k_taper(g, kj, 2 if p.italic else 1)
    t = 0.42
    j = (a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t)
    g.diag(j[0], j[1], w, 0, 'c', 'r', ws=0.95, caps=('b', 'h'))
    _k_taper(g, kj, 2 if p.italic else K_LEG_REACH)
    g.ht = 'a'
    g.sb = (1, 0.28 + (0.02 + 0.25 * p.heavy if p.italic else 0))  # ke, ky sat 20% tighter than in Geist and Inter


@glyph('kgreenlandic', 0x138)
def _kra(g, p):
    w = p.nw * 0.94
    g.vstem(0, 0, p.xh)
    a0, a1 = g.diag(p.V / 2, p.xh * 0.3, w - 6, p.xh, 'c', 'r', ws=0.92, caps=('v', 'h'))
    t = 0.42
    j = (a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t)
    g.diag(j[0], j[1], w, 0, 'c', 'r', ws=0.95, caps=('b', 'h'))
    g.sb = (1, 0.1)


# Black's v w y: the diagonals met in a crotch 60 units deep under a nearly solid wedge (v 450 wide with two 170-unit strokes; Inter's
# is 590). They are wider (what the width rule leaves: the reflow line holds one v) and their strokes lighter, as a drawn Black's
# diagonals are, so the white reaches a third of the way down.
V_WIDER, W_WIDER, V_LIGHTER = 34, 35, 0.10  # W_WIDER 70 -> 35 (round 4): with DIAG_TRIM halved, Black's w ran 1.46x its n (Inter's 1.35x)


def flat_pen(p, H=None):
    """Round 4, cycle 3: the pen of a stroke whose horizontal edges stand on the baseline or the cap height (E F L T Z z 7 bars,
    B D P R bowls). The italic's pen leans with the slant, so it draws a horizontal 5.5 units thicker than H at Black: those bars
    stood 3 units under the baseline and over the cap height, a step against the stem's square end at every corner (E's four,
    L's, B's). Black's pen draws them H thick; Regular is unchanged."""
    H = p.H if H is None else H
    if not p.italic:
        return (p.V, H)
    c = pen_thickness((1.0, 0.0), 1.0, 0.0, p.slant)  # the share of V in a horizontal's thickness
    return (p.V, lerp(H, (H - p.V * c) / (1 - c), p.heavy))


def exact_shift(g, dx, dy, ws):
    """Round 4, cycle 3: how far Black's italic moves a diagonal end anchored by its edge so the edge lands where the italic draws
    it (G.hw's `exact`), leaving Regular's anchors where they were: an end measured upright stood 3-8 units past the stem or bar
    it meets (M's top corners, the 4's bar end)."""
    return (g.hw(dx, dy, ws, exact=True) - g.hw(dx, dy, ws)) * g.p.heavy


def _vertex_step(g, dx, dy, ws):
    """Round 4, cycle 3: in the italic a / stroke is drawn wider than a \\ one (the pen leans with the slant), so where the two
    meet in a vertex centred on each other the wider one's corner stood out past the other's edge: a 10-unit spur at the foot of
    Black's v and w, and on the w's middle apex. Black's / ends at a foot (and the \\ at the apex) move over by the difference, so
    the corners meet. dx, dy: the strokes' run and rise. Regular is unchanged."""
    p = g.p
    if not p.italic:
        return 0.0
    return (g.hw(dx, dy, ws, exact=True) - g.hw(-dx, dy, ws, exact=True)) * p.heavy


@glyph('v', 0x76)
def _v(g, p):
    w = p.dnw * 1.10 + V_WIDER * p.heavy  # diagonals need room: v was 0.9x the references' width at Regular and Black
    ws = 0.93 - V_LIGHTER * p.heavy
    g.diag(0, p.xh, w / 2, 0, 'l', 'c', ws=ws)
    g.diag(w, p.xh, w / 2 + _vertex_step(g, w / 2, p.xh, ws), 0, 'r', 'c', ws=ws)
    # spaced against Geist's and Inter's (and Inter's and Plex's italics) pair by pair: it sat
    # about 15% tighter beside round and straight letters
    g.sb = (0.25, 0.25)


@glyph('w', 0x77)
def _w(g, p):
    w = p.dnw * 1.64 + W_WIDER * p.heavy  # v, w, x, y and z were 0.88-0.91x Geist's and Inter's width at Regular
    ws = 0.86 - V_LIGHTER * p.heavy
    wj = 1 - (1 - W_JOIN) * p.heavy
    step = _vertex_step(g, w / 4, p.xh, ws)
    g.diag(0, p.xh, w * 0.25, 0, 'l', 'c', ws=ws, taper=(1, wj))
    g.diag(w / 2, p.xh, w * 0.25 + step * wj, 0, 'c', 'c', ws=ws, taper=(1, wj))
    g.diag(w / 2 + step, p.xh, w * 0.75, 0, 'c', 'c', ws=ws, taper=(1, wj))
    g.diag(w, p.xh, w * 0.75 + step * wj, 0, 'r', 'c', ws=ws, taper=(1, wj))
    # spaced against Geist's and Inter's (and Inter's and Plex's italics) pair by pair: it sat
    # about 18% tighter beside round and straight letters
    g.sb = (0.36, 0.36)


# Black's x and z were 0.87x and 0.84x of its n (Inter's 0.94x, 0.91x): the diagonal trim (params.DIAG_TRIM) pinched them beside n and o
X_WIDER, Z_WIDER = 50, 30
X_SB_HEAVY = 0.05


@glyph('x', 0x78)
def _x(g, p):
    w = p.dnw * 1.07 + X_WIDER * p.heavy
    g.diag(0, p.xh, w, 0, 'l', 'r', ws=0.93)
    g.diag(w, p.xh, 0, 0, 'r', 'l', ws=0.9)
    # spaced against Geist's and Inter's (and Inter's and Plex's italics) pair by pair: it sat
    # about 12% tighter beside round and straight letters
    # 0.2 left it 14 units wide at Regular where Inter's is 32; Black's was already as tight as Inter's (11)
    # (Thin's opened white is not added: its x was 35 against Inter's 29, and the diagonals already breathe)
    sb = (0.4 - X_SB_HEAVY * p.heavy + (X_SB_IT * p.heavy if p.italic else 0)) / p.opened
    g.sb = (sb, sb)


@glyph('y', 0x79)
def _y(g, p):
    w = p.dnw * 1.10 + V_WIDER * p.heavy
    ws = 0.93 - V_LIGHTER * p.heavy
    a = g.diag(w, p.xh, w * 0.36, p.desc, 'r', 'c', ws=ws, caps=('h', 'h'))
    if not p.italic:
        # The italic's curled tail, ending horizontal, on the upright too (Geist's curls as well): a straight
        # diagonal cut off flat read as chopped, and a bent wedge as a boot. The curl grows with weight, so
        # Regular's stays near its straight tail.
        g.strokes.pop()
        (x0, y0), (x1, y1) = a
        d = math.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / d, (y1 - y0) / d
        t = (p.desc * 0.15 - y0) / (y1 - y0)
        q = (x0 + (x1 - x0) * t, p.desc * 0.15)
        reach = 0.45 + 0.55 * p.heavy
        end = (lerp(x1, w * 0.06, reach), p.desc + p.H * 0.55)
        dist = math.hypot(q[0] - end[0], q[1] - end[1])
        tail = ('C', q, (q[0] + ux * dist * 0.45, q[1] + uy * dist * 0.45), (end[0] + dist * 0.4, end[1]), end)
        g.stroke([L(a[0], q), tail], caps=('h', 'b'), ws=ws)
    if p.italic:  # the right stroke turns into a curved tail instead of a straight descender
        g.strokes.pop()
        (x0, y0), (x1, y1) = a
        d = math.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / d, (y1 - y0) / d
        t = (p.desc * 0.15 - y0) / (y1 - y0)
        q = (x0 + (x1 - x0) * t, p.desc * 0.15)
        end = (w * 0.06, p.desc + p.H * 0.55)
        dist = math.hypot(q[0] - end[0], q[1] - end[1])
        tail = ('C', q, (q[0] + ux * dist * 0.45, q[1] + uy * dist * 0.45), (end[0] + dist * 0.4, end[1]), end)
        g.stroke([L(a[0], q), tail], caps=('h', 'b'), ws=ws)
    # the left arm ends below the baseline, on the right stroke's centreline: a cut exactly at
    # the baseline leaves its corner showing at heavy weights
    yj = -p.H * 0.5
    g.diag(0, p.xh, on_line(*a, yj), yj, 'l', 'c', ws=ws, caps=('h', 'b'))
    # ỵ's dot below sits right of the descender, under where the arms meet (as Inter's); centred,
    # it disappeared into the descender
    g.anchors['bottom_x'] = on_line(*a, 0) + p.V * 0.5 + p.dot * 0.55
    # spaced against Geist's and Inter's (and Inter's and Plex's italics) pair by pair: it sat
    # about 20% on the left, tighter beside round and straight letters
    g.sb = (0.42, 0.25)


# Round 4, cycle 3: at Black the z's diagonal runs out of its bars' inner corners, as Inter's does: anchored at the bars' centrelines,
# its edges met the bars' inner faces 45 units in from the bars' ends, a ledge on the baseline bar at the left and under the top bar
# at the right. Its ends and edges are anchored Z_LAP units inside the bars, so the two outlines overlap (3 at opsz 48; on the faces they
# left a hairline seam at 900 opsz 48); the ledge left is 8-11 units.
Z_LAP = 6


def z_caps(p):
    """Round 5: the italic's heavy z and Z bars end along the slant, as Inter Italic's do. Cut square, the top bar's end stood over
    the diagonal's edge as a step on the right (and the baseline bar's on the left); Regular keeps square ends and its advances."""
    return ('s', 's') if p.italic else ('b', 'b')


def _z_diag(g, xr, top, xl):
    """z and Z: the diagonal from the top bar's right end (xr) to the baseline bar's left end (xl), its edges and ends anchored at
    Black Z_LAP inside the bars' inner faces (the upright's at their centrelines up to Regular)."""
    # The italic's bars end along the slant (z_caps), through the anchors themselves, and the diagonal's edges are anchored Z_LAP
    # inside the bars' inner faces at every weight, so they run on along those ends. (Square to the bars, the ends stood where the
    # slant puts the bars' centrelines, and the anchors moved back along the slant to meet them; anchored at the centreline up to
    # Regular, the edge left a shelf under the bar's end at 400-800, the step JUDGING.md lists.)
    # Round 30: the upright's too, at every weight: from the centrelines its edge left a shelf of 23-25 units under each bar at Regular.
    k = g.p.H / 2 - Z_LAP
    g.diag(xr, top - g.p.H / 2 - k, xl, g.p.H / 2 + k, 'r', 'l', ws=0.95, exact=(True, True))


@glyph('z', 0x7A)
def _z(g, p):
    w = p.dnw * 0.95 + Z_WIDER * p.heavy
    g.hbar(w * 0.04, w * 0.98, p.xh - p.H, pen=flat_pen(p), caps=z_caps(p)).hbar(0, w, 0, pen=flat_pen(p), caps=z_caps(p))
    _z_diag(g, w * 0.98, p.xh, 0)  # as Z's: the italic's ends stood out past the bars at Black, a step on the right
    # the italic's baseline bar slants out under the next letter: heavy, it met X and A
    g.sb = (0.64, 0.64 + ((0.12 + 1.0 * p.heavy) if p.italic else 0))


# ============================================================================================
# Figures (tabular by default: one advance for all ten)
# ============================================================================================


def fw(p):
    return p.fig_adv - 2 * p.Sfig * 0.62


@glyph('zero', 0x30)
def _zero(g, p):
    # wider than the other figures, as Inter's is (0.98 of the figure width was 6% narrower at Regular and 12% at
    # Black); the tabular advance is fixed, so the extra comes out of its sidebearings
    g.oval(0, -p.ov, fw(p) * (1.01 + 0.03 * p.heavy), p.cap + p.ov, k=p.k + CAP_O_SQUARE * p.heavy)  # squarer at Black, as O (sheared, not drawn: drawn, its ink width fell under quality.ZERO_MIN_SHARE)
    g.tab = True
    g.ht = 'c'


@glyph('zero.slash')
def _zero_slash(g, p):
    w = fw(p) * 0.98
    g.oval(0, -p.ov, w, p.cap + p.ov, k=p.k + CAP_O_SQUARE * p.heavy)
    g.line((w * 0.22, p.cap * 0.2), (w * 0.78, p.cap * 0.8), ws=0.7, caps=('b', 'b'))
    g.tab = True
    g.ht = 'c'


@glyph('zero.dot.tf')
def _zero_dot(g, p):
    w = fw(p) * (1.01 + 0.03 * p.heavy)  # the ring is zero's, so ss01 changes nothing about the width
    g.oval(0, -p.ov, w, p.cap + p.ov, k=p.k + CAP_O_SQUARE * p.heavy)
    # The dot is the period's, the largest the counter holds: at Black the counter is narrower than the period's dot is
    # wide, so the dot narrows to 45% of it and stands taller than wide (up to 1.5x), clear of the ring on every side.
    cw = w - 2 * p.V
    dw = min(p.dot, 0.45 * cw)
    dh = min(p.dot, 1.5 * dw)
    cy = p.cap / 2
    g.line((w / 2, cy - dh / 2), (w / 2, cy + dh / 2), w=dw)
    g.tab = True
    g.ht = 'c'


# Old-style figures (onum): 0 1 2 stand at the x-height, 3 4 5 7 9 hang below the line, 6 8 keep
# the lining height (as IBM Plex's). Only the short three are drawn: the figure's own function at
# 1.04 x-height, which is where Plex's sit. The hanging five are composites (build.py).
OSF_HEIGHT = 1.04


def _osf(fn):
    import copy

    def draw(g, p):
        pc = copy.copy(p)
        pc.cap = p.xh * OSF_HEIGHT
        fn(g, pc)
        g.ht = 'x'

    return draw


ONE_FLUSH = 1.0


def pnum_left(p, name):
    """Family hook (a sibling's family.py may replace it): units added to a proportional figure's left sidebearing. Sans: none."""
    return 0.0

ONE_FLAG_IT = (50, 0.15)  # italic: units further left, share of the cap lower
ONE_STEM_IT = 0.0


@glyph('one', 0x31)
def _one(g, p):
    w = fw(p)
    it = 1.0 if p.italic else 0.0
    xs = w * (0.55 + ONE_STEM_IT * it)
    g.vstem(xs - p.V / 2, 0, p.cap)
    end = (w * 0.12 + 6 + 20 * p.heavy - ONE_FLAG_IT[0] * it * p.heavy, p.cap * (0.74 - ONE_FLAG_IT[1] * it * p.heavy))  # Black's flag reached 10% further left than Inter's (12 -> 20 once it started at the top)
    start = (xs, p.cap - p.H * (0.4 + 0.5 * p.heavy))  # Black's flag starts lower: its square start poked a spur above the stem top (2 units upright, 5 italic)
    # Black's flag moves up (ONE_FLUSH of the way) until its upper corner sits on the stem's top left corner, as Inter's does: from
    # 123 under the top the stem stood 60 units proud of the flag, a notch over a separate block
    flush = start
    for _ in range(4):
        t = norm((flush[0] - end[0], flush[1] - end[1]))
        half = pen_thickness(t, p.V, p.H) * 0.82 / 2
        flush = (xs - p.V / 2 + 3 + t[1] * half, p.cap - 3 - 2.5 * it * p.heavy - t[0] * half)  # the italic's lower flag end tilts the cap: its corner rose 2 units over the stem
    start = (lerp(start[0], flush[0], ONE_FLUSH * p.heavy), lerp(start[1], flush[1], ONE_FLUSH * p.heavy))
    g.line(start, end, ws=0.82, caps=('b', 'b'))
    g.tab = True
    g.ht = 'c'


TWO_HEAD = (23, 0.15, 0.07)  # at Black: degrees the bowl's end moves back, the spine's first handle's growth (share of its length) and the bowl's drop (share of the cap)


@glyph('two', 0x32)
def _two(g, p):
    w = fw(p)
    V, H = p.V, p.H
    cx, cy, rx, ry = g.box(w * 0.03, p.cap * (0.42 - TWO_HEAD[2] * p.heavy), w, p.cap + p.ov)
    # Black's bowl ends earlier on the ellipse and the spine takes the turn on a longer handle: the ellipse's side has a radius of 108
    # under a pen of 190, so the counter's inner edge turned from the vertical to the diagonal on a radius of 13 and showed a corner
    # at the neck (Inter's counter is round there)
    end = -38 + TWO_HEAD[0] * p.heavy
    arc_ = g.arc(cx, cy, rx, ry, 158 - p.ap, end)
    pe = arc_[-1][-1]
    tx, ty = arc_[-1][-1][0] - arc_[-1][-2][0], arc_[-1][-1][1] - arc_[-1][-2][1]
    t = norm((tx, ty))
    # outer edge of the foot lands exactly on the bar's start (Black: measured as the italic draws it, see hw; the bar drawn H thick,
    # not the slanted pen's 3 more, so its top meets the foot: the corner stood out as a ledge 4 units wide)
    tgt = (lerp(g.hw(-0.12, -0.3), g.hw(-0.12, -0.3, exact=True), p.heavy), H)
    d = math.hypot(tgt[0] - pe[0], tgt[1] - pe[1])
    spine = ('C', pe, (pe[0] + t[0] * d * (0.35 + TWO_HEAD[1] * p.heavy), pe[1] + t[1] * d * (0.35 + TWO_HEAD[1] * p.heavy)), (tgt[0] + d * 0.12, tgt[1] + d * 0.3), tgt)
    # the top ends in a near-flat face, as c s 3 do (cut 't'): turned to the vertical, the cut ran along a stroke that is itself
    # steep there, and Black's 2 began with a beak
    g.stroke(arc_ + [spine], caps=('b', 'h'), cut='t')  # the spine's foot joins the base bar; only the top is a terminal
    g.hbar(0, w, 0, **({'w': H} if p.heavy else {}))
    g.tab = True
    g.ht = 'c'


glyph('zero.osf')(_osf(_zero))
glyph('one.osf')(_osf(_one))
glyph('two.osf')(_osf(_two))


@glyph('three', 0x33)
def _three(g, p):
    # wider than the other figures, or its bowls pinch: Black's 3 was 0.80x Geist's and Inter's
    # width, Regular's 0.90x
    w = fw(p) * (1.06 + 0.02 * p.heavy)
    H = p.H
    ym = p.cap * 0.56
    cxu, cyu, rxu, ryu = g.box(w * 0.06, ym - H / 2, w * 0.95, p.cap + p.ov)
    cxl, cyl, rxl, ryl = g.box(0, -p.ov, w, ym + H / 2)
    # terminals sit 10° further round than they first did at every weight (Regular's 3 was open
    # and light, 0.86x the references' ink)
    g.stroke(g.arc(cxu, cyu, rxu, ryu, 162 - p.ap, -90), caps=('b', 'b'), cut='h')
    # the bar starts where the bowls end; heavier, its square left end stuck out as a spur
    g.hbar(w * 0.36 + (cxu - w * 0.36) * 0.5 * p.heavy, cxu + 2, ym - H / 2)
    g.stroke(g.arc(cxl, cyl, rxl, ryl, 90, -160 + p.ap), caps=('b', 'b'), cut='h')
    g.tab = True
    g.ht = 'c'


@glyph('four', 0x34)
def _four(g, p):
    w = fw(p)
    V, H = p.V, p.H
    # heavy 4 drops its bar and lightens its diagonal, or the counter closes (Black: 0.29x)
    # Regular sits its stem further right and its bar lower too: its counter was 0.73x Geist's
    # and Inter's, and 0.65x Inter's and Plex's in the italic (Black is unchanged)
    xs = w * (0.79 if p.italic else 0.77)  # the slanted triangle runs smaller
    yb = p.cap * (0.23 - 0.05 * p.heavy)
    g.vstem(xs - V / 2, 0, p.cap)
    g.hbar(0, w, yb, caps=z_caps(p))
    # heavier, the diagonal meets the stem's middle rather than its right edge, opening the counter
    x0 = xs + V / 2 - V * 0.5 * p.heavy
    # Round 30: it ends Z_LAP under the bar's top, its edge on the bar's corner (as Z's): from the centreline the bar stood out 20 units left of it
    g.diag(x0, p.cap, 0, yb + H - Z_LAP, 'r', 'l', ws=0.9 - 0.15 * p.heavy, caps=('h', 'h'), exact=(False, True))
    g.tab = True
    g.ht = 'c'


# FIVE_TAIL: degrees Black's bowl runs on round the lower left (it ends at -174). It stopped at -160 and ended in a wedge with a long
# sloping face, its outer corner 126 up beside Inter's 221; now the end is blunt, the outer edge near vertical under a near-flat cut, the
# corner 187 up, and the face the full stroke thick (187 against Inter's 192). The end stays above -180, where the arc would gain a
# segment, and 28 (-178) cost 140 bytes more in the full font.
FIVE_TAIL = 24
FIVE_START = 0.15
FIVE_LEAN = 0.2  # rise over run of the foot (Inter's 0.2): see _five


@glyph('five', 0x35)
def _five(g, p):
    w = fw(p)
    V, H = p.V, p.H
    xl = w * 0.1
    # Black's stem runs up to the cap height and the bar starts inside it, by the half bar the slant leans the stem over: in the
    # italic the bar's square end and the slanted stem crossed at mid-bar, a notch of 12 units at the top left corner
    g.hbar(xl + 10 + H / 2 * p.slant + 2, w * 0.93, p.cap - H)  # from the stem's own left edge: a square corner
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.cap * 0.63)
    # The bowl starts under the stem, Black's a third of a stem right of its middle: from the middle its thin start left a small hook
    # below the foot. The angle stays in one quadrant.
    xsm = xl + V / 2
    a0 = math.degrees(math.acos(max(-1.0, min(1.0, (xsm + 0.3 * V * p.heavy - cx) / rx))))
    start = '-' if family.NAME == 'serif' else 'b'  # as square, but Serif hangs a ball on every curved 'b' end
    bowl = Stroke(g.arc(cx, cy, rx, ry, a0, -150 + p.ap - (FIVE_TAIL + TERM_RUN) * p.heavy), taper=(0.6 + FIVE_START * p.heavy, term_taper(p)), caps=(start, 'b'), cut='h')
    # Round 7: the stem is drawn as its outline so its foot can lean, its left corner FIVE_LEAN stems higher than its right. Cut flat, the
    # foot ran level with the counter's top, a shelf as wide as the stem over a slit of white (Inter's foot rises to the left).
    # Round 30: the foot runs from there through the lower corner of the bowl's start to the counter's own edge under the stem's right
    # side, in every master. Placed apart from the bowl, it met that edge at Regular and at Black only: at 500-800 a tooth of up to 10
    # units hung under the counter's top.
    (xt, yt), xb = (xsm + 10, p.cap - H / 2 + pen_thickness((1.0, 0.0), V, H, p.slant) / 2), xsm
    if family.NAME == 'serif':  # its bar is a thin stroke, no thicker in the italic
        yt = p.cap
    yc, k = p.xh / 2, p.slant  # the italic slants the centre line and then pens it: the edge is read off that and slanted back
    _, edge = _open_sides(bowl.transformed(lambda q: (q[0] + (q[1] - yc) * k, q[1]), slant=k), V, H)
    back = lambda q: (q[0] - (q[1] - yc) * k, q[1])  # noqa: E731
    (xp, yp), hw = back(edge[0][1]), g.hw(xt - xb, yt - p.cap * 0.45)
    t0, t1 = 0.0, 1.0
    for _ in range(30):
        t = (t0 + t1) / 2
        t0, t1 = (t, t1) if back(seg_point(edge[0], t))[0] < xb + hw else (t0, t)
    xr, yr = back(seg_point(edge[0], t0))
    yl = yp + FIVE_LEAN * (xp - xb + hw)
    xl = xb - hw + (xt - xb) * (yl - yp) / (yt - yp)
    g.raw.append(orient([L((xl, yl), (xp, yp)), L((xp, yp), (xr, yr)), L((xr, yr), (xt + hw, yt)), L((xt + hw, yt), (xt - hw, yt)), L((xt - hw, yt), (xl, yl))], outer=True))
    g.strokes.append(bowl)
    g.tab = True
    g.ht = 'c'


@glyph('six', 0x36)
def _six(g, p):
    w = fw(p)
    _six_strokes(g, p, w)
    g.tab = True
    g.ht = 'c'


SIX_HOOK = (0.08, 12, FLAT_TILT)
# Round 7: SIX_CAP8, share of the bowl's top and bottom the Caption master takes off (as A_CAP8, E_CAP8). Caption's flatter contrast adds 12 units to every horizontal, and a figure's height does not grow with
# the x-height: the 6 and 9 counters at 900/8 were 0.83x Text Black's (Caption Regular's 0.88x), the bowl's white filled in.
SIX_CAP8 = 0.25 if R7 else 0.0


def _six_strokes(g, p, w):
    V = p.V
    # a taller bowl and, at Regular, a hook running further round: the 6 and 9 carried 0.88x
    # Geist's and Inter's ink at every weight, and Black's counter was 0.80x theirs. Black's hook
    # is drawn on a wider ellipse, so it can end lower without its inner edge folding: ending at
    # 72° on the narrow one, it tapered to a point
    top = p.cap * 0.63
    g.oval(0, -p.ov, w, top, H=bowl_pen(p)[1] * (1 - SIX_CAP8 * caption(p)), drawn=True)
    cx, cy, rx, ry = g.box(0, -p.ov, w * (1.02 + SIX_HOOK[0] * p.heavy), p.cap + p.ov)
    cyb = (-p.ov + top) / 2
    g.stroke([L((cx - rx, cyb), (cx - rx, cy))] + g.arc(cx, cy, rx, ry, 180, 44 - (SIX_HOOK[1] + TERM_RUN) * p.heavy + p.ap * 0.5), caps=('b', 'b'), cut='t', tilt=SIX_HOOK[2], taper=(1, term_taper(p)))  # heavy terminals run round to 28°, where the stroke is steep and a square cut is a clean face: ending higher (58°) left a blade with a notch in its inner edge
    del V


@glyph('nine', 0x39)
def _nine(g, p):
    w = fw(p)
    _six_strokes(g, p, w)
    cap = p.cap
    g.strokes = [s.transformed(lambda q: (w - q[0], cap - q[1])) for s in g.strokes]
    g.tab = True
    g.ht = 'c'


@glyph('seven', 0x37)
def _seven(g, p):
    w = fw(p)
    g.hbar(0, w, p.cap - p.H, pen=flat_pen(p))
    g.diag(w, p.cap - p.H / 2, w * 0.3, 0, 'r', 'c', ws=0.95, caps=('b', 'h'))
    g.tab = True
    g.ht = 'c'


EIGHT_WAIST = 0.03


@glyph('eight', 0x38)
def _eight(g, p):
    w = fw(p)
    # Black's waist sits EIGHT_WAIST higher and its upper bowl is wider by as much a side: its upper counter was a slot 0.6x as
    # wide as Inter's over a flat lower one
    ym = p.cap * (0.55 + EIGHT_WAIST * p.heavy)
    g.oval(w * (0.06 - EIGHT_WAIST * p.heavy), ym - p.H, w * (0.94 + EIGHT_WAIST * p.heavy), p.cap + p.ov)
    g.oval(0, -p.ov, w, ym)
    g.tab = True
    g.ht = 'c'


# ============================================================================================
# Punctuation & symbols
# ============================================================================================


SPACE_BLACK = 7


@glyph('space', 0x20)
def _space(g, p):
    # 28 shorter at Black (round 4): its letters' looser sidebearings set the word gap 1.1x Inter's; Inter's space loses 29% by Black
    # Round 5 (2): the upright Black's own SPACE_BLACK shorter still (heavy ** 4 leaves Bold's within a unit): it pays for the l's longer tail in the
    # width rule's strings, and the word gap stays 0.95x Inter's (test_heavy_spacing_stays_open asks 0.90x)
    g.adv_fixed = round(p.Sfig * 2 + 128 - 28 * p.heavy - (0 if p.italic else SPACE_BLACK) * p.heavy ** 4)


@glyph('nbspace', 0xA0)
def _nbsp(g, p):
    g.adv_fixed = round(p.Sfig * 2 + 128 - 28 * p.heavy - (0 if p.italic else SPACE_BLACK) * p.heavy ** 4)  # as the space


# Round 5: the full stop (and the colon's and semicolon's dots, built from it) is PERIOD_TRIM smaller than the i's dot at
# Regular, fading out toward Thin and Black (period_dot). A square dot reads heavier than Inter's round one of the same area, and
# at 300 to 600 a full-size one was the darkest mark in a line of text. The sidebearings take the difference: the advance holds.
PERIOD_TRIM = 0.08
PERIOD_OPEN = 0.25


def period_dot(p):
    return p.dot * (1 - PERIOD_TRIM * thin_blend(p) * (1 - p.heavy))


@glyph('period', 0x2E)
def _period(g, p):
    d = period_dot(p)
    g.dot(d / 2, 0, d)
    sb = 0.9 + PERIOD_OPEN * p.heavy + (p.dot - d) / 2 / p.S
    g.sb = (sb, sb)


def thin_blend(p):
    """0 at Thin, 1 from Regular up: how far a hairline-only adjustment has faded out."""
    return max(0.0, min(1.0, (p.wght - 100) / 300))


def comma_swing(p):
    # Units the comma's tail sweeps left beyond its own taper: Inter's quotes are 0.9-1.0x as wide as the comma-shaped ones were
    # at Regular and 2x at Thin, where the hairline head is 29 wide and the old tail added 17.
    return lerp(42.0, 14.0, thin_blend(p)) + 14.0 * p.heavy


QUOTE_GAP_HEAVY = 0.08  # double quotes' mark pitch grows by this share of a mark by Black (build.py); a family may change it


def comma_depth(p):
    # in dots; Black's tail ran 1.7x as deep as Geist's and Inter's. Thin's dot is small, so a tail
    # that long in dots is a speck at 14 px (it read as a period): 3.4 dots is 139 units, which
    # reaches Inter's proportions (it descends 0.27 x-heights) and fades to Regular's by wght 400.
    # Black's is 0.72 shorter (0.55 until round 4): 337 tall at opsz 14 and 329 at 48, 1.04x and 1.10x Inter's 325 and 298, which against
    # a cap height 0.96x Inter's made the quotes large wedges beside the letters. 306 now.
    return lerp(3.15, 1.4, thin_blend(p)) - 0.72 * p.heavy


COMMA_HEAD = 0.5
TAIL_THIN = 0.62


def comma_tail(p):
    """The tail's end over its start."""
    return lerp(TAIL_THIN, 0.15, thin_blend(p))

COMMA_STEM = (1.0, 16.0)  # the comma's widest head (stems, units): see comma_shape


def comma_shape(g, d, x, top, depth, swing=0.0, head=COMMA_HEAD):
    """A grotesque comma: a square head one dot wide, then a tail that curves down and to the
    left and tapers. Every curly quote is built from this (’ ” raised, ‘ “ turned), so the
    curve is what tells them apart from the straight ' and ". A straight wedge read as ″."""
    # The head is as wide as the dot from Regular up, but a hairline weight's dot is almost twice
    # its stem, and a comma that wide is a wedge: Inter's Thin comma is a tick about as thick as
    # its stem. The tail's width follows the stem there, with its left edge kept where the dot's is.
    p = g.p
    f = thin_blend(p)
    w = d * (f + (1 - f) * min(1.0, 1.2 * p.V / p.dot))
    if head == COMMA_HEAD:
        # Round 5: from Light to SemiBold the head is no wider than COMMA_STEM (a stem and a few units), as Inter's comma is a
        # stroke about a stem thick: a full dot's width (1.37 stems at Regular) made , ; and the quotes the darkest marks in
        # text at 300 to 600. Thin and Black are under it already; the tail swings further (comma_swing), so the ink box holds.
        w0, w = w, min(w, p.V * COMMA_STEM[0] + COMMA_STEM[1])
        swing += w0 - w
    x -= (d - w) / 2
    # The head is `head` (COMMA_HEAD; the Greek breathings keep 0.95, their own size) of a dot tall before the tail starts to taper, and the tail is longer by what the head gives up. At a
    # full dot the head was a square with a short tail under it: , ; and the quotes built from it were the darkest marks in a
    # paragraph at 300 to 600 (Inter's taper from the top), and Black's quotes were blocks.
    neck = top - d * head
    depth += d * (0.95 - head)
    end = (x - w * 0.6 - swing, neck - depth)
    tail = ('C', (x, neck), (x, neck - depth * 0.45), (x - w * 0.12 - swing * 0.3, neck - depth * 0.8), end)
    # Round 26: a Thin stem's tail at 0.15 of it is a hair that no screen draws, and “ ” , went half missing: TAIL_THIN there
    g.stroke([L((x, top), (x, neck)), tail], w=w, taper=(1, comma_tail(p)), caps=('b', 'b'))


@glyph('comma', 0x2C)
def _comma(g, p):
    d = p.dot
    comma_shape(g, d, d / 2, d, d * comma_depth(p), comma_swing(p))
    g.sb = (0.9 + PERIOD_OPEN * p.heavy, 0.9 + PERIOD_OPEN * p.heavy)


def _straight_quote(p):
    """(stroke width, length, gap between two) of the straight quotes. Inter's are 0.35 em long at Regular and 0.46 at Black (this
    was a fixed 0.24) and a tenth wider than ours at Regular."""
    blend = thin_blend(p)
    return (p.V * (0.95 + 0.14 * blend * (1 - p.heavy)) + 4 * (1 - blend), p.cap * 0.34 + 28 * blend + 45 * p.heavy, p.V * 0.95 + 60 + 24 * (1 - p.heavy))


@glyph('quotesingle', 0x27)
def _quotesingle(g, p):
    w, ln, _ = _straight_quote(p)
    g.line((w / 2, p.cap), (w / 2, p.cap - ln), w=w, taper=(1, 0.8))
    g.sb = (0.9, 0.9)
    g.ht = 'c'


@glyph('quotedbl', 0x22)
def _quotedbl(g, p):
    w, ln, gap = _straight_quote(p)
    for x in (w / 2, w / 2 + gap):
        g.line((x, p.cap), (x, p.cap - ln), w=w, taper=(1, 0.8))
    g.sb = (0.9, 0.9)
    g.ht = 'c'


# EXCLAM_GAP: white kept between the ! stem and its dot, as a share of the cap height (the ? keeps 0.07); 0 leaves Sans's fixed foot at
# 0.27 cap. A family that enlarges its dots sets it: Condensed's Black dot (DOT_UP) rose 6 units into the stem and the ! read as a bar.
# Round 20: Sans's own Black kept 2 to 13 units and closed at text sizes.
EXCLAM_GAP = 0.065 if R20 else 0.0


@glyph('exclam', 0x21)
def _exclam(g, p):
    d = p.dot
    foot = max(p.cap * 0.27, d + p.cap * EXCLAM_GAP) if EXCLAM_GAP else p.cap * 0.27
    g.line((d / 2, p.cap), (d / 2, foot), w=p.V * 1.04, taper=(1, 0.78))
    g.dot(d / 2, 0)
    g.sb = (1, 1)
    g.ht = 'c'


# Round 10: the heavy hook ran 17% wider than Inter's Black ? (0.14), a flat wide cap with a beak; 0.06 keeps its counter open
Q_MARK_HEAVY_W = 0.06


@glyph('question', 0x3F)
def _question(g, p):
    w = p.Hw * (0.78 + Q_MARK_HEAVY_W * p.heavy)  # the heavy hook needs width to keep its counter
    V, H = p.V, p.H
    d = p.dot
    xm = w * 0.47
    # The hook ends a fixed gap above the dot (Black's dot is 227 tall and reached it), and its
    # bowl rises with that end, or the tail runs out flat and turns to a point.
    tgt = (xm, max(p.cap * 0.27, p.dot + p.cap * 0.07))
    cx, cy, rx, ry = g.box(0, tgt[1] + p.cap * (0.15 - 0.03 * p.heavy), w, p.cap + p.ov)
    arc_ = g.arc(cx, cy, rx, ry, 160 - p.ap, -55)
    pe = arc_[-1][-1]
    # the tail leaves along the arc's own tangent: a handle off that line left a kink in the hook's inner edge
    tx, ty = norm((pe[0] - arc_[-1][-2][0], pe[1] - arc_[-1][-2][1]))
    # At Black, hand the arc over to the tail without curvature: the arc turns one way and the tail the other, and a
    # tail that bent at once (a 39-unit handle) made the outer edge turn 30 degrees inside one pen width, a corner. The
    # second handle sits on the tangent line, so the hand-over is smooth in curvature too. Regular's short handle is
    # kept: its pen is thin enough that the edge reads smooth (6 degrees against Inter's 6).
    h = p.heavy
    far = (tgt[0], pe[1] + (tgt[0] - pe[0]) * ty / tx)
    c1 = (lerp(pe[0] + 39 * tx, (pe[0] + far[0]) / 2, h), lerp(pe[1] + 39 * ty, (pe[1] + far[1]) / 2, h))
    c2 = (tgt[0], lerp(tgt[1] + 60, far[1], h))
    g.stroke(arc_ + [('C', pe, c1, c2, tgt)], caps=('b', 'b'), cut='t')
    g.dot(xm, 0)
    del V, H, d
    g.sb = (0.55, 0.6)
    g.ht = 'c'


@glyph('hyphen', 0x2D, 0xAD)
def _hyphen(g, p):
    w = 270 + p.V * 0.3  # Regular's was 0.70x as long as Geist's and Inter's; Black's is kept
    g.hbar(0, w, p.xh * 0.5 - p.H * 0.55, h=p.H * 1.1)
    g.sb = (0.55, 0.55)


ENDASH_W = 500
MINUS_OF_ENDASH = 0.912  # the minus is this much of the en dash's length at most: test_minus_matches_plus asks for 8% shorter


@glyph('endash', 0x2013)
def _endash(g, p):
    g.hbar(0, ENDASH_W, p.xh * 0.5 - p.H * 0.55, h=p.H * 1.1)
    g.sb = (0.0, 0.0)


@glyph('emdash', 0x2014)
def _emdash(g, p):
    g.hbar(0, 1000, p.xh * 0.5 - p.H * 0.55, h=p.H * 1.1)
    g.sb = (0.0, 0.0)


@glyph('underscore', 0x5F)
def _underscore(g, p):
    g.hbar(0, 500, -120 - p.H, h=p.H)
    g.sb = (0, 0)


# Round 11, R11: Sans and Condensed only. Serif's and Mono's operators keep their weight (Serif thickens its own + and =).
# MATH_BLACK: Black's operators are this much heavier than its crossbars. At the crossbars' weight + read 0.68 of H's stem at 900 and
# 0.73 at 700 (Inter's 0.81 and 0.83), pale beside the figures.
R11 = family.NAME in ('sans', 'condensed')
MATH_BLACK = 0.34 if R11 else 0.0


def _mathy(p):
    """Shared geometry for + − × ÷ = ± so operators align: centred on the figure middle."""
    w = p.fig_adv - 2 * p.Sfig * 0.7
    return w, p.cap * 0.42, max(p.H * 0.95, 20) * (1 + MATH_BLACK * p.heavy)


@glyph('plus', 0x2B)
def _plus(g, p):
    w, cy, t = _mathy(p)
    g.hbar(0, w, cy - t / 2, h=t)
    g.line((w / 2, cy - w / 2), (w / 2, cy + w / 2), w=t)
    g.tab = True


@glyph('minus', 0x2212)
def _minus(g, p):
    w, cy, t = _mathy(p)
    # Same advance as the plus (it stands in the same column). Up to Bold its ink is 8.8% shorter than the en dash's 500: at the plus's
    # full width (0.479 em at Regular) it read as the en dash. Inter's is 0.458 against 0.500. Above Bold (user decision) it is the
    # plus's full bar, as Inter's is at its heavy weights: a 0.456 em minus beside a 0.567 em plus at Black read as a hyphen in
    # "2-1+3". The Bold master keeps 0.456 (build.mid_master draws it itself), so 800 is the straight line between the two.
    g.hbar(0, w if p.wght > MID_WGHT else min(w, ENDASH_W * MINUS_OF_ENDASH), cy - t / 2, h=t)
    g.tab = True


@glyph('equal', 0x3D)
def _equal(g, p):
    w, cy, t = _mathy(p)
    gap = w * 0.17 + t / 2
    g.hbar(0, w, cy - gap - t / 2, h=t).hbar(0, w, cy + gap - t / 2, h=t)
    g.tab = True


@glyph('multiply', 0xD7)
def _multiply(g, p):
    w, cy, t = _mathy(p)
    r = w * 0.41  # round 10: 0.36 set a cross 0.89x Inter's at Regular, small beside the + in "1.9x"
    c = w / 2
    g.line((c - r, cy - r), (c + r, cy + r), w=t, caps=('b', 'b'))
    g.line((c - r, cy + r), (c + r, cy - r), w=t, caps=('b', 'b'))
    g.tab = True


DIV_DOT = 1.15  # round 12: the division sign's dots are never thinner than this share of its bar: Black's were 0.99 of it, and read as specks


@glyph('divide', 0xF7)
def _divide(g, p):
    w, cy, t = _mathy(p)
    d = max(p.dot * 0.95, t * DIV_DOT)
    gap = w * (0.12 - 0.02 * p.heavy)
    g.hbar(0, w, cy - t / 2, h=t)
    g.dot(w / 2, cy + t / 2 + gap, d)
    g.dot(w / 2, cy - t / 2 - gap - d, d)
    g.tab = True


PM_CLOSE = 0.4 if R11 else 0.0  # Black's lower bar comes closer by this much of its (heavier) thickness: the sign keeps its foot


@glyph('plusminus', 0xB1)
def _plusminus(g, p):
    w, cy, t = _mathy(p)
    cy += w * 0.12
    g.hbar(0, w, cy - t / 2, h=t)
    g.line((w / 2, cy - w * 0.4), (w / 2, cy + w * 0.4), w=t)
    g.hbar(0, w, cy - w * 0.4 - t * (1.9 - PM_CLOSE * p.heavy), h=t)
    g.tab = True


def black_share(p):
    """0 up to Regular, 1 at Black in every family: p.heavy follows the stem, which Condensed's Black only takes to 0.75."""
    return max(0.0, (p.wght - 400) / 500)


# Two square-ended arms meet in a notch at the tip of < > and the arrows, deeper with the operators' weight. A wedge between them
# (_tip) carries their outer edges on to a flat face. The face stands exactly at the arms' own outer corners, in every master of every
# family: it fills the notch and adds no width, and as corners and face interpolate alike, the weights in between close too.
def _tip(g, p, tip, ends, out, t):
    """The wedge at `tip` between two arms of width t from `ends`, its face square to `out` (a unit vector along an axis)."""
    s, yc = p.slant, p.xh / 2
    lean = lambda q: (q[0] + (q[1] - yc) * s, q[1])  # noqa: E731  (the arms are slanted before the pen, so their edges are not a slant of the upright's)
    x, y = lean(tip)
    arms = [norm((x - q[0], y - q[1])) for q in map(lean, ends)]
    run, back = t / 2 * max(abs(a[0] * out[1] - a[1] * out[0]) for a in arms), -t * 0.3
    edges = []  # each arm's outer edge as distances across `out`: (at the wedge's back, at its face)
    for a in arms:
        along = a[0] * out[0] + a[1] * out[1]
        across = a[1] * out[0] - a[0] * out[1]  # the arm comes in from the side it moves away from
        half = t / 2 - 1.5  # a hair inside the arm's edge, so that rounding never puts the wedge outside it
        edges.append([(k * across - math.copysign(half, across)) / along for k in (back, run)])
    at = lambda k, v: (x + out[0] * k - out[1] * v, y + out[1] * k + out[0] * v)  # noqa: E731
    if not s:
        pts = [at(back, edges[0][0]), at(run, edges[0][1]), at(run, edges[1][1]), at(back, edges[1][0])]
        g.raw.append(orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True))
        return
    # The italic is spaced on its upright drawing. There this wedge, stood back up, would lean out past the arms and move the glyph in its
    # advance: a stroke, with nothing drawn upright (`post` stays off the slanted copy).
    mid = (edges[0][1] + edges[1][1]) / 2
    back_w, face_w = 2 * min(abs(e[0] - mid) for e in edges), abs(edges[0][1] - edges[1][1])
    ax = [(q[0] - (q[1] - yc) * s, q[1]) for q in (at(back, mid), at(run, mid))]
    g.line(*ax, w=face_w, taper=(back_w / face_w, 1.0))
    g.strokes[-1].post = lambda _: []


# Round 12: slanted, an open side reaches past the advance (Black Italic's < inked 679 units on 635). The italic's < > (and symbols' ≤ ≥)
# are this much narrower at Black, and centred on the ink they have once slanted, not on the upright drawing's: ANGLE_DX, units for < and >
# (half for ≤ and ≥, whose bar leans the other way). One step for every master, so it costs no deltas.
ANGLE_IT, ANGLE_DX = 58, (-24, 12)


def angle_width(p, w):
    return w - ANGLE_IT * black_share(p) if p.italic else w


def angle_inset(p, t):
    """Round 16: Black's > < met as an X. Its < > come in as far as ≤ ≥ do (symbols._relation). Mono's cell already keeps them apart."""
    return t * 0.3 * p.heavy if R16 and family.NAME != 'mono' else 0.0


@glyph('less', 0x3C)
def _less(g, p):
    w, cy, t = _mathy(p)
    h = w * 0.42
    w = angle_width(p, w)
    g.tab_dx = ANGLE_DX[0] if p.italic else 0.0
    i = angle_inset(p, t)
    g.line((w - i, cy + h), (i, cy), w=t, caps=('b', 'b'))
    g.line((i, cy), (w - i, cy - h), w=t, caps=('b', 'b'))
    _tip(g, p, (i, cy), ((w - i, cy + h), (w - i, cy - h)), (-1, 0), t)
    g.tab = True


@glyph('greater', 0x3E)
def _greater(g, p):
    w, cy, t = _mathy(p)
    h = w * 0.42
    w = angle_width(p, w)
    g.tab_dx = ANGLE_DX[1] if p.italic else 0.0
    i = angle_inset(p, t)
    g.line((i, cy + h), (w - i, cy), w=t, caps=('b', 'b'))
    g.line((w - i, cy), (i, cy - h), w=t, caps=('b', 'b'))
    _tip(g, p, (w - i, cy), ((i, cy + h), (i, cy - h)), (1, 0), t)
    g.tab = True


@glyph('logicalnot', 0xAC)
def _not(g, p):
    w, cy, t = _mathy(p)
    g.hbar(0, w, cy, h=t)
    g.line((w - t / 2, cy + t), (w - t / 2, cy - w * 0.28), w=t)
    g.tab = True


# Round 26: ~ was one pen stroke along one curve: 0.8 of the references' weight up to Regular (a crest is thinner than its pen), and at Black
# the curve was tighter than the pen, so its inner side folded to a notch. Its two edges are drawn now: a crest, a trough, and ends cut flat.
TILDE_PEN, TILDE_WAVE, TILDE_IN = (1.08, 0.78), (0.095, 0.09), 0.0  # the pen over the signs' and the wave (of the width) at Regular and Black; the ink's inset


def tilde(g, w, cy, t, wave, m):
    """~ on the width w: `t` its weight, `wave` from the middle to a crest's centre line, `m` the inset. A half turn maps it on itself."""
    hi, lo, end = wave + t / 2, wave - t / 2, t * (1.02 - 0.12 * g.p.heavy)
    x0, x3 = m, w - m - end
    x1 = m + (w - 2 * m) * 0.3
    x2 = min(w - x1 + t * 0.06, x3 - t * 0.28)
    top = [('C', (x0, cy - hi * 0.9), (x0, cy + hi * 0.25), (x1 - (x1 - x0) * 0.55, cy + hi), (x1, cy + hi)),
           ('C', (x1, cy + hi), (x1 + (x2 - x1) * 0.42, cy + hi), (x2 - (x2 - x1) * 0.36, cy - lo), (x2, cy - lo)),
           ('C', (x2, cy - lo), (x2 + (x3 - x2) * 0.62, cy - lo), (x3, cy + hi * 0.3), (x3, cy + hi * 0.9))]
    turn = [(c[0],) + tuple((w - x, 2 * cy - y) for x, y in c[1:]) for c in top]
    side = [L(top[-1][-1], turn[0][1]), L(turn[-1][-1], top[0][1])]
    g.raw.append(orient(top + side[:1] + turn + side[1:], outer=True))


@glyph('asciitilde', 0x7E)
def _tilde_ascii(g, p):
    w, cy, t = _mathy(p)
    tilde(g, w, cy, t * (TILDE_PEN[0] + (TILDE_PEN[1] - TILDE_PEN[0]) * p.heavy), w * (TILDE_WAVE[0] + (TILDE_WAVE[1] - TILDE_WAVE[0]) * p.heavy), w * TILDE_IN * p.heavy)
    g.tab = True


@glyph('asciicircum', 0x5E)
def _asciicircum(g, p):
    w, cy, t = _mathy(p)
    t /= 1 + MATH_BLACK * p.heavy  # small and closed at the top: any heavier it fills in
    # a raised caret, not a full-height chevron: it was 1.5x Geist's and Inter's size
    x0, x1 = w * (0.17 + 0.08 * p.heavy), w * (0.83 - 0.08 * p.heavy)
    g.line((x0, p.cap * 0.55), (w / 2, p.cap * 0.93), w=t, caps=('h', 'b'))
    g.line((x1, p.cap * 0.55), (w / 2, p.cap * 0.93), w=t, caps=('h', 'b'))
    g.ht = 'c'
    g.tab = True


SLASH_PEN = {'serif': (0.8, 0.74), 'condensed': (0.84, 0.76)}.get(family.NAME, (0.9, 0.86))  # at Regular and Black, by each family's references
SIGN_OPEN = family.NAME not in ('mono', 'condensed')  # whose ° (and Condensed's @) weighed enough from Regular up


def slash_pen(p):
    """Round 26: / and \\ were a fifth lighter than the letters at every weight; a hairline can give up nothing, a Black stroke a little."""
    a, b = SLASH_PEN
    return lerp(1.0, a, thin_blend(p)) + (b - a) * black_share(p)


@glyph('slash', 0x2F)
def _slash(g, p):
    w = p.cap * 0.42
    g.diag(0, p.desc * 0.6, w, p.cap, 'l', 'r', ws=slash_pen(p))
    g.sb = (0.15, 0.15)


BACKSLASH_IT = 96  # 80 until round 26's heavier pen, whose cut ends took 6 units of the lean back


@glyph('backslash', 0x5C)
def _backslash(g, p):
    w = p.cap * 0.42
    if R16 and p.italic:  # the slant undid its lean: Black Italic's stood upright, a second |
        w += BACKSLASH_IT * p.heavy
    g.diag(0, p.cap, w, p.desc * 0.6, 'l', 'r', ws=slash_pen(p))
    g.sb = (0.15, 0.15)


BAR_OPEN = 0.6
# BAR_SB: the bar's base sidebearing, in sidebearing units a side. At 1.1 it kept 80 units a side at Regular where Inter keeps 128
# (advance 239 against 333) and 78 at Black upright (Inter 107): `1|` and `l|` read as one mark at 12-16 px Bold and Black (round 10).
BAR_SB = 1.5 if R10 else 1.1


@glyph('bar', 0x7C)
def _bar(g, p):
    g.line((p.V * 0.45, p.desc), (p.V * 0.45, p.asc + 30), w=p.V * 0.9)
    # Round 5 (2): heavier, the bar takes BAR_OPEN more of a sidebearing a side: at 700 `1|` stood closer than `I l` (Inter's 1| is 1.4x
    # its Il), and the heavy rule read as part of the 1
    g.sb = (BAR_SB + (0 if p.italic else BAR_OPEN) * p.heavy,) * 2


@glyph('brokenbar', 0xA6)
def _brokenbar(g, p):
    x = p.V * 0.45
    g.line((x, p.desc), (x, p.xh * 0.3), w=p.V * 0.9)
    g.line((x, p.xh * 0.62), (x, p.asc + 30), w=p.V * 0.9)
    g.sb = (BAR_SB, BAR_SB)


# Parentheses, brackets and braces share one height, Inter's 908, centred on 295 (between the x-height's middle and the cap height's,
# which `case` lifts to the caps): the parentheses stood 884 beside brackets of 974.
BRACKET_Y = (295 - 454, 295 + 454)
# Black's stand BRACKET_SHORT shorter: 912 of a 700 cap height is 1.04x Inter's 908 of 728, and beside Black capitals the light, tall
# parentheses read as rules
BRACKET_SHORT = 0.03


def _bracket_y(p):
    h = (BRACKET_Y[1] - BRACKET_Y[0]) / 2 * (1 - BRACKET_SHORT * p.heavy)
    c = sum(BRACKET_Y) / 2
    return c - h, c + h


def _bracket_sb(p, outer, inner, flip):
    """Sidebearings of a bracket, in stem sidebearings. Black's are wider by 0.6 (outer) and 1.2 (inner) of themselves: the letters'
    sidebearing halves by Black, and at that the parentheses touched the letter they enclose and `!(` and `)[` ran together."""
    sb = (outer * (1 + 0.6 * p.heavy), inner * (1 + 1.2 * p.heavy))
    return sb[::-1] if flip else sb


PAREN_BLACK = 1.0


def _paren(g, p, flip):
    # The arc spans 2 sin 58 = 1.7 of its vertical radius and 0.47 of its horizontal one. That one is 262 at every weight, a bow
    # 123 deep: at 150 + 0.2 V the parenthesis was 159 wide at Regular against Inter's 211 and Geist's 214, an almost straight
    # stroke that read as a bracket, and with sidebearings of 53 and 21 (Inter 106 and 47) it clustered in `!(`, `)[`, `f)`.
    y0, y1 = _bracket_y(p)
    cy = (y0 + y1) / 2
    ry = (y1 - y0) / (2 * math.sin(math.radians(58)))
    rx = 262
    cx = rx + p.V / 2
    segs = g.arc(cx, cy, rx, ry, 122, 238, k=0.56)
    # Black's belly is a full stem (PAREN_BLACK), as Inter's: at 0.86 of one the parentheses read light beside Black letters
    s = Stroke(segs, caps=('h', 'h'), ws=0.92 + (PAREN_BLACK - 0.92) * p.heavy)
    if flip:
        s = s.transformed(lambda q: (-q[0], q[1]))
    g.strokes.append(s)
    g.sb = _bracket_sb(p, 1.0, 0.45, flip)


@glyph('parenleft', 0x28)
def _parenleft(g, p):
    _paren(g, p, False)


@glyph('parenright', 0x29)
def _parenright(g, p):
    _paren(g, p, True)


def _bracket(g, p, flip):
    h0, h1 = _bracket_y(p)
    w = 120 + p.V * 0.8
    pts = [(0, h0), (0, h1)]
    s1 = Stroke([L((p.V / 2, h0), (p.V / 2, h1))])
    s2 = Stroke([L((p.V / 2, h1 - p.H / 2), (w, h1 - p.H / 2))])
    s3 = Stroke([L((p.V / 2, h0 + p.H / 2), (w, h0 + p.H / 2))])
    del pts
    for s in (s1, s2, s3):
        g.strokes.append(s.transformed(lambda q: (-q[0], q[1])) if flip else s)
    g.sb = _bracket_sb(p, 1.0, 0.55, flip)  # 0.8 / 0.3 until round 4: 56 / 21 at Regular beside the parentheses' 70 / 31, and `[]` 39 apart (Inter's 77)


@glyph('bracketleft', 0x5B)
def _bracketleft(g, p):
    _bracket(g, p, False)


@glyph('bracketright', 0x5D)
def _bracketright(g, p):
    _bracket(g, p, True)


BRACE_BLACK = 0.08


def _brace(g, p, flip):
    # Black's brace is heavier (BRACE_BLACK on the pen's width, twice that on its height, which the curled ends show): at 0.9 of a
    # stem and the bar's contrast it read light beside Black letters, Inter's runs 0.93 of its stem and its ends a full one
    V, H = p.V, p.H * (1 + 2 * BRACE_BLACK * p.heavy)
    h0, h1 = _bracket_y(p)
    cy = (h0 + h1) / 2
    x = 70 + p.V * 0.5
    r = 110 + V * 0.3  # at 60 + 0.2 V the braces were half as wide as Geist's and Inter's
    xs = x + V / 2 * 0.0
    up = [L((xs + r, h1 - H / 2), (xs + r * 0.98, h1 - H / 2))]
    del up
    s_top = Stroke(g.arc(xs + r, h1 - H / 2 - r, r, r, 90, 180) + [L((xs, h1 - H / 2 - r), (xs, cy + r))] + g.arc(xs - r, cy + r, r, r, 0, -90), ws=0.9 + BRACE_BLACK * p.heavy, pen=(V, H))
    s_bot = Stroke(g.arc(xs - r, cy - r, r, r, 90, 0) + [L((xs, cy - r), (xs, h0 + H / 2 + r))] + g.arc(xs + r, h0 + H / 2 + r, r, r, 180, 270), ws=0.9 + BRACE_BLACK * p.heavy, pen=(V, H))
    for s in (s_top, s_bot):
        g.strokes.append(s.transformed(lambda q: (-q[0], q[1])) if flip else s)
    g.sb = _bracket_sb(p, 0.8, 0.6, flip)  # 0.5 / 0.4 until round 4: 35 / 28 at Regular (Inter's 70 / 60), `]{` 84 apart (Inter's 132)


@glyph('braceleft', 0x7B)
def _braceleft(g, p):
    _brace(g, p, False)


@glyph('braceright', 0x7D)
def _braceright(g, p):
    _brace(g, p, True)


@glyph('numbersign', 0x23)
def _numbersign(g, p):
    w = p.fig_adv - 2 * p.Sfig * 0.6
    k = 1 - 0.13 * p.heavy  # round 27: Black's four whites were slits
    t = p.H * 0.95 * k
    top = p.cap * 0.95
    for x in (w * 0.3, w * 0.68):
        g.line((x + 30, top), (x - 30, 0), w=p.V * 0.85 * k, caps=('h', 'h'))
    g.hbar(0, w, p.cap * 0.62 - t / 2, h=t).hbar(0, w, p.cap * 0.3 - t / 2, h=t)
    g.tab = True
    g.ht = 'c'


# Round 11: the bar takes the thinning, not the S. With both 0.2 lighter the S read 0.80 of H's stem at Black (Inter's 1.0) and prices went
# pale beside their figures; Inter keeps the S and thins the bar to 0.30 of a stem.
# Round 20: Sans's S takes nearly the stems' pen, and is DOLLAR_WIDE wider at Black to keep its two counters at 5,000 units (Inter's).
# Condensed's have 2,400 as it is and no room.
R20_SANS = R20 and family.NAME == 'sans'
# Round 30: 0.88 of the 5's stroke at Black (Inter's 1.05): now the full pen and a bar of 0.38 of a stem, 0.95. A wider S whose upper bowl is
# taller (DOLLAR_BOWL) keeps both counters over 5,000 units down to Caption; heavier, the upper one closes.
DOLLAR_WIDE, DOLLAR_BOWL = (0.13, 0.08) if R20_SANS else (0.0, 0.03)
DOLLAR_LIGHT, DOLLAR_BAR = (0.0 if R20_SANS else 0.1, 0.34 if R20_SANS else 0.42) if R11 else (0.2, 0.144)


@glyph('dollar', 0x24)
def _dollar(g, p):
    w = fw(p) * (0.98 + DOLLAR_WIDE * p.heavy)
    # a bar through an S on a tabular width: both thin with weight, or the Black $ fills in
    k = 1 - DOLLAR_LIGHT * p.heavy
    _S(g, p, w, p.cap, p.ov, pen=(p.V * k, p.H * k), bowl=DOLLAR_BOWL)
    g.line((w * 0.52, -p.ov - 90), (w * 0.52, p.cap + p.ov + 90), w=p.V * (0.72 - DOLLAR_BAR * p.heavy))
    g.tab = True
    g.ht = 'c'


PCT_RING, PCT_SLASH = 0.05, 0.22
PCT_THIN = (0.02, 0.085)  # ring width share and the gap's half height (share of the cap) Thin adds


@glyph('percent', 0x25)
def _percent(g, p):
    # Black's rings are wider (PCT_RING) and its slash lighter (PCT_SLASH): its rings, capped at a third of their size, read 0.51 of
    # a stem beside a slash of 0.93 (Inter's 0.63 and 0.59), light circles under a heavy bar
    w = p.Hw * (1.2 + PCT_RING * p.heavy)
    # Thin's rings (PCT_THIN) stood 0.51 of the cap tall and 0.32 wide, tall narrow ovals that read as a small lower zero beside the
    # slash: Inter's are 0.42 tall (0.43 at 200) and 0.33 wide, a white gap between them. They fade back to Regular's over 100-400.
    thin = 1 - thin_blend(p)
    r = 0.36 + PCT_RING * p.heavy + PCT_THIN[0] * thin
    gap = p.cap * PCT_THIN[1] * thin
    pen = (p.V * 0.82, p.H * 0.82)
    g.oval(0, p.cap * 0.5 + gap, w * r, p.cap + p.ov * 0.6, V=pen[0], H=pen[1])
    g.oval(w * (1 - r), -p.ov * 0.6, w, p.cap * 0.5 - gap, V=pen[0], H=pen[1])
    g.diag(w * 0.82, p.cap, w * 0.18, 0, 'c', 'c', ws=0.8 - PCT_SLASH * p.heavy)
    g.sb = (0.5, 0.5)
    g.ht = 'c'


AMP_START = 22
# Round 11: Black's & is AMP_WIDE wider and its loop larger again, its bowl AMP_LOW of the cap lower at the top: the room its strokes need.
# The loop's sides read 0.60 of H's stem at 900 and 0.69 at 700, the leg 0.76 (now 0.86 and 0.9); both counters stay over 20,000 units.
AMP_LOOP, AMP_LOOP_PEN, AMP_LEG, AMP_BOWL, AMP_WIDE, AMP_LOW = (0.13, 0.03, 0.1, 0.05, 0.05, 0.03) if R11 else (0.05, 0.06, 0.2, 0.14, 0.0, 0.0)


@glyph('ampersand', 0x26)
def _ampersand(g, p):
    hv = p.heavy
    w = p.Hw * (1.1 + AMP_WIDE * hv)
    V = p.V
    top = p.cap + p.ov
    # upper loop: a closed oval sitting left of centre. Black's is larger and lighter (AMP_LOOP, AMP_LOOP_PEN): its counter was a dot
    # (Inter's an open eye) under a pen of a third of the loop's size
    lx0, lx1, ly0 = w * 0.1, w * (0.6 + AMP_LOOP * hv), p.cap * (0.58 - AMP_LOOP * hv)
    # the loop's own centreline: oval() caps its pen for small rings, so a box with the full pen
    # put the leg's start inside the counter
    Vo, Ho = min(V, (lx1 - lx0) * (0.33 - AMP_LOOP_PEN * hv)), min(p.H, (top - ly0) * (0.33 - AMP_LOOP_PEN * hv))
    g.oval(lx0, ly0, lx1, top, V=Vo, H=Ho)
    cx, cy, rx, ry = g.box(lx0, ly0, lx1, top, Vo, Ho)
    # leg: leaves the loop's lower left where it runs tangent to the loop, so its square start
    # lies buried in the loop's own stroke. Started inside the loop, it poked into the small
    # counter of heavy weights.
    foot = (w - V * 0.55, 0)

    def off_tangent(a):
        t = math.radians(a)
        px, py = cx + rx * math.cos(t), cy + ry * math.sin(t)
        tx, ty = -rx * math.sin(t), ry * math.cos(t)
        return tx * (foot[1] - py) - ty * (foot[0] - px)

    lo, hi = 185.0, 265.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if (off_tangent(mid) > 0) == (off_tangent(lo) > 0):
            lo = mid
        else:
            hi = mid
    t = math.radians(lo)
    start = (cx + rx * math.cos(t), cy + ry * math.sin(t))
    # the leg is wider than the capped loop, so it starts at the loop's width and widens toward
    # the foot: started at full width, one corner of its square end poked into the counter
    d = norm((foot[0] - start[0], foot[1] - start[1]))
    # Black's leg and bowl are lighter than its stem (AMP_LEG, AMP_BOWL), as Inter's: at the full pen the lower counter was 0.54x Inter's
    ws = 0.96 - AMP_LEG * hv
    k0 = min(1.0, pen_thickness(d, Vo, Ho) / (pen_thickness(d, V, p.H) * ws))
    g.line(start, foot, ws=ws, caps=('b', 'h'), taper=(k0, 1))
    # lower bowl: from under the loop, round the bottom, and on into the arm in one stroke. A
    # separate arm met the bowl end to end at an angle and showed as a broken wedge at Black.
    bx0, bx1 = 0, w * 0.86
    Vb, Hb = V * (1 - AMP_BOWL * hv), p.H * (1 - AMP_BOWL * hv)
    bcx, bcy, brx, bry = g.box(bx0, -p.ov, bx1, p.cap * (0.64 - AMP_LOW * hv), V=Vb, H=Hb)
    bowl = g.arc(bcx, bcy, brx, bry, 62 + AMP_START * hv, 340)  # Black's starts further round, under the loop: at 62 its square end stood out past the loop
    if R16 and family.NAME != 'serif' and p.wght <= 400:
        # 100-400's end stood out too (Serif tucks its own): it now starts where it crosses the leg, which buries it. What is left of the
        # second quarter is cut in two as Black's start is, a short piece and a long one, so that the weights between stay smooth.
        in_leg = lambda q: q[0] <= start[0] + (foot[0] - start[0]) * (q[1] - start[1]) / (foot[1] - start[1])
        k = next(n / 100 for n in range(100) if in_leg(seg_point(bowl[1], n / 100)))
        bowl[:2] = split_cubic(split_cubic(bowl[1], k)[1], 0.1)
    e = bowl[-1][-1]
    # the arm rises steeply and ends on a flat cut, as in Geist and Inter: run out at a shallow
    # angle, it ended in a long flag at heavy weights
    arm = (w - V * 0.4, p.cap * 0.5)
    d = math.hypot(arm[0] - e[0], arm[1] - e[1])
    t = math.radians(340)
    tx, ty = -brx * math.sin(t), bry * math.cos(t)
    tl = math.hypot(tx, ty)
    swing = ('C', e, (e[0] + tx / tl * d * 0.4, e[1] + ty / tl * d * 0.4), (arm[0] - V * 0.1, arm[1] - d * 0.35), arm)
    g.stroke(bowl + [swing], caps=('b', 'h'), taper=(0.7, 1), pen=(Vb, Hb))
    g.sb = (0.55, 0.12)
    g.ht = 'c'


ASTERISK_BLACK = 26


@glyph('asterisk', 0x2A)
def _asterisk(g, p):
    # Regular's was 0.78x the references' size, and sat high; Black's 0.94x. Black's arms are ASTERISK_BLACK longer and a little
    # heavier (0.60 -> 0.64 of a stem): at 176 its ink box was 0.90x Inter's width and 0.86x its height, a small star beside Black letters
    r = 176 + ASTERISK_BLACK * p.heavy
    cy = p.cap - r
    c = r
    for ang in (90, 18, -54, -126, 162):
        a = math.radians(ang)
        g.line((c, cy), (c + r * math.cos(a), cy + r * math.sin(a)), w=p.V * (0.82 - 0.18 * p.heavy), caps=('b', 'b'))  # Black's filled in at 0.82
    g.sb = (0.45, 0.45)
    g.ht = 'c'


AT_PEN, AT_PEN_H, AT_DEEP, AT_BOWL, AT_END, AT_LEFT = 0.03, 0.1, 0.27, 0.1, 14, 0.05


@glyph('at', 0x40)
def _at(g, p):
    w = p.Hw * 1.45
    # @ is mostly counter: cap the pen at heavy weights. Black's cap rises (w 0.13 -> AT_PEN, H 0.8 -> 0.8 + AT_PEN_H of itself) and
    # its ring reaches AT_DEEP further down: at 128 x 108 under a 190 stem its ring was a hairline beside the letters (Inter's Black @
    # carries 1.68x its H's ink, ours 1.44x) and it stood 0.93x Inter's height, its foot high.
    light = lerp(1.0, 0.8 if family.NAME == 'condensed' else 0.9, thin_blend(p))  # round 26: 0.8 of a stem, a pale sign at Thin and Regular; Black's cap is its own
    pen = (min(p.V * light, w * (0.13 + AT_PEN * p.heavy)), min(p.H * light, w * (0.11 + AT_PEN * p.heavy)))
    cx, cy, rx, ry = g.box(0, p.desc * (0.7 + AT_DEEP * p.heavy), w, p.cap + p.ov, V=pen[0], H=pen[1])
    # inner bowl. Black's reaches AT_BOWL of the cap height lower (Inter's runs 0.08 to 0.78), so its counter holds under the heavier
    # pen, and it sits AT_LEFT of the width further left and a little lower: where it was, the stem's top met the deeper ring
    xs = w * (0.7 - AT_LEFT * p.heavy)
    y0, y1 = p.cap * (0.12 - AT_BOWL * p.heavy), p.cap * (0.72 - 0.02 * p.heavy)
    g.oval(w * (0.3 - 0.6 * AT_LEFT * p.heavy), y0, xs + pen[0] / 2, y1, V=pen[0], H=pen[1])
    # stem continuing into the outer ring
    r = (cx + rx - xs) / 2
    yb = y0 + r + 6
    tail = [L((xs, y1), (xs, yb))] + g.arc(xs + r, yb, r, r, 180, 360) + [L((cx + rx, yb), (cx + rx, cy))]
    # Black's ring stops AT_END degrees short, or its end met the stem's curl and closed the white inside the ring
    outer = g.arc(cx, cy, rx, ry, 0, 300 - AT_END * p.heavy)
    g.stroke(tail + outer, pen=pen, caps=('b', 'b'))
    g.sb = (0.55, 0.55)
    g.ht = 'c'


@glyph('bullet', 0x2022)
def _bullet(g, p):
    # Regular's was 0.64x Geist's and Inter's size; Black's 0.86x
    d = p.dot * 1.5 * (1.5 - 0.3 * p.heavy)
    # a solid disc, drawn directly: as an oval stroke, the pen cap that keeps small rings open
    # left it a ring
    g.raw.append(orient(g.arc(d / 2, p.xh * 0.5, d / 2, d / 2, 90, 450), outer=True))
    g.sb = (0.8, 0.8)


@glyph('periodcentered', 0xB7)
def _periodcentered(g, p):
    g.dot(p.dot / 2, p.xh * 0.5 - p.dot / 2)
    g.sb = (0.9, 0.9)


@glyph('degree', 0xB0)
def _degree(g, p):
    d = 225 + p.V * 0.75  # 0.61-0.68x the references' size, at every weight
    t = min(p.V * lerp(1.0, 0.85 if SIGN_OPEN else 0.72, thin_blend(p)), d * (0.24 + (0.05 if SIGN_OPEN else 0) * p.heavy))  # round 26: 0.72 of a stem, 0.7-0.8 of Inter's
    g.oval(0, p.cap - d, d, p.cap, V=t, H=t)
    g.sb = (0.6, 0.6)
    g.ht = 'c'


@glyph('ring.circle')
def _circle(g, p):
    _ring_circle(g, p, 1.0)


@glyph('ring.circle.small')
def _circle_small(g, p):
    _ring_circle(g, p, 0.68)  # (R)'s: a raised mark, drawn small at the full stroke rather than scaled down


def _ring_circle(g, p, k):
    d = (p.cap + 90) * k
    t = p.V * (0.62 + 0.25 * (1 - p.heavy)) + 6  # (C) and (R) carried 0.6x Inter's and Geist's ink at Regular
    if k < 1:
        # small, a Black ring fills in, and Regular's stood bold beside its text (round 22: 79 units, Inter's 69 on a larger ring)
        t *= 1 - 0.25 * thin_blend(p)
    y0 = (p.cap + 41 if k == 1 else p.cap + 8) - d
    g.oval(0, y0, d, y0 + d, V=t, H=t)
    g.sb = (0.6, 0.6)
    g.ht = 'c'


# (C)'s and (R)'s letters. Set as the capitals scaled to 0.5 and 0.34, their strokes scaled too: 0.5 and 0.34 of a stem, hairlines inside a
# full ring, and the C 0.52 of the cap tall (Inter's 0.58 at Regular, 0.53 at Black). Drawn, the pen is chosen for the size.
# Both are placed on the ring's 'top' anchor (build.add_composites), so they are drawn about it: RING_TOP is how far over the cap it sits.
RING_TOP = 70
RING_C = (0.57, -0.035)  # the C's height (share of the cap), and what Black adds
RING_C_ASPECT = {'mono': 0.66, 'condensed': 0.8}.get(family.NAME, 0.99)
RING_PEN_C, RING_PEN_R = (0.86, 0.14, -0.28), (0.55, 0.35, -0.22)  # share of the stem at Regular, what Thin adds, what Black adds


def ring_letter(name):
    return glyph(name) if family.NAME != 'serif' else lambda fn: fn  # Serif sets its own capitals in the ring


def _ring_pen(p, pen):
    k = pen[0] + pen[1] * (1 - thin_blend(p)) + pen[2] * p.heavy
    return p.V * k, p.H * k


@ring_letter('copyright.c')
def _copyright_c(g, p):
    V, H = _ring_pen(p, RING_PEN_C)
    h = p.cap * (RING_C[0] + RING_C[1] * p.heavy)
    cy = 41 - RING_TOP - (p.cap + 90) / 2  # the ring's centre, from the anchor
    # the arc's right extreme stands past its terminals, so its box runs a little wider than the C and sits right of the centre
    w = h * RING_C_ASPECT
    cx, cy, rx, ry = g.box(-w * 0.49, cy - h / 2, w * 0.55, cy + h / 2, V, H)
    g.stroke(g.arc(cx, cy, rx, ry, 38 - 8 * p.heavy, 322 + 8 * p.heavy), pen=(V, H), cut='h')
    g.mark = True


@ring_letter('registered.r')
def _registered_r(g, p):
    V, H = _ring_pen(p, RING_PEN_R)
    h = p.cap * 0.36
    w = h * 0.8 * (0.8 if family.NAME == 'mono' else 1)
    y0 = 8 - RING_TOP - (p.cap + 90) * 0.68 / 2 - h / 2
    x0, top, mid = -w * 0.46, y0 + h, y0 + h * 0.42
    r = (top - mid) / 2
    x1 = x0 + w * 0.92 - r  # where the bowl turns
    g.line((x0 + V / 2, y0), (x0 + V / 2, top), w=V)
    ry = r - H / 2
    g.stroke([L((x0 + V / 2, top - H / 2), (x1, top - H / 2))] + g.arc(x1, mid + r, r - V / 2, ry, 90, -90) + [L((x1, mid + H / 2), (x0 + V / 2, mid + H / 2))], pen=(V, H))
    g.line((x1 - r * 0.1, mid + H / 2), (x0 + w - V * 0.55, y0), w=V, caps=('b', 'h'))
    g.mark = True


@glyph('currency', 0xA4)
def _currency(g, p):
    w, cy, t = _mathy(p)
    t /= 1 + MATH_BLACK * p.heavy  # its ring's pen is capped already, and heavier rays would leave the figure's advance
    r = w * 0.32
    c = w / 2
    g.oval(c - r, cy - r, c + r, cy + r, V=t, H=t)
    # Round 21: the arms start on the ring's line. Square ends set against its round outside left slivers of white between them
    a = (r - min(t, r * 0.66) / 2) * math.sqrt(0.5) if R21 else r * 0.7
    for dx, dy in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        g.line((c + dx * a, cy + dy * a), (c + dx * r * 1.45, cy + dy * r * 1.45), w=t, caps=('b', 'b'))
    g.tab = True


@glyph('cent', 0xA2)
def _cent(g, p):
    w = fw(p) * 0.92
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.xh + p.ov + 40)
    _c_stroke(g, p, cx, cy, rx, ry)  # as c
    # Round 12: the bar stops inside the c's stroke, above and below. Drawn through, it left slivers of the counter at Bold and none at Black
    # (a blob in Condensed and Serif). At every weight, so that no weight on the way has half a bar.
    lap = 2 + 45 * p.heavy  # inside the c's stroke in every master, and no function of the optical size, so it costs no deltas there
    for y0, y1 in ((-110, lap), (p.xh + 40 - lap, p.xh + 150)):
        g.line((w * 0.53, y0), (w * 0.53, y1), w=p.V * 0.72)
    g.tab = True


@glyph('sterling', 0xA3)
def _sterling(g, p):
    w = fw(p)
    V, H = p.V, p.H
    xs = w * 0.24
    rx = (w * 0.9 - xs - V / 2) / 2
    ry = rx * 1.05
    cy = p.cap + p.ov - H / 2 - ry
    g.stroke([L((xs + V / 2, H), (xs + V / 2, cy))] + g.arc(xs + V / 2 + rx, cy, rx, ry, 180, 18), caps=('b', 'b'))
    g.hbar(0, w, 0)
    g.hbar(0, w * 0.68, p.cap * 0.43 - H / 2)
    g.tab = True
    g.ht = 'c'


@glyph('yen', 0xA5)
def _yen(g, p):
    w = fw(p)
    c = w / 2
    yj = p.cap * 0.42
    g.diag(0, p.cap, c, yj, 'l', 'c', ws=0.9)
    g.diag(w, p.cap, c, yj, 'r', 'c', ws=0.9)
    g.vstem(c - p.V / 2, 0, yj + 2)
    # Round 27: Black's two bars left a hair of white between them (4 units in Condensed). They are thinner there and stand further apart.
    h, d = p.H * (0.9 - 0.2 * p.heavy), p.cap * 0.02 * p.heavy
    for y in (p.cap * 0.32 + d, p.cap * 0.14 - d):
        g.hbar(w * 0.12, w * 0.88, y - p.H / 2 + (0.9 * p.H - h) / 2, h=h)
    g.tab = True
    g.ht = 'c'


# Round 20: Sans's and Condensed's C takes the figures' pen, its bars less thinning. EURO_FOOT: Black's lower bar ends this share of the
# width sooner, clear of the italic's lower end. Any heavier, and ₴ ₹ look pale beside it (symbols.MONEY_DARK, test_r12_latin). Mono and
# Serif set their own.
EURO_BAR, EURO_SPREAD = 0.38 if R11 and R20 else 0.4, 0.04
EURO_FOOT = 0.03 if R11 and R20 else 0.0
EURO_RUN, EURO_CUT, EURO_LIGHT = 6, 'v', (0.0 if R20 else 0.08) if R11 else 0.2  # Black's C runs 6 degrees further round each end on a pen EURO_LIGHT lighter: at the stems' weight its counter was a slit (0.2 until round 11, which left it 0.80 of H's stem)


@glyph('Euro', 0x20AC)
def _euro(g, p):
    w = fw(p)
    # the full figure width, and bars at the full horizontal: it was 0.72x as wide as Geist's and
    # Inter's, and 0.8x their ink
    cx, cy, rx, ry = g.box(w * 0.04, -p.ov, w * 1.1, p.cap + p.ov)
    g.stroke(g.arc(cx, cy, rx, ry, 46 - EURO_RUN * p.heavy, 314 + EURO_RUN * p.heavy), caps=('b', 'b'), cut=EURO_CUT, tilt=C_TILT, pen=(p.V * (1 - EURO_LIGHT * p.heavy), p.H * (1 - EURO_LIGHT * p.heavy)))
    # Black's bars are EURO_BAR lighter and EURO_SPREAD of the cap further apart: at the full horizontal they overlapped into one
    # block across the C's counter (centres 126 apart, each 137 thick)
    hb = p.H * (1 - EURO_BAR * p.heavy)
    g.hbar(-w * 0.12, w * 0.72, p.cap * (0.56 + EURO_SPREAD * p.heavy) - hb / 2, h=hb)
    g.hbar(-w * 0.12, w * (0.66 - EURO_FOOT * p.heavy), p.cap * (0.38 - EURO_SPREAD * p.heavy) - hb / 2, h=hb)
    g.tab = True
    g.ht = 'c'


# § : SEC_DROP: how far it hangs under the baseline (share of the cap). SEC_PEN: its pen against the letters'. SEC_HOOK: a hook's height
# (share of the sign's), SEC_TILT: how far the middle bowl's sides sit off its centre, SEC_FLAT: the spines' handles (longer is flatter),
# SEC_TERM: the terminals' angle, SEC_TAIL: where the bowl's side runs into the other half, SEC_FACE: the terminals' tilt from flat,
# SEC_JOIN: how much the bowl's side thins at Black where it joins. In a pair, the second number is what Black adds.
SEC_DROP, SEC_PEN, SEC_INSET, SEC_HOOK = 0.16, 0.92 if R20 else 0.8, 0.05, 0.365  # round 20: 0.8 had 0.74 of Inter's ink at Regular
SEC_TILT, SEC_FLAT, SEC_TERM, SEC_TAIL, SEC_FACE, SEC_JOIN = 0.035, (0.62, 0.08), (32, -20), (-52, -10), 14, 0.35
SEC_BLACK = 0.07 if family.NAME == 'condensed' else 0.0  # what the narrow § gives back at Black, for its middle bowl


@glyph('section', 0xA7)
def _section(g, p):
    # Two hooks round one closed middle bowl: one half drawn, the other the same half turned round the middle, as Inter's and Helvetica's.
    # It was two S's laid over each other, whose bowls crossed: a sliver of white between them at Regular, none at Black.
    # A half is one stroke: terminal, over the top, down the left, along the spine to the far side of the middle bowl, and round into
    # the other half's spine, which covers its square end.
    hv = p.heavy
    w = p.nw * 0.9 - 11.5  # the ink the two S's had: Regular's advance is pinned
    pen = SEC_PEN - SEC_BLACK * hv
    V, H = p.V * pen, p.H * pen
    yt, yb = p.cap + p.ov, -p.cap * SEC_DROP - p.ov
    yc = (yt + yb) / 2
    cx, cy, rx, ry = g.box(w * SEC_INSET, yt - (yt - yb) * SEC_HOOK, w * (1 - SEC_INSET), yt, V, H)
    pa, pb = (cx - rx, cy), (w - V / 2, yc - p.cap * SEC_TILT)
    hd = (pa[1] - pb[1]) * (SEC_FLAT[0] + SEC_FLAT[1] * hv)
    spine = ('C', pa, (pa[0], pa[1] - hd), (pb[0], pb[1] + hd), pb)
    tail = _ell_seg(w / 2, pb[1], pb[0] - w / 2, (pb[1] + cy - 2 * yc) * 0.8, 0, SEC_TAIL[0] + SEC_TAIL[1] * hv, p.k)
    half = g.arc(cx, cy, rx, ry, SEC_TERM[0] + SEC_TERM[1] * hv * (0.5 if p.italic else 1), 180) + [spine, tail]
    taper = (1, 1 - SEC_JOIN * hv)
    g.stroke(half, pen=(V, H), cut='t', tilt=SEC_FACE, taper=taper)
    g.stroke([(s[0],) + tuple((w - x, 2 * yc - y) for x, y in s[1:]) for s in half], pen=(V, H), cut='t', tilt=SEC_FACE, taper=taper)
    g.sb = (0.6, 0.6)
    g.ht = 'c'


@glyph('paragraph', 0xB6)
def _paragraph(g, p):
    # One outline. The bowl was an oval penned so thick that it should have closed on itself, but G.oval caps the pen of a small ring:
    # it kept a hole in the middle and a notch at the stem, and the italic's bar stood out past its slanted stem.
    w = p.Hw * 0.82
    V, s = p.V, p.V * lerp(1.0, 0.8, thin_blend(p))
    xr, x0 = w - V * 0.1, w - V * 2 - 70
    xl = x0 - V * 0.4
    top, bot, foot = p.cap, p.cap * 0.42, p.desc * 0.6
    r = (top - bot) / 2
    bx = xl - 20
    pts = [(bx, top), (xr, top), (xr, foot), (xr - s, foot), (xr - s, top - p.H), (xl + s, top - p.H), (xl + s, foot), (xl, foot), (xl, bot), (bx, bot)]
    side = g.arc(bx, bot + r, bx - x0 + r * 1.15, r, 90, 270)
    g.raw.append(orient([L(a, b) for a, b in zip(pts, pts[1:])] + [reverse_seg(c) for c in reversed(side)], outer=True))
    g.sb = (0.6, 1)
    g.ht = 'c'


@glyph('ellipsis', 0x2026)
def _ellipsis(g, p):
    gap = p.dot + p.S * 1.4
    for i in range(3):
        g.dot(p.dot / 2 + i * gap, 0)
    g.sb = (0.9, 0.9)


GUIL_HEAVY = (7.0, 8.0, 0.075)  # run and half height shortened, centre raised (share of the x-height), at Bold and Black


def _guil(g, p, x0, flip, h=1.0):
    # A chevron is drawn as its outline, not as two pen strokes: two arms with square ends met in a notched tip and ended in corners
    # that pointed at the next chevron, so a Black pair read as one block with nicks in it. Now the tip and the inner corner are
    # points and the arms end flat on a common top and bottom line, as Inter's and Helvetica's do.
    # Geometry is Inter's, read off its boxes and ink (single chevron 224 / 296 / 398 wide at Thin / Regular / Black, 461 tall, ink
    # 93,966 at Black): every weight's arm runs 200 units back from the tip, and only the arm's width follows the weight.
    # Bold and Black (GUIL_HEAVY): Inter's chevron is 0.84 of its x-height tall and its centre 0.55 of it up; at Black's x-height of 528
    # that is 446 tall (it was 462, 0.875), and the arm keeps its width (0.98x Inter's at 900), so the pair stops calling attention to
    # itself. The centre goes to 0.575 (304 up, Inter's 301; it was 264, 0.50) so that Bold, which interpolates Regular and Black 58% of the
    # way, lands at 287 (0.95x Inter's). k fades the change in over 400-Bold, so Regular and lighter stay as they were.
    k = max(0.0, min(1.0, (p.wght - 400) / (MID_WGHT - 400)))
    run = 200.0 - GUIL_HEAVY[0] * k
    th = 8 + p.V  # the arm's width along the line (its thickness across the stroke is about 0.75 of this)
    hh = (231 - GUIL_HEAVY[1] * k) * h
    cy = p.xh * (0.5 + GUIL_HEAVY[2] * k)
    d = -1 if flip else 1
    tip = x0 + (run + th if flip else 0)
    pts = [(tip, cy), (tip + d * run, cy + hh), (tip + d * (run + th), cy + hh), (tip + d * th, cy), (tip + d * (run + th), cy - hh), (tip + d * run, cy - hh)]
    g.raw.append(orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True))
    return th


def _guil_pair(g, p, flip):
    # the white between the two chevrons, along the line: Inter's is 85 at Thin, about 105 at Regular and 51 at Black
    th = _guil(g, p, 0, flip)
    _guil(g, p, th + 105 - 20 * (1 - thin_blend(p)) - 50 * p.heavy, flip)


@glyph('guilsinglleft', 0x2039)
def _guilsinglleft(g, p):
    _guil(g, p, 0, False)
    g.sb = (0.5, 0.5)


@glyph('guilsinglright', 0x203A)
def _guilsinglright(g, p):
    _guil(g, p, 0, True)
    g.sb = (0.5, 0.5)


@glyph('guillemotleft', 0xAB)
def _guillemotleft(g, p):
    _guil_pair(g, p, False)
    g.sb = (0.5, 0.5)


@glyph('guillemotright', 0xBB)
def _guillemotright(g, p):
    _guil_pair(g, p, True)
    g.sb = (0.5, 0.5)


ARROW_SB = 0.25  # the arrows' sidebearing, in the figures' (the plus has 0.7)
# Round 21: they had 0.51-0.72 of the references' ink. The advance holds the width, so Regular's pen and head (its length at Regular and Black,
# of the shaft's) grow. Black's stay: any larger, and the two heads of ↔ run into each other.
ARROW_PEN, ARROW_HEAD = (1.15, (0.39, 0.4)) if R21 else (1.0, (0.36, 0.4))
ARROW_STEM = 0.18  # and the most their stroke takes of that advance: at the plus's weight Sans's Black head closed on the shaft


def _arrow_size(p):
    """(centre line y, stroke, shaft length, head length) of the arrows."""
    # Round 13: the arrows keep the figures' advance and stay inside it. At 1.25x the plus they stood 25 units out of it on either side at
    # Regular and 70 at Black, through the letter beside them.
    _, cy, t = _mathy(p)
    t = min(t * ARROW_PEN, p.fig_adv * ARROW_STEM)
    w = p.fig_adv - 2 * p.Sfig * ARROW_SB - t * 0.71  # the flat tip stands out past the arms' middle
    return cy, t, w, w * (ARROW_HEAD[0] + (ARROW_HEAD[1] - ARROW_HEAD[0]) * black_share(p))


def _arrow(g, p, rot):
    cy, t, w, h = _arrow_size(p)
    c = (w / 2, cy)
    ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    turn = lambda q: (c[0] + (q[0] - c[0]) * ca - (q[1] - c[1]) * sa, c[1] + (q[0] - c[0]) * sa + (q[1] - c[1]) * ca)  # noqa: E731
    tail, tip, *ends = map(turn, ((0, cy), (w, cy), (w - h, cy + h), (w - h, cy - h)))
    g.line(tail, tip, w=t).line(ends[0], tip, w=t).line(tip, ends[1], w=t)
    _tip(g, p, tip, ends, (round(ca), round(sa)), t)
    g.tab = True


@glyph('arrowright', 0x2192)
def _arrowright(g, p):
    _arrow(g, p, 0)


@glyph('arrowup', 0x2191)
def _arrowup(g, p):
    _arrow(g, p, 90)


@glyph('arrowleft', 0x2190)
def _arrowleft(g, p):
    _arrow(g, p, 180)


@glyph('arrowdown', 0x2193)
def _arrowdown(g, p):
    _arrow(g, p, 270)


@glyph('fraction', 0x2044)
def _fraction(g, p):
    w = p.cap * 0.5
    g.diag(0, 0, w, p.cap, 'l', 'r', ws=0.75)
    g.sb = (-0.9, -0.9)
    g.ht = 'c'


# ============================================================================================
# Special letters
# ============================================================================================


@glyph('germandbls', 0xDF)
def _germandbls(g, p):
    w = p.nw * 1.02
    V, H = p.V, p.H
    a = V / 2
    ym = p.xh * 0.9
    rx = (w * 0.86 - a) / 2
    ry = (p.asc + p.ov * 0.4 - ym) / 2
    cy = p.asc + p.ov * 0.4 - H / 2 - ry
    top = g.arc(a + rx, cy, rx, ry, 180, -90) + [L((a + rx, cy - ry), (w * 0.4, cy - ry))]
    if p.italic:  # the long-s half descends, as in the italic f and long s
        hook, cyb = _italic_descender(g, p, a)
        g.stroke(hook + [L((a, cyb), (a, cy))] + top, caps=('b', 'b'))
        give_tail = tail_give(g, p, hook, [L((a, cyb), (a, cy))] + top, caps=('b', 'b'))
    else:
        g.stroke([L((a, 0), (a, cy))] + top)
    yt = cy - ry
    ryl = (yt - H / 2) / 2
    rxl = min(ryl * 1.05, (w - V / 2 - w * 0.36) * 0.8)
    foot = max(w * 0.3, V + 45)  # past the stem by more than a heavy pen's width: the white between them stays open
    if family.ACTIVE:  # a narrow heavy letter: the lower corner tightens, or the foot's last segment would run backwards and fold
        rxl = min(rxl, w - V / 2 - foot - 4)
    cxl = w - V / 2 - rxl
    g.stroke([L((w * 0.36, yt), (cxl, yt))] + g.arc(cxl, (yt + H / 2) / 2, rxl, ryl, 90, -90) + [L((cxl, H / 2), (foot, H / 2))])
    g.ht = 'a'
    g.sb = (0.1 + give_tail if p.italic else 1, 0.6)


@glyph('uni1E9E', 0x1E9E)
def _Germandbls(g, p):
    """ẞ: the German capital sharp s as Inter, Geist and Plex draw it, a stem rounding into a
    flat top, a 7-like diagonal, and a bowl below (the round-shouldered B reads as a B)."""
    w = p.Hw * (1.0 + 0.08 * p.heavy)
    V, H = p.V, p.H
    pen, end = flat_pen(p), z_caps(p)[0]
    a, yt = V / 2, p.cap - H / 2
    rc = w * 0.3
    xr = w * 0.88
    g.stroke([L((a, 0), (a, yt - rc))] + g.arc(a + rc, yt - rc, rc, rc, 180, 90) + [L((a + rc, yt), (xr, yt))], caps=('b', end), pen=pen)
    # Round 30: the diagonal ends on the corners of the two bars it joins, as the z's, and the foot stands clear of the stem. Its square
    # ends stood out past both bars as spurs, and Black's foot ran into the stem.
    ym = p.cap * (0.56 - 0.04 * p.heavy)
    xm = w * (0.38 + 0.05 * p.heavy)
    g.diag(xr, yt - H / 2 + 3, xm, ym + H / 2 - 3, 'r', 'l', ws=0.95 - 0.05 * p.heavy, caps=('h', 'h'), exact=(True, True))
    ry = (ym - H / 2) / 2
    rx = min(ry * 1.1, (w - V / 2 - w * 0.38) * 0.85)
    cx = w - V / 2 - rx
    g.stroke([L((xm, ym), (cx, ym))] + g.arc(cx, (ym + H / 2) / 2, rx, ry, 90, -90) + [L((cx, H / 2), (max(w * 0.26, V + 45), H / 2))], caps=(end, end), pen=pen)
    g.ht = 'c'
    g.sb = (1, 0.6)


@glyph('eth', 0xF0)
def _eth(g, p):
    w = p.nw * 1.06
    V, H = p.V, p.H
    g.oval(0, -p.ov, w, p.xh * 0.92)
    # one curve from the bowl's side to the upper left, the bar across it (an arc over the top left a stub beside the bar).
    # The siblings' pen is no heavier than their oval's (Glyphs.oval clips it), or its foot stood into the counter as a ledge
    Va = min(V, w * 0.33) if family.ACTIVE else V
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.asc, V=Va)
    y0 = p.xh * 0.45
    g.stroke([('C', (cx + rx, y0), (cx + rx, p.xh * 0.94), (w * 0.62, p.asc * 0.88), (w * 0.24, p.asc - H * 0.4))], caps=('b', 'b'), pen=(Va, H))
    out = p.heavy if family.ACTIVE else 0.0  # the siblings' heavy bar runs further left: its end drowned in the ascender's
    g.diag(w * (0.26 - 0.06 * out), p.asc * (0.77 - 0.02 * out), w * 0.86, p.asc * 0.97, 'c', 'c', ws=0.82, caps=('b', 'b'))
    del V, H
    g.ht = 'a'
    g.sb = (0.62, 0.62)


@glyph('thorn', 0xFE)
def _thorn(g, p):
    w = p.nw * 1.08
    g.vstem(0, p.desc, p.asc)
    _bowl_lc(g, p, w, True)
    g.ht = 'a'
    g.sb = (1, 0.62)


@glyph('Thorn', 0xDE)
def _Thorn(g, p):
    w = p.Hw * 0.93
    V, H = p.V, p.H
    g.vstem(0, 0, p.cap)
    _bowl_right(g, V / 2, w - V / 2, p.cap * 0.8 - H / 2, p.cap * 0.22 + H / 2, 1.05)
    g.ht = 'c'
    g.sb = (1, 0.55)


@glyph('AE', 0xC6)
def _AE(g, p):
    w = p.Hw * 1.42
    xa = w * 0.47
    a = g.diag(0, 0, xa + p.V * 0.3, p.cap, 'l', 'c', ws=0.93)
    g.vstem(xa, 0, p.cap)
    g.hbar(a[1][0], w, p.cap - p.H)
    g.hbar(xa + p.V / 2, w * 0.96, p.cap * 0.5 - p.H / 2 + 6)
    g.hbar(xa + p.V / 2, w, 0)
    y = p.cap * 0.27
    g.hbar(on_line(*a, y), xa + p.V / 2, y)
    g.ht = 'c'
    g.sb = (0.08, 0.5)


@glyph('ae', 0xE6)
def _ae(g, p):
    V, H = p.V, p.H
    if p.italic:  # single-storey, matching the italic a
        wa = p.nw * (1.0 + AEI_A * p.heavy)
        cut = AEI_CUT * p.H * p.heavy  # round 12: Black's stem ends inside the e's curve; its square head and foot stood out of the join
        # (Regular keeps the a's bare stem, test_italic_letterforms_are_drawn; ttfautohint pulls the foot back to the baseline under its size limit)
        g.vstem(wa - V, cut, p.xh - cut)
        _bowl_lc(g, p, wa, False)
        _ae_e(g, p, wa - V)
        g.sb = (0.62, 0.5)
        return
    # Black is wider and its top arc is drawn in, ending over the bowl's left edge as Inter's does: with the
    # arc spilling 75 units past the bowl, the a's counter shrank to a slit and the e's to 0.7x Inter's
    wa = p.nw * (0.9 + AE_A * p.heavy)
    xs = wa - V / 2
    cxt = lerp(xs * 0.5 + 6, (xs + V / 2) / 2, p.heavy)
    rxt = xs - cxt
    ryt = p.xh * 0.26
    cyt = p.xh + p.ov * 0.5 - H / 2 - ryt
    g.stroke([L((xs, p.xh * 0.35), (xs, cyt))] + g.arc(cxt, cyt, rxt, ryt, 0, 154 - p.ap + A_END * p.heavy), caps=('b', 'b'), cut='t')
    _a_bowl(g, p, xs, 1.0, stem=False)
    _ae_e(g, p, xs - V / 2)
    g.sb = (0.55, 0.5)


def _ae_e(g, p, x0):
    """The e half of æ, its left side sharing the a's stem."""
    # æ's e half keeps the terminal run it had before round 7 (AE_RUN): its counter tip against the a half is held to that drawing's
    _e_body(g, p, x0, p.nw * (0.96 + (AEI_E if p.italic else AE_E) * p.heavy), AE_BAR, AE_RUN)


@glyph('Eng', 0x14A)
def _Eng(g, p):
    w = p.Hw
    V, H = p.V, p.H
    g.vstem(0, 0, p.cap)
    g.diag(0, p.cap, w, 0, 'l', 'r', ws=0.95)
    xr = w - V / 2
    rx = 70 + V * 0.3
    ry = rx * 1.1
    cy = p.desc * 0.7 + H / 2 + ry
    g.stroke([L((xr, p.cap), (xr, cy))] + g.arc(xr - rx, cy, rx, ry, 0, -90) + [L((xr - rx, cy - ry), (xr - rx - 20, cy - ry))])
    g.ht = 'c'


@glyph('eng', 0x14B)
def _eng(g, p):
    V, H = p.V, p.H
    g.vstem(0, 0, p.xh)
    a, b = V / 2, p.nw - V / 2
    rx = (b - a) / 2
    ry = rx * ARCH_RY  # n's arch and join
    cy = p.xh + p.ov * 0.4 - H / 2 - ry
    r2 = 60 + V * 0.3
    cy2 = p.desc + H / 2 + r2 * 1.1
    j = shoulder_join(p) if drawn_h(p) else join_taper(p)  # the italic's eng keeps its own (join_taper, not arch_join)
    g.stroke(g.arc(a + rx, cy, rx - join_flush(p, j), ry, 180 - JOIN_RUN, 90) + g.arc(a + rx, cy, rx, ry, 90, 0) + [L((b, cy), (b, cy2))] + g.arc(b - r2, cy2, r2, r2 * 1.1, 0, -90) + [L((b - r2, p.desc + H / 2), (b - r2 - 20, p.desc + H / 2))], taper=(j, 1), reach=(join_reach(p), None))
    if drawn_h(p):  # n's drawn shoulder (round 7): same segments, the cap's line last
        g.strokes[-1].post = lambda cs: drawn_shoulder(cs, p, p.V)


@glyph('longs', 0x17F)
def _longs(g, p):
    w = p.nw * 0.52
    V, H = p.V, p.H
    xs = V * 0.1
    rx = w - xs - V * 0.25
    ry = rx * 0.95
    top = p.asc + p.ov * 0.3
    cy = top - H / 2 - ry
    sx = xs + V / 2
    top_hook = g.arc(sx + rx, cy, rx, ry, 180, 38)
    if p.italic:  # descends like the italic f, which it is the ancestor of
        hook, cyb = _italic_descender(g, p, sx)
        g.stroke(hook + [L((sx, cyb), (sx, cy))] + top_hook, caps=('b', 'b'))
        g.sb = (-0.2 + tail_give(g, p, hook, [L((sx, cyb), (sx, cy))] + top_hook, caps=('b', 'b')), 0.2)
    else:
        g.stroke([L((sx, 0), (sx, cy))] + top_hook, caps=('b', 'b'))
        g.sb = (1, 0.2)
    g.ht = 'a'


@glyph('mu', 0xB5)
def _mu(g, p):
    w = p.nw
    a, b = p.V / 2, w - p.V / 2
    rx = (b - a) / 2
    ry = rx * ARCH_RY  # u's bowl and join
    cy = -p.ov * 0.4 + p.H / 2 + ry
    g.vstem(0, p.desc, p.xh)
    # the right join is u's (thinned, ramped and set off its stem); the left, into a separate stem, keeps the pre-round-4 taper,
    # so the counter, and with it Bold's squeeze (build.counter_squeeze), is u's
    left = join_taper(p) if p.V <= 84 else 0.83 + 0.12 * (min(p.V, 190) - 84) / 106
    j = shoulder_join(p)
    g.stroke(g.arc(a + rx, cy, rx, ry, 180 + JOIN_RUN, 270) + g.arc(a + rx, cy, rx - join_flush(p, j), ry, 270, 360 - JOIN_RUN * (1 - U_RUN * p.heavy)), taper=(left, j), reach=(None, join_reach(p)))
    if drawn_h(p):  # u's drawn join (round 7), in u's frame: here the near quarter is segment 3
        g.strokes[-1].post = lambda cs: drawn_shoulder(cs, p, p.V, (3, 4, 2), lambda q: (w - q[0], p.xh - q[1]))
    g.vstem(w - p.V, 0, p.xh)


# ---- strokes used only as components ----


SLASH_BLACK = 0.3 if R11 and R20 else 0.0  # round 20: the pen Black's slash loses: at the bars' weight it clumped with the bowl of ø


@glyph('slashcomp.cap')
def _slashcap(g, p):
    w = p.Hw * 1.17
    g.line((w * 0.06, -p.ov - 30), (w * 0.94, p.cap + p.ov + 30), w=p.H * (0.92 - SLASH_BLACK * p.heavy), caps=('b', 'b'))
    g.mark = True


@glyph('slashcomp.lc')
def _slashlc(g, p):
    w = p.nw * 1.1
    g.line((w * 0.04, -p.ov - 25), (w * 0.96, p.xh + p.ov + 25), w=p.H * (0.92 - SLASH_BLACK * p.heavy), caps=('b', 'b'))
    g.mark = True


def _strokebar(name, w_fn, y_fn):
    @glyph(name)
    def _fn(g, p):
        x0, x1 = w_fn(p)
        y = y_fn(p)
        g.hbar(x0, x1, y - p.H * 0.45, h=p.H * 0.9)
        g.mark = True


# Round 12: from the middle of the D's stem, BAR_D_OUT past its left side (as the Ħ's) and into the counter by a share of it. From the
# glyph's origin it reached 170 units past the stem at Regular and 212 at Black, over the letter before (ÞÐ touched).
BAR_D_OUT = 50
_strokebar('barcomp.D', lambda p: (-p.V / 2 - BAR_D_OUT, p.V / 2 + (p.Hw * 1.06 - 2 * p.V) * 0.36), lambda p: p.cap * 0.5)
_strokebar('barcomp.H', lambda p: (-50, p.Hw + 50), lambda p: p.cap * 0.76)
_strokebar('barcomp.d', lambda p: (p.nw * 1.08 - p.V * 2.2 - 40, p.nw * 1.08 + 50), lambda p: p.asc * 0.83)
_strokebar('barcomp.T', lambda p: (-p.Hw * 0.24, p.Hw * 0.24), lambda p: p.cap * 0.46)
# ŧ: heavier, the stem took the bar's left half (2 units stood out at Black). With 'tbar' it runs at least 56 past V's half, and on by
# up to 24 at Black, where the t's stem (Serif's, Condensed's) sits left of the bar's middle: 40 clear of the stem in every family
_strokebar('barcomp.t', lambda p: (min(-p.nw * 0.24, -p.V / 2 - 56) - 24 * p.heavy if takes('tbar', p.italic) else -p.nw * 0.24, p.nw * 0.24), lambda p: p.xh * 0.42)
_strokebar('barcomp.h', lambda p: (-50, p.V + 110), lambda p: p.asc * 0.83)


LSLASH_SHORT = 0.22


@glyph('lslash.comp')
def _lslash(g, p):
    # Round 13: both arms are shorter from Regular up (LSLASH_SHORT of a stem each at Black): the right one ran through the next letter
    s = p.V * LSLASH_SHORT * black_share(p)
    g.line((-60 - p.V * 0.2 + s, p.cap * 0.32), (60 + p.V * 1.2 - s, p.cap * 0.6), w=p.H * 0.9, caps=('b', 'b'))
    g.mark = True


# ============================================================================================
# Marks (combining, zero-width, attach point at the origin)
# ============================================================================================


def _mk(name, cp, fn, case=False):
    @glyph(name, *([cp] if cp else []))
    def _f(g, p):
        fn(g, p, 0.97 if case else 1.0)  # at 0.82, capital accents were 0.75x the references' height
        g.mark = True

    return _f


# Acutes lean toward where they point: Inter, Geist and Plex set them about 45 units right of
# the letter's centre (Á, ć, ŕ, Ś), graves as far left. The spacing ´ and ` take it back out.
MARK_DX = {'acutecomb': 45, 'gravecomb': -45}


def m_acute(g, p, s):
    h = 150 * s
    dx = MARK_DX['acutecomb']
    g.diag(dx - 45, 0, dx + 45, h, 'c', 'c', w=p.mt, caps=('h', 'h'))  # steeper: 1.4x the references' width at 120


def m_grave(g, p, s):
    h = 150 * s
    dx = MARK_DX['gravecomb']
    g.diag(dx + 45, 0, dx - 45, h, 'c', 'c', w=p.mt, caps=('h', 'h'))


# Dots, macron: raised clear of the letter. Measured on Inter, Geist and Plex, they sat 0.10-0.13
# x-height above it against the references' 0.16-0.22, where acute and grave already matched.
# Heavier, the references' dots, macrons and tildes come closer (0.09-0.12 at Black), while their
# acutes keep their distance: the lift turns into a drop.
I_DOT_CAP8 = 40  # build.add_composites: the i and j dots at the Caption master


def lift_dots(p):
    return 30 - 41 * p.heavy


def lift_macron(p):
    return 45 - (17 if p.italic else 42) * p.heavy  # Inter's heavy italic keeps its macron, tilde and breve higher


# Round 11, CHEVRON_BLACK: Black's caron and circumflex take a pen this share lighter. At the acute's pen the arms filled the white between
# them: a solid wedge from 800 (Inter's Black keeps a notch half its caron's height). The mark is no wider for it: the capitals' kerning
# classes open for their accents, and 45 units more a side set Black's AT 40 units and Condensed's AR 68 further apart.
CHEVRON_BLACK = 0.36


def _chevron(g, p, y0, y1):
    """The caron (y0 above y1) and the circumflex: two arms from y0 to a tip at y1."""
    a = 130 + p.V * 0.25  # 0.8x the references' width
    w = p.mt * (1 - CHEVRON_BLACK * black_share(p))
    # The italic's slant cuts one arm's end wider than the other's, and it stood out past the narrow arm as a nick at the tip (11 units at
    # Black): the narrow arm moves out over it. Fades out to Regular, which keeps its outline (and a nick of 8).
    dx, dy, more = a - g.hw(a, y1 - y0, w=w), y1 - y0, 0.0
    for _ in range(4):  # moving an arm's end turns it a little
        more = (g.hw(dx + min(0.0, more), dy, w=w, exact=True) - g.hw(max(0.0, more) - dx, dy, w=w, exact=True)) * black_share(p)
    g.diag(-a, y0, min(0.0, more), y1, 'l', 'c', w=w, caps=('h', 'h'))
    g.diag(a, y0, max(0.0, more), y1, 'r', 'c', w=w, caps=('h', 'h'))


def m_circumflex(g, p, s):
    _chevron(g, p, 0, (135 + 40 * p.heavy) * s)  # the references' grow taller with weight (0.20 → 0.24 cap height at Bold)


def m_caron(g, p, s):
    _chevron(g, p, (135 + 40 * p.heavy) * s, 0)


def m_dieresis(g, p, s):
    d = p.dot * 0.94
    gap = 54 + p.V * 0.35
    g.dot(-(gap + d) / 2, lift_dots(p), d)
    g.dot((gap + d) / 2, lift_dots(p), d)


def m_dot(g, p, s):
    g.dot(0, lift_dots(p), period_dot(p))  # round 6: the full stop's size, as the i dot


def m_macron(g, p, s):
    a = 110 + p.V * 0.25
    g.hbar(-a, a, lift_macron(p), h=p.mt * (0.9 - (0.32 if p.italic else 0.2) * p.heavy))  # Black's was 1.27x as thick (the italic's, at Bold, 1.3x)


def m_breve(g, p, s):
    # Drawn directly, outer and inner half-ellipse: as a stroke, a shallower bowl folded inside, so
    # Black's breve stood 1.27x as tall as Inter's and Geist's. Drawn, its depth and its bottom's
    # thickness are separate: heavier, it gets shallower, narrower and a little lighter.
    h = p.heavy
    r = (100 + p.V * 0.2) * (1 - 0.2 * h)
    ts = p.mt * (1 - 0.15 * h)  # side thickness
    tb = p.mt * 0.85 * (1 - 0.2 * h)  # bottom thickness
    ryo = max(85 * s + 2, p.mt * 0.55 + 30) * (1 - 0.25 * h) * (1.25 if p.italic else 1) + tb / 2  # the italics' run deeper
    ryi = max(ryo - tb, 20)
    rxo, rxi = r + ts / 2, r - ts / 2
    top = ryo - (0 if p.italic else 25) * h  # and closer to the letter, as the references' heavy breves sit
    outer = g.arc(0, top, rxo, ryo, 180, 360)
    inner = [reverse_seg(sg) for sg in reversed(g.arc(0, top, rxi, ryi, 180, 360))]
    contour = outer + [L((rxo, top), (rxi, top))] + inner + [L((-rxi, top), (-rxo, top))]
    g.raw.append(orient(contour, outer=True))


def m_ring(g, p, s):
    d = 180 + p.V * 0.45  # 0.65x the references' size
    t = min(p.mt * 0.8, d * 0.24)  # a heavy pen would close a small ring
    # on a capital the ring sits closer than other accents (Å, Ů in Inter, Geist and Plex), and
    # flatter, so it does not tower
    y0 = -28 if s < 1 else -30 * p.heavy
    g.oval(-d / 2, y0, d / 2, y0 + d * (0.95 if s == 1 else 0.85), V=t, H=t * 0.94)


def m_tilde(g, p, s):
    # heavier, wider and thinner, or Black's wave closed into a slanted bar that read as a grave
    a = 120 + p.V * 0.2 + 40 * p.heavy
    h = (60 + 15 * p.heavy) * s  # 0.75x the references' height
    t = p.mt * (0.92 - 0.25 * p.heavy)
    y = -(30 if p.italic else 55) * p.heavy  # heavier, the references' tildes sit closer (less so in the italic)
    g.stroke([('C', (-a, y + t / 2 + 2), (-a * 0.45, y + h * 2.4 + t / 2), (a * 0.45, y - h * 0.4 + t / 2 - h * 0.8), (a, y + h + t / 2 + 6))], w=t)


def m_hook(g, p, s):
    # Vietnamese hook above: a small question-mark head. Its radius follows the stroke (a smaller
    # one folds inside), so heavy hooks thin a little to stay compact.
    t = p.mt * (0.75 - 0.25 * p.heavy)
    r = t * 0.9
    cy = r * 0.94 + t / 2
    g.stroke(g.arc(0, cy, r * 1.15, r, 160, -70), w=t, caps=('b', 'h'))


def m_dotbelow(g, p, s):
    # Vietnamese dot below, as far under the baseline as the dot accent sits over the x-height
    d = p.dot * 0.95
    g.dot(0, -70 - d, d)


def m_horn(g, p, s):
    # Vietnamese horn: leaves the letter rightward and turns up, attached at its own origin
    r = 60 + p.V * 0.25
    t = p.mt * 0.95
    g.stroke([('C', (0, 0), (r * 0.65, 0), (r, r * 0.35), (r, r * 1.05))], w=t, caps=('b', 'h'))


def _horn_on_bowl(p, w, top):
    """Where a horn leaves a round bowl: on its outer edge, 40° up its right side."""
    a = math.radians(40)
    rx, ry = w / 2 - p.V * 0.35, (top + 2 * p.ov) / 2 - p.H * 0.35
    return w / 2 + rx * math.cos(a), top / 2 + ry * math.sin(a)


DOUBLE_BLACK = 0.24  # round 12: Black's double acute takes a pen this share lighter than Regular's: at the acute's the two strokes met


def m_hungarumlaut(g, p, s):
    h = 150 * s
    w = p.mt * 0.92 * (1 - DOUBLE_BLACK * black_share(p))
    for dx in (-62 - p.V * 0.2, 62 + p.V * 0.2):
        g.diag(dx - 48, 0, dx + 48, h, 'c', 'c', w=w, caps=('h', 'h'))


def m_cedilla(g, p, s):
    r = 52 + p.V * 0.3 - 25 * p.heavy
    n = 60 - 30 * p.heavy  # Bold's cedilla hung 1.35x as deep as the references'
    t = min(p.mt * 0.8, r * 0.8)
    # neck and curve are separate, overlapping strokes: one stroke cannot offset cleanly round
    # the right-angle turn between them, and the fold showed once slanted
    g.stroke([L((0, 0), (0, -n - t / 2))], w=t)
    g.stroke(g.arc(0, -n - r, r * 1.1, r, 90, -90) + [L((0, -n - 2 * r), (-r * 1.1, -n - 2 * r))], w=t)


OGONEK_PEN = (0.84, 0.3)  # the ogonek's tail, a share of the stem, and what Black takes off it: at the accents' pen it filled itself in


def m_ogonek(g, p, s):
    if R20:
        # One outline, as Inter's: it goes on from the stem's right side (x = 0, build.ogonek_anchor), turns left under the foot and
        # comes back in a short tail. As a pen stroke it began beside the stem, a step, and a heavy pen folded its inner edge into teeth.
        V, b = p.V, p.heavy
        t = V * (OGONEK_PEN[0] - OGONEK_PEN[1] * b)
        up = p.H * 0.3  # into the foot
        yb, yl = -178 - 26 * b, -96 + 6 * b  # the lowest point; the height of the leftmost
        xl = -V - 46 + 18 * b
        xi, yi, xb = xl + t * 1.06, yb + t, xl * 0.42  # the inner edge's leftmost, the tail's top, the turn's middle
        tip = 26 - 8 * b
        g.raw.append(orient([
            L((-up / 2, up), (0, 0)),
            ('C', (0, 0), (xi * 0.55, yl * 0.35), (xi, yl * 0.65), (xi, yl)),
            ('C', (xi, yl), (xi, yi - (yl - yi) * 0.15), (xi * 0.2, yi - 6), (tip * 0.55, yi + 14)),
            L((tip * 0.55, yi + 14), (tip, yb + 20)),
            ('C', (tip, yb + 20), (tip - 24, yb + 7), (xb + 34, yb), (xb, yb)),
            ('C', (xb, yb), (xl + (xb - xl) * 0.4, yb), (xl, yb + (yl - yb) * 0.44), (xl, yl)),
            ('C', (xl, yl), (xl, yl * 0.6), (-V - 24 * (1 - b), yl * 0.25), (-V, 0)),
            L((-V, 0), (-V, up)),
            L((-V, up), (-up / 2, up)),  # leaning in, under Ą's leg
        ], outer=True))
        return
    t = p.mt * 0.85
    r = 80 + p.V * 0.2
    g.stroke([L((0, 10), (0, -40))] + g.arc(r, -40, r, r * 1.05, 180, 270) + [L((r, -40 - r * 1.05), (r * 1.5, -40 - r * 1.05))], w=t)


if takes('ogonek_join') and not R20:  # round 20's has no neck to leave a hole beside
    @glyph('ogonekcomb.join')
    def _ogonek_join(g, p):
        """The ogonek of ą and ų, its neck reaching up into the letter where the two left a pinhole: under the stem as far as the
        hole went, and less on the other side, where it would stand into the counter. Thin had no hole and gets no reach."""
        m_ogonek(g, p, None)
        f = min(1.0, (p.wght - 100) / 300)
        a, right = p.mt * 0.85 / 2, 10 + 90 * f
        left = 10 + 30 * f + 60 * max(0.0, (p.wght - 400) / 500)  # a heavy bowl hides it
        pts = [(-a, 0), (a, 0), (a, right), (-a, left)]
        g.raw.append(orient([L(q, pts[(i + 1) % 4]) for i, q in enumerate(pts)], outer=True))
        g.mark = True


# COMMA_BELOW_LN: the shortest comma below (units, head and tail). Its length followed the dot, and Thin's dot is a floor (params.DOT_FLOOR),
#   so Thin's ș ț comma hung 83 units (to -141) where Regular's hangs 178 and Inter's Thin 183 (to -241, as at every weight): a speck under the
#   s (JUDGING 11). Round 6: 150, to -208 at Thin; Regular's (177) and the heavier ones are longer and unchanged.
COMMA_BELOW_LN = 150


def m_commabelow(g, p, s):
    # Against Inter, Geist and Plex it hung 1.2x as deep and 0.02-0.04 too close at every weight,
    # and the heavy ones were too narrow (their head stays wide, their tail gets short)
    d = p.dot * (0.9 - (0.2 if p.italic else 0.1) * p.heavy)
    ln = max(min(d * 1.75, 120 + d * 0.55), COMMA_BELOW_LN) - 40 * p.heavy
    comma_shape(g, d, 0, -58, ln - d)  # the same comma as , and the quotes


CARON_ALT_BLACK = 0.22  # round 13: Black's caron of ď ľ ť is this share narrower than its comma, so the letter widens less for it
CARON_ALT_SHORT = 0.1  # and this share shorter, clear of ť's crossbar


def m_caronalt(g, p, s):
    d = p.dot * 0.95
    ln = min(d * 2.0, 140 + d * 0.6)
    d *= 1 - CARON_ALT_BLACK * black_share(p)
    ln *= 1 - CARON_ALT_SHORT * black_share(p)
    comma_shape(g, d, 0, 0, ln - d)  # the apostrophe-like caron of ď ľ ť is a comma too


MARKS = [
    # name, combining cp, fn, spacing cp
    ('gravecomb', 0x300, m_grave, 0x60),
    ('acutecomb', 0x301, m_acute, 0xB4),
    ('circumflexcomb', 0x302, m_circumflex, 0x2C6),
    ('tildecomb', 0x303, m_tilde, 0x2DC),
    ('macroncomb', 0x304, m_macron, 0xAF),
    ('brevecomb', 0x306, m_breve, 0x2D8),
    ('dotaccentcomb', 0x307, m_dot, 0x2D9),
    ('dieresiscomb', 0x308, m_dieresis, 0xA8),
    ('ringcomb', 0x30A, m_ring, 0x2DA),
    ('hungarumlautcomb', 0x30B, m_hungarumlaut, 0x2DD),
    ('caroncomb', 0x30C, m_caron, 0x2C7),
    ('commaaccentcomb', 0x326, m_commabelow, None),
    ('cedillacomb', 0x327, m_cedilla, 0xB8),
    ('ogonekcomb', 0x328, m_ogonek, 0x2DB),
    ('hookabovecomb', 0x309, m_hook, None),
    ('dotbelowcomb', 0x323, m_dotbelow, None),
    ('horncomb', 0x31B, m_horn, None),
]
TOP_MARKS = {'gravecomb', 'acutecomb', 'circumflexcomb', 'tildecomb', 'macroncomb', 'brevecomb', 'dotaccentcomb', 'dieresiscomb', 'ringcomb', 'hungarumlautcomb', 'caroncomb', 'hookabovecomb'}

for _name, _cp, _fn, _sp in MARKS:
    _mk(_name, _cp, _fn)
    if _name in TOP_MARKS:
        _mk(_name + '.case', None, _fn, case=True)
_mk('caroncomb.alt', None, m_caronalt)


@glyph('uni0259', 0x259)
def _schwa(g, p):
    """ə: the e turned round its centre, as in every grotesque (Azerbaijani, phonetics)."""
    _e(g, p)
    w, top = p.nw * 1.06, p.xh
    g.strokes = [st.transformed(lambda q: (w - q[0], top - q[1])) for st in g.strokes]
    g.sb = (g.sb[1], g.sb[0])


@glyph('uni018F', 0x18F)
def _Schwa(g, p):
    """Ə: the same turned e drawn at the cap height and a capital's width."""
    import copy
    pc = copy.copy(p)
    pc.xh = p.cap
    pc.cn = p.Hw * 1.1 / 1.06 - 2 * p.V  # so pc.nw is a capital's width
    _e(g, pc)
    w, top = pc.nw * 1.06, p.cap
    g.strokes = [st.transformed(lambda q: (w - q[0], top - q[1])) for st in g.strokes]
    g.sb = (0.477, 0.477)  # 0.62 of the lowercase unit, in the capitals' (1.3x)
    g.ht = 'c'


if family.NAME != 'condensed':  # which registers its own raised signs

    @glyph('trademark', 0x2122)
    def _trademark(g, p):  # a place in the font: build.raised draws it from T and M
        g.dot(0, 0)

if family.NAME == 'serif':  # the serifed R in the ring of ®: drawn in build.add_composites
    glyph('registered', 0xAE)(lambda g, p: g.dot(0, 0))
