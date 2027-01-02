"""Cascivo Serif v1: Cascivo Sans's engine with higher contrast and bracketed serifs (fonts/PLAN-families.md).

Serifs are a post-process on the drawn strokes: every straight vertical stroke end at the baseline,
x-height, cap height, ascender or descender gets a slab plus a bracket fillet, as one raw contour.
Which ends get a serif, and on which sides, is decided once per glyph (the first master drawn) and
reused for every master, so the masters stay point-compatible; only the sizes vary with the weight.
"""

import copy
import math
import re
import sys
import unicodedata
from types import SimpleNamespace

from fontTools.agl import toUnicode

import family as _hook
from composites import is_cap
from geom import C, L, _open_sides, arc, contour_bounds, expand, norm, orient, pen_thickness, seg_point, transform_contour
import glyphs as _G
import kern as _kern
from glyphs import term_taper
import symbols as _S

# The ! keeps white over its dot (glyphs.EXCLAM_GAP, as the ?): at 800-900 its dot met the stem and the ! read as one bar
_G.EXCLAM_GAP = 0.07

NAME = 'Cascivo Serif'
PS = 'CascivoSerif'
MAX_ERR = 1.0  # cu2qu tolerance (build.MAX_ERR, Sans 2.5): at 2.5 units the Black rounds showed flats and kinks in 136 px headlines
VERSION = '0.1.0'
ITALIC = True



def _pw(x, table):
    for (x0, y0), (x1, y1) in zip(table, table[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return table[0][1] if x < table[0][0] else table[-1][1]


BAR_SHARE = 0.6  # crossbars thin less than hairlines: thin bars open e, A, P, R counters past Source Serif's
WEDGE = 0.6  # share of the slab a lowercase head serif's tip drops: a wedge, not a flat slab
ROUND_DOT = 1.12  # a round dot's diameter over Sans's square dot: 1.12^2 x pi/4 keeps its ink (0.985)
SLAB, BRACKET = 1.12, 1.1  # round 4: slab over the hairline and bracket height over the reach (0.95, 0.9 until round 3): at 14-18 px the
# thinner serifs and short fillets faded into the stems and text read as a sans beside Source Serif
CAP_REACH = [(92, 1.2), (158, 0.95), (190, 0.9)]  # capitals carry longer serifs, as in Source Serif (and it moves I's stem off l's at 11 px).
# Round 31: not the heavy ones, which set 7-9% wide of Source Serif's


SB_K = [(24, 1.12), (84, 1.0), (194, 0.9)]  # round 7: Thin 1.01 -> 1.12, its letters set narrow beside Regular's and
# ExtraLight / Light, now near Thin on the avar map (WGHT_MAP), inherited it: a width jump from 300 to 400 (wstep row)  # sidebearing factor on Sans's
CAP_SB_K = [(24, 0.95), (84, 0.82), (194, 0.8)]  # capitals' sidebearings, on top of SB_K (round 7: Black 0.95 -> 0.8,
# HH set 1.22 gap over counter at 900, Source Serif 0.92; Sans's capitals widen toward Black where Source Serif's narrow)
# Round 10: upright capitals set loose (HH 0.80 / 0.90 gap over counter at 400 / 700, Source Serif 4 0.71 / 0.82): Regular and
# Bold 0.95 -> 0.8 / 0.78. The italic's heavy capitals already sat at Source Serif 4 Italic's (HH 0.88 at 700): CAP_SB_IT gives it back.
CAP_SB_IT = [(24, 1.0), (84, 1.015), (146, 1.09), (194, 1.03)]
CAP_H_K = [(24, 0.96), (84, 0.94), (194, 0.83)]  # straight capitals' counter (H E N B ...)
CAP_ROUND_K = [(24, 0.97), (84, 0.96), (146, 0.89), (194, 0.84)]  # round and diagonal capitals' (O C G S A V ...). Round 31: Black 0.91 -> 0.84,
# O C G set 1.14x Source Serif 4's (1.10 at Bold)
LC_K = [(24, 0.95), (84, 0.92), (194, 0.89)]  # n's counter, which the lowercase follows


STEM_K = [(24, 0.92), (84, 1.09), (190, 1.0)]  # round 7: stems on Sans's (keyed by its own stem, so Bold, the
# 146 master, has its own entry): Source Serif 4's n stem is 30 / 90 / 170 / 200 at 100 / 400 / 700 / 900, ours stood 25 / 85 / 145 / 190,
# and with the taller, wider letters a paragraph read pale and sans-like beside it
HAIR_K = [(24, 0.8), (84, 0.68), (194, 0.56)]  # hairline on Sans's (round 7: 0.62 / 0.48 at Regular / Black left o's top 45 units
# against Source Serif 4's 50 and the P B R 6 8 bowls 1.5x its counter over ink)
XH_K = 0.95  # round 7: x-height on Sans's (528 -> 502 at opsz 14; Source Serif 4 ~495): a serif text face sits lower than a UI sans

# Round 7: named weights' n stem, Source Serif 4's (31 / 53 / 92 / 110 / 128 / 168 / 183 / 199 at 200-900). Sans spaces its weights
# by even 20-unit steps (params NAMED_STEMS), which left ExtraLight and Light a third too dark beside a book serif and Bold 18 units
# light. The engine reads WGHT_MAP (avar) from here; Black stays the Sans master's 190.
NAMED_STEMS = [(100, None), (200, 31), (300, 53.5), (400, None), (500, 110), (600, 128), (700, 168), (800, 183), (900, None)]


def _wght_map():
    from params import BLACK_STEM, THIN_STEM
    thin, reg, black = THIN_STEM * _pw(THIN_STEM, STEM_K), 84 * _pw(84, STEM_K), BLACK_STEM * _pw(BLACK_STEM, STEM_K)
    out = []
    for w, s in NAMED_STEMS:
        if s is None:
            d = w
        elif s <= reg:
            d = 100 + (s - thin) / (reg - thin) * 300
        else:
            d = 400 + (s - reg) / (black - reg) * 500
        out.append((w, round(d, 1)))
    return out


WGHT_MAP = _wght_map()


MATH_K = [(22, 1.05), (76, 0.738), (92, 0.675), (158, 0.665), (190, 0.64)]  # + - = < > over the stem. The engine draws them with the hairline, which a serif's
# contrast thins: + and = stood 0.42 of H's stem at 700 beside figures at full weight (Sans 0.72). Round 23: Regular's, 55 units, were
# hairlines beside the figures (± 0.71 of Source Serif's ink); its own are 65. At 65 the italic's ≤ left its advance at 48.
_mathy = _G._mathy


def _math(p):
    w, cy, _ = _mathy(p)
    return w, cy, max(20.0, p.V * _pw(p.V, MATH_K))


_G._mathy = _math


# Round 22: headlines (opsz 48) set 483 units a letter against Source Serif 4's 432 (Black 511 / 456), and words fell apart from about 28 px
# up. Regular closes up a lot, Black hardly can: one Display master moves every weight alike, and there `ll nn hh` touched. So Display is
# drawn twice, for Regular and for Black, and Black's makes a seventh master (_display_black). (upright, italic) throughout.
DISPLAY_CN = (0.855, 0.96), (0.95, 0.96)  # (Regular's, Black's) lowercase counter, over what it was
DISPLAY_FIG = (22, 14), (8, 5)  # units off the figures' advance (₩ ₦ ¤ fill theirs at Black, ≤ its italic one); at 16 gvar's tolerance bends the 4
DISPLAY_STEM = (24, 20), (0, 0)  # units off a side that carries an outer serif
DISPLAY_ROUND = (0, 4), (6, 8)  # units off a round side (LC_ROUND_SB)
DISPLAY_REACH = 9, 7  # units off Black's lowercase foot serifs, (outer, inner): 55 long beside Source Serif's 45, and n's closed its narrower counter
# Units a side keeps, (Regular's, Black's): qj met at Regular (its serifs run toward each other below the line), ru vu yu qp tt stood 3 to 11
# apart when heavy, and л љ я α have a hook or a tail, not a serif, that the neighbour's serif ran into.
_KEEP = {'q': (0, 18), 'dotlessj': (18, 0), 'l': (4, 0), 'uni03B1': (0, 8)}
_KEEP_IT = {'q': (0, 18), 'dotlessj': (18, 0), **dict.fromkeys(('uni043B', 'uni0459', 'uni044F'), (6, 0))}
DISPLAY_OPEN = (_KEEP, _KEEP_IT), ({**_KEEP, 'u': (12, 0), 't': (5, 5), 'q': (0, 4), 'dotlessj': (4, 0), 'k': (0, 4)},
                                   {**_KEEP_IT, 'u': (22, 0), 't': (5, 5), 'q': (0, 4), 'dotlessj': (4, 0)})
# The same for letters with a wide mark, which stays as wide as it was over an i or l that closed up: glyph -> (left, right)
DISPLAY_WIDE = {'ï': (19, 19), 'ї': (19, 19), 'ϊ': (19, 19), 'ł': (0, 14)}, {'ï': (10, 10), 'ї': (10, 10), 'ϊ': (10, 10), 'ł': (0, 18)}
DISPLAY_STACK = 14  # units after a letter with a stacked accent: ế ồ ran into the ascender that follows once b h k had closed up
_for_black = False  # Display is being drawn for Black


def tune(p):
    v0 = p.V
    p.V *= _pw(v0, STEM_K)
    p.xh = round(p.xh * XH_K)
    # contrast: hairlines thin faster than stems as the weight rises (Sans keeps 0.96 -> 0.72 of V)
    f = _pw(v0, HAIR_K)
    p.H *= f
    p.bar *= f ** BAR_SHARE
    # a little more white beside the serif tips (round 6: less at Black, whose lowercase set 1.06x Source Serif 4's)
    p.S *= _pw(v0, SB_K)
    p.Sc *= _pw(v0, SB_K) * _pw(v0, CAP_SB_K)
    # Round 6: Sans widths under serifs set wide against Source Serif 4: capitals 1.08x (Regular) to 1.17x (Black), rounds
    # 1.07-1.11x, lowercase 1.02-1.06x. Counters narrow, most at Black where the slabs add the most width.
    p.cH *= _pw(v0, CAP_H_K)
    p.cHd *= _pw(v0, CAP_ROUND_K)
    p.cn *= _pw(v0, LC_K)
    p.fig_adv = round(p.fig_adv * FIG_K)
    if p.opsz == 48:
        p.cn *= DISPLAY_CN[_for_black][bool(p.italic)]
        less = DISPLAY_FIG[_for_black][bool(p.italic)]
        p.fig_adv -= less
        p.Sfig -= less / 1.24  # taken from the white beside them (glyphs.fw): the ink keeps its size
    if p.italic:
        p.cn *= _pw(v0, ITALIC_CN)
        p.V *= _pw(v0, ITALIC_STEM_K)
        p.Sc *= _pw(v0, CAP_SB_IT)
    # Round overshoot keeps growing past Regular, as Source Serif's (o 12 / 12 / 15, O 15 / 16 / 19 units at 200 / 400 / 800);
    # Sans holds 13.4 from Regular up, so Bold's rounds and the serifed x stood level at the x-height
    p.ov = _pw(v0, [(24, 11.5), (84, 13.4), (194, 16.5)])


@_hook.override('l')
def _l(g, p):  # plain stem: the serifs make it an l, the Sans tail would fight the foot serif
    g.vstem(0, 0, p.asc)
    g.ht = 'a'
    g.sb = (0.8, 1.0)  # the stem sits left of I's (score's I/l test at 11-12 px)


@_hook.override('I')
def _I(g, p):
    g.vstem(0, 0, p.cap)
    g.ht = 'c'
    g.sb = (0.8, 0.8)  # round 7: I set 1.11x Source Serif's, its stem on the 1's at 11 px (I/1 pixel overlap 0.81, Source Serif 0.24)


# Round 12: N and M at the heavy end. Their stems and thick diagonals all ran the full stem, so at 900 the joins at the top left and the
# bottom right were one mass (the largest disc inside N 1.36 of H's, M's 1.40) and the white triangles slots. As in a heavy Source Serif,
# N's stems and M's left stem are the thin strokes and the \\ diagonal carries the weight.
# Round 31: from Regular up, and U's right arm with them. Three full strokes made N and M dark spots in a line of capitals, and nothing in N
# M U was thin: N 92-93-91 units at Regular, 114-147-115 at Bold (Source Serif 4 59-111-58, 70-186-68). Thin keeps its one hairline.
CAP_THIN = [(100, 1.0), (400, 0.66), (700, 0.47), (900, 0.43)]  # the thin stroke over the stem; V's stands at 0.65 / 0.51 / 0.48
N_DIAG = [(100, 0.95), (400, 1.1), (700, 1.05), (900, 0.97)]
M_RIGHT, M_DIAG = [(400, 1.0), (900, 0.9)], [(100, 0.94), (400, 1.04), (700, 1.0), (900, 0.92)]
K_STEM, K_LEG = [(400, 1.0), (900, 0.86)], 0.17  # K's lower white triangle was a chink at 900


def _black(p):
    """0 at Regular, 1 at Black. The engine's p.heavy counts from a 90-unit stem, and this family's Regular is a little over it."""
    return max(0.0, (p.wght - 400) / 500)


def _thinned_stem(g, p, x, side, share):
    """A cap-high stem at a share of its width, its outer edge kept at x (side -1: x is the left edge, 1: the right)."""
    ws = _pw(p.wght, share)
    xc = x - side * p.V * ws / 2
    g.line((xc, 0), (xc, p.cap), ws=ws)


THIN_W = {'N': [(92, 0.9), (158, 0.855), (190, 0.837)], 'Eng': [(92, 0.91), (158, 0.865), (190, 0.846)],
          'U': [(92, 0.9), (158, 0.855), (190, 0.837)], 'M': [(92, 0.95), (158, 0.92), (190, 0.9)]}


def _thin_w(p, name, w):
    """These letters' NARROW: taken off before the drawing. Squeezing the centre lines afterwards moved a thin stem further in than the
    diagonal that ends on its corner, whose tip then stood out. Heavy, their thin strokes leave white to give."""
    return (w - p.V) * _pw(p.V, THIN_W[name]) + p.V


@_hook.override('N')
def _N(g, p, name='N'):
    w = _thin_w(p, name, p.Hw)
    _thinned_stem(g, p, 0, -1, CAP_THIN)
    _thinned_stem(g, p, w, 1, CAP_THIN)
    g.diag(0, p.cap, w, 0, 'l', 'r', ws=_pw(p.wght, N_DIAG))
    g.ht = 'c'


@_hook.override('Eng')
def _Eng(g, p):  # round 16: N, its right stem run on into the hook. Sans's full pen filled it in from 500 up
    _N(g, p, 'Eng')
    ws = _pw(p.wght, CAP_THIN)
    x = _thin_w(p, 'Eng', p.Hw) - p.V * ws / 2
    r = 70 + p.V * 0.3
    y = p.desc * 0.7 + p.H / 2  # the hook's foot
    ry = min(r * 1.1, -y)  # it turns below the line: from above it Black's stem left the diagonal's corner standing out
    hook = g.arc(x - r, y + ry, r, ry, 0, -90) + [L((x - r, y), (x - r - 20, y))]
    g.strokes.pop(1)
    g.stroke([L((x, p.cap), (x, y + ry))] + hook, pen=(p.V * ws, p.H))


@_hook.override('M')
def _M(g, p):
    w = _thin_w(p, 'M', p.Hw * (1.24 + _G.M_BLACK * p.heavy))
    _thinned_stem(g, p, 0, -1, CAP_THIN)
    _thinned_stem(g, p, w, 1, M_RIGHT)
    ws = 0.94 - 0.04 * p.heavy
    wd = _pw(p.wght, M_DIAG)  # the thick one; _thin_slashes sets the other
    g.diag(_G.exact_shift(g, w / 2, -p.cap, wd), p.cap, w / 2, 0, 'l', 'c', ws=wd)
    g.diag(w - _G.exact_shift(g, -w / 2, -p.cap, ws), p.cap, w / 2 + _G._vertex_step(g, w / 2, p.cap, ws), 0, 'r', 'c', ws=ws)
    g.ht = 'c'


@_hook.override('U')
def _U(g, p):  # round 31: a stem and a thin arm on one bowl. Two half bowls, each of its own pen, met in a step under the italic's slanted pen
    w, t = _thin_w(p, 'U', p.Hw), p.V * _pw(p.wght, CAP_THIN)
    ry = min((w - p.V) / 2, p.cap * 0.42) + p.H / 2
    cy = ry - p.ov
    for x, v in ((p.V / 2, p.V), (w - t / 2, t)):
        g.line((x, p.cap), (x, cy), pen=(v, p.H))
    il, ir = (x + d * _hw(g, s, (x, 0), (x, cy)) for s, d in zip(g.strokes, (1, -1)) for x in (s.segs[0][1][0],))  # the white's two sides
    ol, or_ = p.V - il, 2 * (w - t / 2) - ir  # and the ink's
    xm, up = (il + ir) / 2, cy + 20  # the bowl runs up into the stems: no seam
    outer = [L((ol, up), (ol, cy))] + _quarters(p, xm, cy, xm - ol, or_ - xm, ry) + [L((or_, cy), (or_, up)), L((or_, up), (ir, up)), L((ir, up), (ir, cy))]
    inner = [(sg[0],) + tuple(reversed(sg[1:])) for sg in reversed(_quarters(p, xm, cy, xm - il, ir - xm, ry - p.H))]
    g.raw.append(orient(outer + inner + [L((il, cy), (il, up)), L((il, up), (ol, up))], outer=True))
    g.anchors['horn_x'], g.anchors['horn_y'] = w - t * 0.35, p.cap - p.V * 0.3
    g.ht = 'c'


def _quarters(p, xm, cy, left, right, ry):
    """The lower half of an oval whose two quarters differ in width."""
    return arc(xm, cy, left, ry, 180, 270, p.k) + arc(xm, cy, right, ry, 270, 360, p.k)


# Round 14: the 4's bar ended a stub short of its own foot slab (0.63 / 0.20 / 0.14 of the stem past it at 400 / 700 / 900, Source Serif 4
# 1.4 / - / 0.5): Sans places the stem by the width alone and lets a growing stem eat the stub, and the slab then reaches past what is left.
# Here the stub is set in stems: the bar runs out to where the slab ended (the drawing's extremes set the proportional advance, which stays)
# and the stem comes in. A thinner diagonal (Source Serif's is its thin stroke) and at Black a thinner stem give the counter back.
FOUR_STUB = [(24, 1.0), (84, 1.09), (146, 0.6), (194, 0.53)]  # over the stem
FOUR_STEM = 0.1  # share of the stem given up at Black (more, and the foot no longer spans 1.5x the Sans stem: test_figures_serifed)
FOUR_DIAG = ([(24, 0.9), (84, 0.74), (194, 0.6)], [(24, 0.9), (84, 0.64), (194, 0.56)])  # (upright, italic): the slanted triangle runs smaller


@_hook.override('four')
def _four(g, p):
    w, V, H = _G.fw(p), p.V, p.H
    xr = w * (0.79 if p.italic else 0.77) + V / 2  # Sans's stem, its right edge
    ws = 1 - FOUR_STEM * _black(p)
    end = max(w, xr + _sizes(p)[1] * (ITALIC_FOOT if p.italic else 1.0))
    stub = max(w - xr, _pw(V, FOUR_STUB) * V * ws)
    xr = end - stub
    yb = p.cap * (0.23 - 0.05 * p.heavy)
    g.line((xr - V * ws / 2, 0), (xr - V * ws / 2, p.cap), ws=ws)
    g.hbar(0, end, yb)
    wd, rise = _pw(V, FOUR_DIAG[bool(p.italic)]), p.cap - yb - H / 2
    # The diagonal's left corner stays on or outside the stem's: thinner than the stem, it left the stem's corner standing out as a step
    half, exact = g.hw(xr, rise, wd), g.hw(xr, rise, wd, exact=True)
    x0 = min(xr - V * 0.5 * p.heavy, xr - V * ws + half + exact - 1)
    g.diag(x0, p.cap, exact - half, yb + H / 2, 'r', 'l', ws=wd, caps=('h', 'h'))
    g.tab = True
    g.ht = 'c'


EM_STEMS, EM_DIAG = (0.36, 0.14), 0.12  # м takes M's shares: beside the opened M it was the darkest letter in the line
_em_sans = _G.GLYPHS['uni043C'][1]


@_hook.override('uni043C')
def _em(g, p):
    n = len(g.strokes)
    _em_sans(g, p)
    left, right, thick = g.strokes[n:n + 3]
    for s, give, side in ((left, EM_STEMS[0], -1), (right, EM_STEMS[1], 1), (thick, EM_DIAG, 0)):
        k = 1 - give * _black(p)
        if side:  # a stem keeps its outer edge
            s.segs = s.transformed(lambda q, dx=side * s.pen[0] * (1 - k) / 2: (q[0] + dx, q[1])).segs
        s.pen = (s.pen[0] * k, s.pen[1] * k)


@_hook.override('K')
def _K(g, p):
    w = p.Hd * (0.98 + 0.08 * p.heavy)
    _thinned_stem(g, p, 0, -1, K_STEM)
    a0, a1 = g.diag(p.V / 2, p.cap * (0.33 - 0.04 * p.heavy), w, p.cap, 'c', 'r', ws=0.92, caps=('v', 'h'))
    t = 0.38
    j = (a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t)
    g.diag(j[0], j[1], w + 4, 0, 'c', 'r', ws=0.95 - K_LEG * _black(p), caps=('b', 'h'))
    g.ht = 'c'
    g.sb = (1, 0.1 + _G.K_FOOT * p.heavy)


# Round 12: & at Black. Its pen is Sans's, capped by the loop's size, with the serif's thinned hairlines: its ink was 0.49 of its box beside
# E's 0.58 and R's 0.63, and it read a weight lighter. AMP_PEN more stem and AMP_HAIR more hairline at Black, on a wider letter.
AMP_PEN, AMP_HAIR = 0.08, 0.35
# Round 16: the bowl's foot rose past the leg so late at Black that 16-20 units of the leg's left edge showed over the line (54 at Regular), a nick.
# The leg's foot moves AMP_FOOT units out and gives up AMP_FOOT_PEN of its width: 30 or more show. Round 15's trial left spikes at 500-650.
AMP_FOOT, AMP_FOOT_PEN = 38, 0.05
AMP_CUT = 0.1  # share of the bowl's first quarter its short first piece takes
_G.AMP_LOOP, _G.AMP_LOOP_PEN, _G.AMP_WIDE, _G.AMP_LOW = 0.1, -0.01, 0.1, 0.08
_ampersand_sans = _G.GLYPHS['ampersand'][1]


@_hook.override('ampersand')
def _ampersand(g, p):
    q = copy.copy(p)
    q.V, q.H = p.V * (1 + AMP_PEN * _black(p)), p.H * (1 + AMP_HAIR * _black(p))
    n = len(g.strokes)
    _ampersand_sans(g, q)
    for s in g.strokes[n:]:
        s.pen = s.pen or (q.V, q.H)
    leg, bowl = g.strokes[n + 1], g.strokes[n + 2]
    start, (x, y) = leg.segs[0][1:]
    leg.segs = [L(start, (x + AMP_FOOT * _black(p), y))]
    keep = 1 - AMP_FOOT_PEN * _black(p)
    leg.ws, leg.taper = leg.ws * keep, (min(1.0, leg.taper[0] / keep), 1)  # its start stays as wide as the loop's stroke
    _amp_tuck(leg, bowl)


# Round 15: ⌘ and ⚠ are penned with the hairline, which the contrast thins: beside ★ ↗ ↵ ₸ they stayed Light at Black. From
# Regular up they get the hairline back, to Sans's weight at Black.
SIGN_H = [(400, 1.0), (900, 1 / HAIR_K[-1][1])]


def _heavy_sign(name):
    draw = _G.GLYPHS[name][1]

    @_hook.override(name)
    def sign(g, p):
        real = _S.P

        def heavier(*a):
            q = real(*a)
            q.H *= _pw(p.wght, SIGN_H)
            return q

        _S.P = heavier  # these draw at opsz 14 from a P of their own (symbols._one_size)
        try:
            draw(g, p)
        finally:
            _S.P = real


_heavy_sign('uni2318')
_heavy_sign('uni26A0')


DASH_H = [(20, 1.18), (92, 1.25), (200, 1.2)]  # the dashes' and hyphen's height over Sans's: 55 units at Regular against Source Serif's 73 (1.18 until round 29)
UNDERSCORE_H = [(20, 1.2), (92, 1.42), (200, 1.25)]  # round 29: the _ of snake_case was 0.69 of Source Serif's stroke at Regular


def _scaled(name, attr, k):
    """Draw Sans's glyph with one of its master numbers scaled."""
    draw = _G.GLYPHS[name][1]

    @_hook.override(name)
    def scaled(g, p):
        q = copy.copy(p)
        setattr(q, attr, getattr(p, attr) * k(p))
        real, g.p = g.p, q
        try:
            draw(g, q)
        finally:
            g.p = real


for _name in ('hyphen', 'endash', 'emdash'):
    _scaled(_name, 'H', lambda p: _pw(p.V, DASH_H))


@_hook.override('underscore')
def _underscore(g, p):
    g.hbar(0, 500, -120 - p.H, h=p.H * _pw(p.V, UNDERSCORE_H))  # thicker upward: below lies the italic f's tail, in _f
    g.sb = (0, 0)


# Round 23: « » ‹ › carried 1.2-1.4 of Source Serif's ink at every weight: their arms were as wide as the stems
GUIL_PEN = [(24, 0.95), (84, 0.74), (194, 0.76)]
for _name in ('guillemotleft', 'guillemotright', 'guilsinglleft', 'guilsinglright'):
    _scaled(_name, 'V', lambda p: _pw(p.V, GUIL_PEN))

# Round 26's measure, round 27's fix: | [ ] { } ¥ ¢ @ kept the stems' weight, which in a serif no sign has: 1.3-1.4 of Source Serif's stroke at
# Black and 1.1-1.2 at Regular, the darkest marks of `{name}` and `a | b`.
SIGN_PEN = {('bar', 'brokenbar'): [(24, 1.0), (92, 0.87), (190, 0.74)], ('braceleft', 'braceright'): [(24, 1.0), (92, 0.9), (190, 0.76)],
            ('bracketleft', 'bracketright'): [(24, 1.0), (92, 0.93), (190, 0.8)], ('yen',): [(24, 1.0), (92, 1.0), (190, 0.82)],
            ('cent',): [(24, 1.0), (92, 1.0), (190, 0.88)], ('at',): [(24, 1.0), (92, 0.96), (190, 0.84)],
            ('numbersign',): [(24, 1.0), (92, 1.0), (190, 0.9)]}  # its two slits of white closed
for _names, _pen in SIGN_PEN.items():
    for _name in _names:
        _scaled(_name, 'V', lambda p, k=_pen: _pw(p.V, k))

# Round 23: … and · were small at Regular (128 units, Source Serif 143), full at Black
DOT_K = [(24, 1.08), (84, 1.09), (194, 1.02)]
for _name in ('ellipsis', 'periodcentered'):
    _scaled(_name, 'dot', lambda p: _pw(p.V, DOT_K))

# Round 23: Sans trims the full stop at Regular because a square dot reads heavier than a round one. This family's are round, and its . and :
# stood 10 units smaller than the ?'s dot. The tittle, which takes the full stop's size, keeps its own.
TITTLE_TRIM, _G.PERIOD_TRIM = _G.PERIOD_TRIM, 0.0
_dotaccent = _G.GLYPHS['dotaccentcomb'][1]


@_hook.override('dotaccentcomb')
def _tittle(g, p):
    _G.PERIOD_TRIM = TITTLE_TRIM
    try:
        _dotaccent(g, p)
    finally:
        _G.PERIOD_TRIM = 0.0


# Round 23: ~ was thin and flat at every weight, 0.7 of Source Serif's ink
TILDE_PEN, TILDE_WAVE = 1.05, 0.11  # its pen over the other signs'; the wave's height, a share of its width


@_hook.override('asciitilde')
def _tilde(g, p):
    w, cy, t = _math(p)
    _G.tilde(g, w, cy, t * TILDE_PEN, w * TILDE_WAVE, w * (0.01 + 0.06 * p.heavy))  # the heavier ends reach further out: ~a keeps its white
    g.tab = True


# Round 20: the rings' strokes in units over the stem. As shares of Sans's (round 17) they grew with the weight almost as the letters do:
# at Black © ® ° carried 1.33 / 1.68 / 1.50 of Source Serif's ink. A ring gains little: its 66 / 52 / 61 at 900 are 1.2-1.4 of its 400's.
RING_C, RING_R, RING_DEG = [(24, 23), (92, 55), (190, 76)], [(24, 20), (92, 43), (190, 56)], [(24, 24), (92, 46), (190, 60)]  # round 26: Thin's ° was 16
RING_R_SIZE = 0.56  # ®'s ring over ©'s (Sans 0.68; Source Serif 0.58)


def _ring(name, size, pen):
    @_hook.override(name)
    def ring(g, p):
        d, t = (p.cap + 90) * size, _pw(p.V, pen)
        y = (p.cap + 41 if size == 1 else p.cap + 8) - d
        g.oval(0, y, d, y + d, V=t, H=t)
        g.sb = (0.6, 0.6)
        g.ht = 'c'


_ring('ring.circle', 1, RING_C)
_ring('ring.circle.small', RING_R_SIZE, RING_R)


@_hook.override('degree')
def _degree(g, p):
    d = _pw(p.V, [(24, 243), (92, 294), (190, 318)])
    t = _pw(p.V, RING_DEG)
    g.oval(0, p.cap - d, d, p.cap, V=t, H=t)
    g.sb = (0.6, 0.6)
    g.ht = 'c'


# Round 20: ( ) are two curves of their own, thick in the middle and thin at the ends, as a serif's are. Sans's one-width stroke made slabs
# of them from 600 up (1.21 of Source Serif's ink at 900). Tapering that stroke bulged its inner edge into the white.
PAREN_MID = [(24, 0.95), (92, 1.04), (190, 0.9)]  # the middle over the stem
PAREN_END = [(24, 16), (92, 36), (190, 70)]  # the flat ends, units
PAREN_BEND, PAREN_PULL = 0.54, 0.64  # where the ends' tangents meet the upright at the middle (share of half the height); the handles' length


def _paren(name):
    draw = _G.GLYPHS[name][1]

    @_hook.override(name)
    def paren(g, p):
        draw(g, p)
        (left, _, right, _), (y0, y1) = contour_bounds(expand(g.strokes.pop(), p.V, p.H)[0]), _G._bracket_y(p)  # Sans's box: the advance stays
        w = right - left
        cy, h, mid, end = (y0 + y1) / 2, (y1 - y0) / 2, p.V * _pw(p.V, PAREN_MID), _pw(p.V, PAREN_END)

        def side(x0, x):
            """From the end at x0 to the middle at x and on to the other end."""
            bend = lambda d: (x, cy + d * PAREN_BEND * h)  # noqa: E731
            to = lambda a, b: (a[0] + (b[0] - a[0]) * PAREN_PULL, a[1] + (b[1] - a[1]) * PAREN_PULL)  # noqa: E731
            top, foot, m = (x0, y1), (x0, y0), (x, cy)
            return [C(top, to(top, bend(1)), to(m, bend(1)), m), C(m, to(m, bend(-1)), to(foot, bend(-1)), foot)]

        inner = [(sg[0],) + tuple(reversed(sg[1:])) for sg in reversed(side(w, mid))]
        c = [*side(w - end, 0), L((w - end, y0), (w, y0)), *inner, L((w, y1), (w - end, y1))]
        g.raw.append(orient(transform_contour(c, lambda q: (right - q[0] if name == 'parenright' else left + q[0], q[1])), outer=True))


_paren('parenleft')
_paren('parenright')


# Round 20: € is this family's own C with two hairline bars. Sans's evenly penned one was a line drawing beside bold figures (0.72 of Source
# Serif's ink at 900).
EURO_PEN = [(24, 1.0), (92, 1.02), (190, 0.97)]  # its stem over the letters'
EURO_BAR = [(24, 1.0), (92, 0.9), (190, 0.75)]  # its bars over the hairline
EURO_OPEN = 44  # degrees off the horizontal where its C ends
EURO_BEAK, EURO_FOOT = 0.7, 0.24  # how low the top beak hangs and how high the foot's stands, shares of the cap height


@_hook.override('Euro')
def _euro(g, p):
    w, V, H = _G.fw(p), p.V * _pw(p.V, EURO_PEN), p.H
    cx, cy, rx, ry = g.box(w * 0.04, -p.ov, w * 1.12, p.cap + p.ov, V, H)
    g.stroke(g.arc(cx, cy, rx, ry, EURO_OPEN, 360 - EURO_OPEN), caps=('b', 'b'), cut='v', pen=(V, H))
    c, turn = g.strokes[-1], lambda q: (q[0], p.cap - q[1])  # noqa: E731
    tip, run = V * 0.45, V * 0.45 + _sizes(p)[0] * 0.8
    g.raw.append(_vbeak(g, p, c, 0, EURO_BEAK * p.cap, tip, run))
    low, q = SimpleNamespace(strokes=[c.transformed(turn)]), copy.copy(p)
    q.slant = -(p.slant or 0.0)  # turned over, the letter leans the other way
    g.raw.append(orient(transform_contour(_vbeak(low, q, low.strokes[0], 1, (1 - EURO_FOOT) * p.cap, tip, run), turn), outer=True))
    h = p.H * _pw(p.V, EURO_BAR)
    for y, x in ((0.57, 0.72), (0.41, 0.68)):
        g.hbar(-w * 0.1, w * x, p.cap * y - h / 2, h=h)
    g.tab = True
    g.ht = 'c'


# Round 20: Œ's E. The E's left serifs and brackets crossed the O's side and shut four slivers of white between them. This one has none on
# the left; a wedge at the top and foot carries its bars into the O instead. At Thin the O stands well clear: the corners stay open.
OE_FILL = [(100, 0.0), (400, 1.0)]
OE_STEPS = 6  # straight pieces along the O's curve


# ҹ: its bar ran down to the baseline and, from 600 up, stood on the right stem's foot serif. (Thin, Regular, Black)
CHE_BAR_X, CHE_BAR_Y = [(24, -4), (92, -26), (190, -72)], ([(24, 0.12), (92, 0.13), (190, 0.02)], [(24, 0.5), (92, 0.5), (190, 0.46)])


@_hook.override('cyrvbar.che')
def _cyrvbar_che(g, p):
    x, (lo, hi) = _pw(p.V, CHE_BAR_X), (_pw(p.V, t) for t in CHE_BAR_Y)
    g.line((x, p.xh * lo), (x, p.xh * hi), w=p.H * 1.1)
    g.mark = True


@_G.glyph('E.oe')
def _E_oe(g, p):
    _G.GLYPHS['E'][1](g, p)


def _oe_wedges(g, p):
    """The two wedges: flat along the metric line from where the O leaves it, back along the middle of the O's stroke, into the stem. Up to
    Regular they grow out of the O's stroke, so no weight on the way shuts a pocket behind them."""
    o = _G.G(p)
    _G.GLYPHS['O'][1](o, p)
    ring, slant = o.strokes[0], p.slant or 0.0
    drawn = ring.transformed(lambda q: (q[0] + q[1] * slant, q[1]), slant=slant)  # see _drawn_sides
    outer = [(x - y * slant, y) for x, y in (seg_point(sg, n / 48) for sg in expand(drawn, p.V, p.H)[0] for n in range(48))]
    middle = [seg_point(sg, n / 48) for sg in ring.segs for n in range(48)]
    stem = g.anchors['stem_x']
    move = stem + p.V * (0.45 if p.italic else 0.5) - max(x for sg in expand(ring, p.V, p.H)[0] for x, _ in (seg_point(sg, n / 48) for n in range(48)))  # as build.py sets the two
    edge, k = stem - p.V / 2 - move, _pw(p.wght, OE_FILL)
    out = []
    for d, line in ((1, p.cap), (-1, 0)):
        tip = min(edge, max(x for x, y in outer if d * (y - line) >= 0))
        half = sorted(q for q in middle if d * (q[1] - p.cap / 2) > 0 and q[0] > 0)
        near = lambda x, half=half: min(range(len(half)), key=lambda i: abs(half[i][0] - x))  # noqa: E731
        i, j = near(edge), near(tip)
        low = [half[round(i + (j - i) * n / OE_STEPS)] for n in range(OE_STEPS + 1)]
        low.insert(0, (edge + p.V / 2, low[0][1]))
        # its outer side starts inside the O's stroke at Thin
        pts = [(x, y + d * p.H / 4 + (line - y - d * p.H / 4) * k) for x, y in low] + low[::-1]
        out.append(_polygon([(x + move, y) for x, y in pts]))
    return out


def _split(seg, t):
    """The part of a cubic from t to its end."""
    a, b, c, d = seg[1:]
    mix = lambda u, v: (u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t)  # noqa: E731
    ab, bc, cd = mix(a, b), mix(b, c), mix(c, d)
    abc, bcd = mix(ab, bc), mix(bc, cd)
    return ('C', mix(abc, bcd), bcd, cd, d)


def _amp_tuck(leg, bowl):
    """The lower bowl's end made a ledge under the top loop at 100-650. Its lower corner sits on the leg's middle line now, buried at every
    weight. That lies past the bowl's top, so the first piece goes and the second is cut in two: the masters keep their points."""
    (x0, y0), (x1, y1) = leg.segs[0][1:]
    h = bowl.pen[1] * bowl.taper[0] / 2
    past = lambda q: q[0] <= x0 + (x1 - x0) * (q[1] - h - y0) / (y1 - y0)  # noqa: E731
    if past(bowl.segs[0][1]):
        return
    seg = bowl.segs[1]
    t = next(n / 100 for n in range(100) if past(seg_point(seg, n / 100)))
    rest = _split(seg, t)
    back = _split(('C', *reversed(rest[1:])), 1 - AMP_CUT)
    bowl.segs[:2] = [('C', *reversed(back[1:])), _split(rest, AMP_CUT)]


# Round 6: C G c top terminals. The Sans C ran on to where its stroke falls near vertical and was cut flat ('h'); the serif pass hung a
# thin barb under that flat face, so the top read as a claw curling into the counter. Source Serif's (and Merriweather's) C stops
# while the stroke still runs out to the right and drops a heavy beak with a vertical outer face. Here: the arm stops VBEAK_OPEN
# degrees earlier, and _vbeak hangs a bracketed wedge from the end face, its outer side vertical, its tip at VBEAK_TIP of the height.
VBEAK = {'C': 0.64, 'G': 0.66, 'c': 0.62}  # the beak tip's height, as a share of cap height (C G) or x-height (c)
VBEAK_OPEN = 16  # degrees the top arm stops short of the Sans terminal
VBEAK_TIP = 0.5  # the beak tip's width over the stem
VBEAK_FOOT = 0.3  # C's lower end: a short upward spur (Merriweather's, Source Serif's hint of one), its rise over the top beak's drop


@_hook.override('C')
def _C(g, p):
    w = p.Hd * (1.12 + (0.07 + _G.C_BLACK) * p.heavy)
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.cap + p.ov)
    a0 = 22 + p.ap - _G.TERM_RUN * p.heavy + VBEAK_OPEN
    g.stroke(g.arc(cx, cy, rx, ry, a0, 270) + g.arc(cx, cy, rx, ry, 270, 338 - p.ap + _G.TERM_RUN * p.heavy, p.k), caps=('b', 'b'), cut='v')
    g.ht = 'c'
    g.sb = (0.62, 0.45)


@_hook.override('G')
def _Gcap(g, p):
    w = p.Hd * (1.12 + _G.G_BLACK * p.heavy)
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.cap + p.ov)
    k = p.k + _G.G_SPUR * p.heavy
    g.stroke(g.arc(cx, cy, rx, ry, 22 + p.ap + VBEAK_OPEN, 270) + g.arc(cx, cy, rx, ry, 270, 360, k=k), caps=('b', 'h'), cut='v')
    g.hbar(cx + rx * 0.08, cx + rx, cy - p.H, w=p.H)
    g.ht = 'c'
    g.sb = (0.62, 0.8)


@_hook.override('c')
def _clow(g, p):
    w = p.nw * (1.04 - 0.02 * p.heavy)
    cx, cy, rx, ry = g.box(0, -p.ov, w, p.xh + p.ov)
    g.stroke(g.arc(cx, cy, rx, ry, 30 + p.ap - _G.C_RUN * p.heavy + VBEAK_OPEN, 330 - p.ap + _G.C_RUN * p.heavy), caps=('b', 'b'), cut='t', tilt=_G.C_TILT, turn=p.face)
    g.sb = (0.62, 0.42)


# Round 17: the upright S s had no serifs at all: their ends taper by a hair (TERM_THIN), which _terminals took for a join. They take C's
# beaks, top and foot alike. (tip height of the top beak, share of cap or x-height; degrees both arcs stop short of the Sans terminals)
S_BEAK = {'S': ([(24, 0.7), (84, 0.72), (194, 0.73)], 24), 's': ([(24, 0.7), (84, 0.71), (194, 0.74)], 20)}


S_SIDE = {'S': [(24, 6), (92, 5.5), (194, 2)], 's': [(24, 5), (92, 5), (194, 0)]}  # what the shorter ends gave up of the ink, back as white


def _short_ends(name):
    draw = _G.GLYPHS[name][1]

    @_hook.override(name)
    def _short(g, p):
        draw(g, p)
        if p.italic:
            return
        for s, end in ((g.strokes[0], 0), (g.strokes[2], 1)):
            s.segs = _cut_back(s.segs, end, S_BEAK[name][1] / 90)
            s.taper, s.cut = (1.0, 1.0), 'n'  # the beak covers the end: a turned cut only moved its corners
        g.sb = tuple(v + _pw(p.V, S_SIDE[name]) / (p.Sc if name == 'S' else p.S) for v in g.sb)


def _cut_back(segs, end, share):
    """An arc's end quarter shortened by a share of itself."""
    segs = list(segs)
    if end == 0:
        segs[0] = _split(segs[0], share)
    else:
        _, *q = _split(('C', *segs[-1][:0:-1]), share)
        segs[-1] = ('C', *reversed(q))
    return segs


for _name in S_BEAK:
    _short_ends(_name)


_y_sans = _G.GLYPHS['y'][1]


@_hook.override('dotlessj')
def _dotlessj(g, p):
    """Round 17: the Sans's tail ended in a short straight cut, 12 units long, that no ball can hang from. A longer sweep, as Source Serif's."""
    x, rx, ry = 0, _pw(p.V, J_TAIL[0]), _pw(p.V, J_TAIL[1])
    cy = p.desc + p.H / 2 + ry
    g.stroke([L((x, p.xh), (x, cy))] + g.arc(x - rx, cy, rx, ry, 0, -90))
    g.sb = (0, 1)  # the left one: _seat_j
    g.anchors['top_x'] = x


@_hook.override('y')
def _y(g, p):
    """Round 17: the tail ends under the left arm at every weight, as the italic's: the upright Regular's stopped half way, and a ball there closed on the stroke."""
    _y_sans(g, p)
    s = next(s for s in g.strokes if len(s.segs) == 2)
    _, q, c1, c2, e = s.segs[1]
    x = p.dnw * 1.1 * Y_TAIL
    k = math.hypot(q[0] - x, q[1] - e[1]) / math.hypot(q[0] - e[0], q[1] - e[1])
    s.segs[1] = ('C', q, (q[0] + (c1[0] - q[0]) * k, q[1] + (c1[1] - q[1]) * k), (x + (c2[0] - e[0]) * k, e[1]), (x, e[1]))
    g.sb = (g.sb[0] + (3 if p.italic else 4 * p.heavy) / p.S, g.sb[1])  # the ink it lost on the left: the advance holds


Y_TAIL = 0.13  # where it ends, a share of the letter's width: any further left it met the ogonek of ą at Black


J_TAIL = [(24, 122), (84, 150), (194, 184)], [(24, 125), (84, 145), (194, 155)]  # from the stem's middle to the end; its height
J_SEAT = [(24, 18), (84, 21), (194, 26)]  # units its stem stands further right than the Sans's: the head serif starts where i's does


def _seat_j(g, p):
    """The tail hangs out under the letter before, as Source Serif's: the stem, not the ball, keeps its distance (and the advance its width)."""
    left = min(q[0] for c in g.raw for sg in c for q in sg[1:])
    stem = 82 + p.V * 0.3 + (0.5 + (0.04 + 0.55 * p.heavy if p.italic else 0)) * p.S + _pw(p.V, J_SEAT)
    g.sb = (stem + left - g.anchors['top_x']) / p.S, g.sb[1]


_kern.CHAR_GLYPH.update({'\\': 'backslash', '_': 'underscore', '|': 'bar', '‚': 'quotesinglbase', '„': 'quotedblbase'})  # the engine's table has no names for them
# Round 30: the quotes stand nearer, and ï's dots, wider than their advance, met the ones the engine's rule leaves out (Swedish opens with ”,
# Latvian closes with “)
_kern.YI_SIBLING[2:4] = [('ï', '?)]!”’“‘'), ('“”(’‘\'', 'ï'), ('îĩīĭ', '“‘')]
_pair_fixes = _kern.pair_fixes


def _more_for_question(o, have):
    """Round 31: the ?'s ball stands out further in Bold headlines than the engine reckons from Black's corners: ї? kept 11 units there, not 12."""
    wide = {(o.cmap[ord(a)], o.cmap[ord('?')]) for a in 'їï'} if o.p.italic and o.p.wght > 400 else ()
    return [(a, b, v + 3 * ((a, b) in wide)) for a, b, v in _pair_fixes(o, have)]


_kern.pair_fixes = _more_for_question

# The ball meets what reaches as low before it. (Thin, Regular, Black), units; the pairs inside words that the advance already clears stay out.
# Round 23: \j _j |j (C:\jobs, user_json, | jq) and the italic's \f _f, whose f hangs below the line too
# Round 30: . and , go under a closing quote (and a quote over them; “ closes in German and Czech), ’ closes on s, ‚ „ go under T V W Y.
# One value at every weight, so one class.
QUOTE_KERN = {**{a + b: (-85,) * 3 for q in '’”“' for low in ',.' for a, b in ((low, q), (q, low))}, '’s': (-35,) * 3,
              **{q + c: (-85,) * 3 for q in '‚„' for c in 'TVWY'}}
KERN_OVERRIDES = {
    'upright': {**QUOTE_KERN,
                '(j': (0, 30, 52), '{j': (0, 20, 38), 'qj': (0, 20, 72), 'jj': (0, 0, 22),
                '\\j': (0, 60, 88), '_j': (0, 80, 95), '|j': (0, 14, 28)},
    'italic': {**QUOTE_KERN,
               '(j': (0, 10, 18), '{j': (0, 8, 24), 'qj': (0, 12, 54), 'jj': (0, 0, 6),
               '\\j': (0, 36, 54), '_j': (0, 64, 68), '|j': (0, 6, 30), '\\f': (0, 0, 28), '_f': (0, 16, 38)},
}


def _hw(g, s, a, b, end=None):
    """Horizontal half-width of a straight stroke as it will be drawn: the italic slants the skeleton before the pen expands it, and the
    serifs (raw contours) are only sheared, so a wall measured on the upright's stroke stood up to 6 units off the italic's."""
    slant = g.p.slant or 0.0
    dx, dy = a[0] - b[0], a[1] - b[1]
    t = norm((dx + dy * slant, dy))
    V, H = s.pen or (g.p.V, g.p.H)
    w = pen_thickness(t, V, H, slant) * s.ws if s.w is None else s.w
    return w / 2 / max(abs(t[1]), 0.2) * (s.taper[end] if end is not None else 1.0)


def _drawn_sides(s, p):
    """An open stroke's two sides as drawn: the italic's are measured on the slanted stroke and sheared back (see _hw)."""
    if not p.slant:
        return _open_sides(s, p.V, p.H)
    t = s.transformed(lambda q: (q[0] + q[1] * p.slant, q[1]), slant=p.slant)
    back = lambda sg: (sg[0],) + tuple((q[0] - q[1] * p.slant, q[1]) for q in sg[1:])  # noqa: E731
    return tuple([back(sg) for sg in side] for side in _open_sides(t, p.V, p.H))


def _side_pts(side, end, n=24):
    """Points along an open side, starting at the given end (0: the stroke's start, 1: its end)."""
    segs = side if end == 0 else [(sg[0],) + tuple(reversed(sg[1:])) for sg in reversed(side)]
    return [seg_point(sg, i / n) for sg in segs for i in range(n)]


# Round 6: a double-storey g. The Sans's single-storey g with a slab under its stem was the loudest sans tell in running text (critique,
# "agree", "legible"). Source Serif's: a small upper bowl, an ear flagged out to the right at the x-height, a short link, and a wide
# lower loop below the baseline whose top is a hairline near the baseline.
G2 = dict(bowl=(0.04, 0.74, 0.34), loop=(0.0, 0.94, 0.1), ear=(0.6, 1.0), link=0.3)  # x shares of w, y shares of the x-height


# Round 7: skeleton width factors (stroke weights kept) for the letters that set furthest past Source Serif 4 at 400 (advance
# ratio before: B 1.15 P 1.17 U 1.16 N 1.15 S 1.13 D 1.09 E F 1.07 H 1.08 M 1.09 J 1.79). Sans's wide, even capitals
# under serifs read as a slab face; a book serif's P B S are narrow. Kept a few percent wide of Source Serif: Cascivo's own build.
NARROW = {'E.oe': 0.92, 'B': 0.86, 'P': 0.84, 'S': 0.88, 'D': 0.93, 'E': 0.92, 'F': 0.92, 'H': 0.95, 'R': 0.95,
          'C': 0.95, 'K': 0.96, 'J': 0.8}
# Weight-dependent factors (keyed by the stem, so each master gets its own and the outlines stay compatible): Sans's t is a
# step wider at Regular than at its neighbours (349 / 411 / 407 at 300 / 400 / 500, score's wstep row).
# Round 8: Thin t and f still set narrow (t 333 / 398 / 391 at 100 / 400 / 900, f 275 / 369 / 449; Source Serif's t 357-389,
# f 358-387, near flat), so the advance jumped at 300 -> 400 (wstep). Thin wider, Regular's t a little narrower.
NARROW_W = {'t': [(22, 1.3), (92, 0.84), (190, 0.97)], 'f': [(22, 1.25), (92, 1.0), (190, 1.0)]}
ITALIC_FOOT = 0.8  # italic lowercase exit flick's reach over the upright serif's
# Round 9: italic lowercase head serifs on the upright's reach. Full slabs crowded the x-height at Bold and Black (un 73 units apart at
# 900, opsz 48; Source Serif 4 Italic 114, whose heads are short entry wedges). The stems give up only part of it (head_back in glyph).
ITALIC_HEAD = 0.7
HEAD_BACK = 0.5  # share of the shortened reach the left sidebearing takes back: all of it (un 94 at 900) cost small sizes 7.71 -> 7.31
# italic n counter on Sans italic's (round 7: 0.93, the serifed italic set 1.1x Source Serif 4 Italic at 400). Round 9: a sentence
# still set 1.09x / 1.06x Source Serif 4 Italic's at 300 / 400 (n counter 269 / 219 against 231 / 198); Bold and Black, lighter
# with ITALIC_STEM_K and ITALIC_HEAD, open a little (n counter 130 / 116 against 142 / 120)
ITALIC_CN = [(24, 0.84), (84, 0.88), (146, 1.03), (194, 0.99)]
# Round 9: italic stems on the upright's. Source Serif 4 Italic's n stem is 49 / 84 / 156 / 184 at 300 / 400 / 700 / 900, ours stood
# 55 / 93 / 171 / 193 (the upright's): at text sizes the italic read a grade darker than the roman beside it, the reverse of a book
# serif, whose italic is lighter and narrower
ITALIC_STEM_K = [(24, 0.9), (84, 0.91), (146, 0.92), (194, 0.96)]
FIG_K = 0.93  # tabular figure advance on Sans's (round 7: figures set 1.09-1.12x Source Serif 4's)
FIGS = {'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'}


@_hook.override('g')
def _g2(g, p):
    w = p.nw * 1.0
    V, H = p.V, p.H
    bx0, bx1, by0 = G2['bowl']
    lx0, lx1, ly1 = G2['loop']
    g.oval(bx0 * w, by0 * p.xh, bx1 * w, p.xh + p.ov, V=V * 0.92)
    g.oval(lx0 * w, p.desc - p.ov, lx1 * w, ly1 * p.xh + H, V=V * 0.85)
    # the link: from the bowl's foot down and left, a hairline swelling a little, then along the loop's top. It ends on the loop's
    # centre line, tangent to it and as thick as it: a flat end above the loop stood out as a prong
    lk = G2['link'] * w
    cx, rx = (lx0 + lx1) * w / 2, (lx1 - lx0) * w / 2 - V * 0.85 / 2
    top, ry = ly1 * p.xh + H, (ly1 * p.xh + H - p.desc + p.ov - H) / 2
    sweep = 1 - min(1.0, _black(p) / 0.6)  # from Bold the bowl sits on the loop: the link drops straight in, a sweep would spur out
    u = max(-0.7, (lk - V * 0.5 * sweep - cx) / rx)
    xe = cx + u * rx
    ye = top - H / 2 - ry * (1 - (1 - u * u) ** 0.5)
    slope = -ry * u / rx / (1 - u * u) ** 0.5
    run = w * 0.1 * sweep
    g.stroke([C((lk + V * 0.4, by0 * p.xh + H * (0.5 + 0.3 * sweep)), (lk - V * 0.1, by0 * p.xh - H), (xe + run, ye + slope * run + H * 0.4), (xe, ye))],
             w=H * 1.5, taper=(1, 1 / 1.5), caps=('b', 'b'))
    ex0, ex1 = G2['ear']
    # the bar's top left corner stays inside the bowl: at ex0 it stood out above the bowl's shoulder, a nub
    rise = (p.xh - (by0 * p.xh + p.xh + p.ov) / 2) / ((p.xh + p.ov - by0 * p.xh) / 2)
    ex0 = min(ex0 * w, (bx0 + bx1) / 2 * w + (bx1 - bx0) / 2 * w * max(0.0, 1 - rise * rise) ** 0.5 - 6)
    g.hbar(ex0, ex1 * w, p.xh - H * 1.25, h=H * 1.25)
    # the ear's side keeps the room the arm serif it once carried took (glyph, SPUR_SB): a flag needs it, and the advance stays
    outer = _sizes(p)[0]
    g.sb = (0.62, 0.45 + SPUR_SB * (p.V * SPUR_TIP + outer * SPUR_BASE) / p.S)


SINK = 5  # units a beak's bracket ends inside the stroke


@_hook.override('uni044F')
def _ya(g, p):
    """я: the engine's is a small-cap R turned round. Its bowl's pen was wider than the bowl's own radius at Black, so the inner edge folded
    and split the counter in two from 800. A lighter pen in the bowl and a little more width keep one open counter."""
    w = p.nw * (1.0 + YA_WIDER * p.heavy)
    V, H = p.V * (1 - YA_LIGHT * p.heavy), p.H * (1 - 0.25 * p.heavy)
    g.vstem(w - p.V, 0, p.xh)
    ytop, ybot = p.xh - H / 2, p.xh * (0.46 - 0.05 * p.heavy) + H / 2
    ry = (ytop - ybot) / 2
    cx = V / 2 + max(ry * 1.05, V * 0.62)
    xs = w - p.V / 2
    g.stroke([L((xs, ytop), (cx, ytop))] + g.arc(cx, (ytop + ybot) / 2, cx - V / 2, ry, 90, 270) + [L((cx, ybot), (xs, ybot))], pen=(V, H))
    g.diag(cx + V * 0.1, ybot, 0, 0, 'c', 'l', ws=0.95, caps=('b', 'h'))
    g.ht = 'x'
    g.sb = (0.12, 1)


YA_WIDER, YA_LIGHT = 0.12, 0.3


# з at Black: the Sans pen under this contrast left its counters 0.6 of the 3's. Regular is unchanged.
ZE_LIGHT, ZE_FLAT, ZE_WIDER = 0.2, 0.2, 0.04  # off the bowls' sides, off the bars, onto the width
_ze_sans = _G.GLYPHS['uni0437'][1]


@_hook.override('uni0437')
def _ze(g, p):
    q = copy.copy(p)
    q.V, q.H = p.V * (1 - ZE_LIGHT * _black(p)), p.H * (1 - ZE_FLAT * _black(p))
    q.cn = p.nw * (1 + ZE_WIDER * _black(p)) - 2 * q.V  # nw is cn + 2V: the lighter pen must not narrow the letter
    g.p = q
    _ze_sans(g, q)
    g.p = p
    for s in g.strokes:
        s.pen = s.pen or (q.V, q.H)


def _vbeak(g, p, s, end, tip_y, wt, run, rise=None):
    """A beak on a curved terminal: from the end face's outer corner a vertical outer side runs to tip_y, a tip wt wide, then a
    concave bracket back into the stroke's inner side, which it meets run units in from the face (x). The outer side being
    vertical is what makes it a beak, not a barb: the engine's face is square to the stroke at light weights and a long
    diagonal at Black, and the wedge covers the corner between that face and the vertical."""
    left, right = _drawn_sides(s, p)
    f1, f2 = (left[0][1], right[0][1]) if end == 0 else (left[-1][-1], right[-1][-1])
    xs = [q[0] for o in g.strokes for sg in o.segs for q in sg[1:]]
    ys = [q[1] for o in g.strokes for sg in o.segs for q in sg[1:]]
    mx, my = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    d2 = lambda q: (q[0] - mx) ** 2 + (q[1] - my) ** 2
    (o, i, inn_side) = (f1, f2, right) if d2(f1) > d2(f2) else (f2, f1, left)
    xo, yo = max(f1[0], f2[0]), o[1]
    if rise is not None:  # a spur standing rise units off the outer corner instead of reaching a set height
        tip_y = yo + rise
    dy = 1 if tip_y > yo else -1
    tip_y = dy * max(dy * tip_y, dy * i[1] + 0.3 * wt)  # the tip clears the face's inner corner: else that corner pokes out
    tx = min(xo - wt, i[0] - 0.1 * wt)  # the bracket starts left of the inner corner, so the corner stays inside the beak
    pts = _side_pts(inn_side, end)
    # J: run units in from the face, but short of the inner side's extreme (c's narrow counter: past it the bracket crossed
    # the closing edge and the wedge's winding cut a hole)
    peak = next((n - 4 for n in range(1, len(pts)) if dy * (pts[n][1] - pts[n - 1][1]) > 0), len(pts) - 1)
    k = min(peak, next((n for n, q in enumerate(pts) if q[0] <= tx - run + wt), len(pts) - 1))
    j, jb = pts[k], pts[max(k - 1, 0)]
    tn = ((jb[0] - j[0]) ** 2 + (jb[1] - j[1]) ** 2) ** 0.5 or 1.0
    span = ((j[0] - tx) ** 2 + (j[1] - tip_y) ** 2) ** 0.5
    # The bracket ends SINK units inside the ink, not on the stroke's edge: between masters an end on the edge drifts a unit or two off
    # it, and the bracket, tangent there, left a hairline sliver of white (C G c at 100-700)
    nx, ny = (jb[1] - j[1]) / tn, -(jb[0] - j[0]) / tn
    if (i[0] - o[0]) * nx + (i[1] - o[1]) * ny > 0:
        nx, ny = -nx, -ny
    j, jb = (j[0] + nx * SINK, j[1] + ny * SINK), (jb[0] + nx * SINK, jb[1] + ny * SINK)
    c2 = (j[0] + (jb[0] - j[0]) / tn * span * 0.4, j[1] + (jb[1] - j[1]) / tn * span * 0.4)  # leaves the inner side along it: no kink
    seg = s.segs[0] if end == 0 else s.segs[-1]
    _, (ux, uy) = _tangent(seg, end)
    m = ((f1[0] + f2[0]) / 2 - ux * p.H * 0.6, (f1[1] + f2[1]) / 2 - uy * p.H * 0.6)  # closes through the stroke, not along its face
    # Round 15: and closes back along the stroke's middle. The straight chord to m passed outside a thin curved stroke: a slit at 100
    h, hb = pts[k // 2], pts[max(k // 2 - 1, 0)]
    hl = ((hb[0] - h[0]) ** 2 + (hb[1] - h[1]) ** 2) ** 0.5 or 1.0
    ux_, uy_ = (hb[1] - h[1]) / hl, -(hb[0] - h[0]) / hl
    if (i[0] - o[0]) * ux_ + (i[1] - o[1]) * uy_ > 0:
        ux_, uy_ = -ux_, -uy_
    core = (h[0] + ux_ * p.H * 0.75, h[1] + uy_ * p.H * 0.75)
    c = [L((xo, yo), (xo, tip_y)), L((xo, tip_y), (tx, tip_y)),
         C((tx, tip_y), (tx, tip_y - dy * 0.5 * abs(j[1] - tip_y)), c2, j),
         L(j, core), L(core, m), L(m, (xo, yo))]
    return orient(c, outer=True)


def _s_beak(g, p, name, i, end, reach):
    """S's beak is C's; the lower one the same drawn on the letter turned half round."""
    h = p.cap if name == 'S' else p.xh
    tip, wt = _pw(p.V, S_BEAK[name][0]) * h, p.V * VBEAK_TIP
    turn = lambda q: (-q[0], h - q[1])  # noqa: E731
    if end == 0:
        return _vbeak(g, p, g.strokes[i], end, tip, wt, wt + reach * BRACKET)
    r = SimpleNamespace(strokes=[s.transformed(turn) for s in g.strokes])
    return transform_contour(_vbeak(r, p, r.strokes[i], end, tip, wt, wt + reach * BRACKET), turn)


def _sizes(p):
    """(outer reach, inner reach, slab, bracket height factor). Outer serifs set the advance, so their reach keeps the
    v1 slope change at Regular (0.19 / stem unit; a sharper bend shows as an advance kink at 400, score's wstep row).
    Inner serifs share a counter (Black's n counter is 145): capped so two leave it about 30."""
    # Round 4: Thin's slab floor 12 -> 16 (its arm wedges 14): on a 24-unit stem the old serifs faded and Thin read as a sans. The
    # reach stays: a longer one at Thin moved the advances' bend off Regular (wstep row at 400)
    outer = _pw(p.V, [(20, 43), (84, 62), (194, 74)])
    inner = min(outer, _pw(p.V, [(20, 43), (84, 62), (194, 57)]))
    return outer, inner, max(16.0, p.H * SLAB), BRACKET


def _half(s, p):
    if s.w is not None:
        return s.w / 2
    v = s.pen[0] if s.pen else p.V
    return v * s.ws / 2


def _is_dot(s):
    """The engine draws a dot (period, colon, i's tittle, the foot of ! and ?) as one short vertical stroke as wide as it is
    tall (Glyph.dot): from the baseline it read as a stem foot and took a slab and brackets."""
    if s.w is None or len(s.segs) != 1 or s.segs[0][0] != 'L':
        return False
    (x0, y0), (x1, y1) = s.segs[0][1], s.segs[0][2]
    return abs(x0 - x1) < 0.5 and abs(y1 - y0) <= s.w * 1.05 + 1


def _char(name):
    base = name.split('.')[0]
    return 'j' if base == 'dotlessj' else toUnicode(base)  # the AGL has a private-use code for it: not a letter, so it went bare


def _serifed(name):
    """Letters and digits only: a straight quote, | ¦ ¶ or the stem of ! is a vertical stroke on a metric too, and a slab
    there reads as a misdrawn letter."""
    u = _char(name)
    return len(u) == 1 and unicodedata.category(u)[0] in 'LN'


def _ends(g, p):
    """(stroke, end, kind) for every straight vertical open-stroke end lying on a vertical metric."""
    tol = 3.0
    lines = {'base': 0, 'desc': p.desc, 'xh': p.xh, 'cap': p.cap, 'asc': p.asc}
    out = []
    for i, s in enumerate(g.strokes):
        if s.closed or not s.segs or _is_dot(s):
            continue
        for end, seg in ((0, s.segs[0]), (1, s.segs[-1])):
            if seg[0] != 'L' or (s.taper[end] != 1.0):
                continue
            a, b = (seg[1], seg[2]) if end == 1 else (seg[2], seg[1])  # a: the other end, b: this end
            if abs(a[0] - b[0]) > 0.5 or abs(a[1] - b[1]) < 40:
                continue
            for kind, y in lines.items():
                if abs(b[1] - y) <= tol:
                    up = a[1] > b[1]  # stroke rises from this end: a foot
                    if up == (kind in ('base', 'desc')):
                        out.append((i, end, kind))
                    break
    return out


def _blocked(g, p, i, cx, hw, Y, d, side, reach, depth):
    """True when another stroke already covers the serif zone on that side (a bar or bowl leaving the stem)."""
    x0, x1 = (cx + hw, cx + hw + reach) if side > 0 else (cx - hw - reach, cx - hw)
    pad = max(p.H, p.bar) * 0.6 + 2
    ya, yb = sorted((Y - d * pad, Y + d * (depth + pad)))
    for j, s in enumerate(g.strokes):
        if j == i:
            continue
        for seg in s.segs:
            for k in range(11):
                q = seg_point(seg, k / 10) if seg[0] != 'L' else (seg[1][0] + (seg[2][0] - seg[1][0]) * k / 10, seg[1][1] + (seg[2][1] - seg[1][1]) * k / 10)
                if x0 - 1 <= q[0] <= x1 + 1 and ya <= q[1] <= yb:
                    return True
    return False


# Round 4: diagonals and arms. v1-3 serifed only vertical stems, so at 400 a headline (v w y, A V W) read as a sans with feet.
DIAG_OUTER, DIAG_INNER = 0.9, 0.7  # a diagonal's slab reach over a stem's: the outer side longer, as Source Serif's V and v
# Round 14: an inner wall leans out under its own slab, so a flat reach showed 8-15 units of X's and Y's at Black (V 35, upright): a nick,
# not a serif. A capital's inner reach is at least the lean over the slab's depth plus this share of the outer reach.
DIAG_LEDGE = 0.5
DIAG_TAKE = 0.75  # share of the outer slabs' added width a diagonal letter's skeleton gives back: the serifs reach out,
# the strokes stand steeper inside them (Source Serif's A V are 712 / 709 at 400; unsqueezed they set 771 / 754)
DIAG_LEAN = 0.35  # the obtuse side's bracket height over the acute side's: the stroke already leans out over it
SPUR_LEN = 1.25  # an arm serif's length past the bar, over the stem serif's reach (Source Serif E: ~80 units at Regular)
SPUR_TIP, SPUR_BASE = 0.42, 0.55
SPUR_SB = 0.25  # share of the spur's base width its side's sidebearing gains (split over the glyph's spurs)  # its width at the tip (x stem) and the extra at the bar (x reach): a bracketed wedge


def _metric(p, y, tol=3.0):
    for kind, v in (('base', 0), ('desc', p.desc), ('xh', p.xh), ('cap', p.cap), ('asc', p.asc)):
        if abs(y - v) <= tol:
            return kind
    return None


def _diag_ends(g, p):
    """(stroke, end, kind, side of the glyph) for every free straight diagonal end cut along a metric line: v w y x tops,
    A K X feet. An end another stroke also ends beside (V's foot, A's apex, M and N's corners) is a vertex, not a terminal."""
    ends = [(i, e, (s.segs[0][1] if e == 0 else s.segs[-1][-1])) for i, s in enumerate(g.strokes)
            if not s.closed and s.segs and not _is_dot(s) for e in (0, 1)]
    xs = [q[0] for s in g.strokes for seg in s.segs for q in seg[1:]]
    mid = (min(xs) + max(xs)) / 2 if xs else 0
    out = []
    for i, end, b in ends:
        s = g.strokes[i]
        seg = s.segs[0] if end == 0 else s.segs[-1]
        if seg[0] != 'L' or s.caps[end] != 'h' or s.taper[end] != 1.0:
            continue
        a = seg[2] if end == 0 else seg[1]
        if abs(a[0] - b[0]) <= 0.5 or abs(a[1] - b[1]) < 40:
            continue
        kind = _metric(p, b[1])
        if kind is None or (a[1] > b[1]) != (kind in ('base', 'desc')):
            continue
        if any(j != i and abs(q[1] - b[1]) < 6 and abs(q[0] - b[0]) < 1.6 * p.V for j, _, q in ends):
            continue
        out.append((i, end, kind, -1 if b[0] < mid else 1))
    return out


def _top(g):
    ys = [q[1] for o in g.strokes for seg in o.segs for q in seg[1:]] + [q[1] for c in g.raw for seg in c for q in seg[1:]]
    return max(ys, default=0)


def _arm_ends(g, p):
    """(stroke, end, d) for every free end of a straight horizontal bar on the cap height, x-height or baseline (E F L T Z z, Cyrillic
    Г Т Е): d = -1, the spur hangs down from a top arm; +1, it stands up from a foot."""
    out = []
    for i, s in enumerate(g.strokes):
        if s.closed or len(s.segs) != 1 or s.segs[0][0] != 'L' or _is_dot(s):
            continue
        (x0, y0), (x1, y1) = s.segs[0][1], s.segs[0][2]
        if abs(y0 - y1) > 0.5 or abs(x1 - x0) < p.V:
            continue
        h = s.w if s.w is not None else (s.pen[1] if s.pen else p.H)
        top = _metric(p, y0 + h / 2, 4)
        if top == 'cap' or (top == 'xh' and _top(g) < p.xh + 5):
            d = -1  # an x-height bar takes one only as z's top: t's and f's crossbars are not arms
        elif _metric(p, y0 - h / 2, 4) == 'base':
            d = 1
        else:
            continue
        for end, (xe, ye) in ((0, (x0, y0)), (1, (x1, y1))):
            busy = False
            for j, o in enumerate(g.strokes):
                if j == i:
                    continue
                for seg in o.segs:
                    for k in range(11):
                        q = seg_point(seg, k / 10) if seg[0] != 'L' else (seg[1][0] + (seg[2][0] - seg[1][0]) * k / 10, seg[1][1] + (seg[2][1] - seg[1][1]) * k / 10)
                        if abs(q[0] - xe) < p.V * 1.1 and abs(q[1] - ye) < p.V * 1.1:
                            busy = True
            if not busy:
                out.append((i, end, d, 1 if xe > min(x0, x1) else -1, h))
    return out


def _squeeze(g, f, xc):
    """Scale a glyph's skeleton horizontally about xc (strokes and x anchors; the pen, so the stroke weights, unchanged)."""
    X = lambda x: xc + (x - xc) * f  # noqa: E731
    for s in g.strokes:
        s.segs = [(seg[0],) + tuple((X(q[0]), q[1]) for q in seg[1:]) for seg in s.segs]
    for k, v in list(g.anchors.items()):
        if isinstance(v, (int, float)) and k.endswith('_x'):
            g.anchors[k] = X(v)
        elif isinstance(v, tuple) and len(v) == 2:
            g.anchors[k] = (X(v[0]), v[1])


# Round 4: curved terminals. Sans ends C G S c s on a near-horizontal cut and a r f on a plain stroke end; Source Serif barbs the
# first (a vertical serif along the outer side) and balls the second.
BEAK_TOP = {'S', 's', 'uni0421', 'uni0441', 'uni0404', 'uni0454'}
BEAK_FOOT = {'S', 's'}
BALL = {'a', 'r', 'f', 'uni0430'}
BALL_TAIL = {'dotlessj', 'y', 'uni0443', 'f'}  # descender tails, balled as Source Serif's j and y (round 8: and the italic f's)
# Round 8: the figures' curved ends (2's head, 3's two ends, 5's tail, 6's and 9's hooks) were the Sans's flat cuts, the last sans
# tell in a line of figures (round 6 and 7 critiques). They take the letters' ball (0.72 of it until round 17, see below).
FIG_BALL = {'two', 'three', 'five', 'six', 'nine'}
# Round 17: at 0.72 of the letters' the ball was narrower than the stroke's end, whose inner corner stood out beside it: it looked
# stuck on. It is now the letters' ball, and never narrower than the end face (FIG_BALL_SWELL over half of it: Black's stroke ends
# wider than the letters' ball). Tangent at the face's outer corner, it swells inward only.
FIG_BALL_SWELL = 1.12
# and 7's bar hangs a spur from its free left end as E's arms do (sx: the side the free end is on). 5's flag was tried: its ink
# already ran over Source Serif's (colour row), and Source Serif's 5 has none.
FIG_ARM = {'seven': -1}
BEAK_LEN = 1.15  # beak length over the stem serif's reach
BEAK_SHORT = 0.15  # round 18: and this much less at Black, whose italic s ran its foot beak to 5 units off the spine at 48
BEAK_THIN = 0.76  # round 18: the italic S s thin toward their beaks to this share, which keeps the tips as narrow as they were
BEAK_REACH = 1.0  # segments of the S the thinning runs over
BALL_BACK = 0.1  # how far the ball sits back along the stroke, in radii: further, it leaves the curve and stands out as a knob
BALL_R = [(24, 0.75), (84, 0.56), (194, 0.36)]  # a ball's radius over the stem (Source Serif's r: ~0.55 at 400, ~0.33 at 900)


def _tangent(seg, end):
    pt, q = (seg[1], seg[2]) if end == 0 else (seg[-1], seg[-2])
    dx, dy = pt[0] - q[0], pt[1] - q[1]
    n = (dx * dx + dy * dy) ** 0.5 or 1.0
    return pt, (dx / n, dy / n)  # pointing out of the stroke, past its end


def _terminals(g, name):
    """(kind, stroke, end): the curved open ends to beak or ball, chosen once per glyph like the stem plan."""
    out = []
    base = name.split('.')[0]
    for i, s in enumerate(g.strokes):
        if s.closed or not s.segs or _is_dot(s) or (s.w is not None and base not in BALL_TAIL):  # y's tail is a thinned / stroke
            continue
        for end in (0, 1):
            seg = s.segs[0] if end == 0 else s.segs[-1]
            if seg[0] != 'C' or s.caps[end] != 'b' or (s.taper[end] != 1.0 and base not in FIG_BALL and base != 'r'):  # r's arm swells into its ball
                continue
            pt, (tx, ty) = _tangent(seg, end)
            if any(j != i and min(abs(q[0] - pt[0]) + abs(q[1] - pt[1]) for sg in o.segs for q in sg[1:]) < g.p.V for j, o in enumerate(g.strokes)):
                continue  # a join (S's spine meets its ends, r's arm leaves the stem), not a terminal
            if base in S_BEAK and not g.p.italic:
                out.append(('beak', i, end))
            elif base in BEAK_TOP and ty < -0.85 and pt[1] > 0.5 * g.p.xh:
                out.append(('beak', i, end))
            elif base in BEAK_FOOT and ty > 0.85 and pt[1] < 0.5 * g.p.xh:
                out.append(('beak', i, end))
            elif base in BALL and pt[1] > 0.6 * g.p.xh:
                out.append(('ball', i, end))
            elif base in BALL_TAIL and pt[1] < 0:
                out.append(('ball', i, end))
            elif base in FIG_BALL:
                out.append(('ball', i, end))
    return out


def _terminal(g, p, kind, s, end, reach, wide=1.0, swell=False):
    """A beak or a ball on a curved terminal, placed on the stroke's own end face (the engine turns and thins heavy cuts)."""
    seg = s.segs[0] if end == 0 else s.segs[-1]
    (x, y), (tx, ty) = _tangent(seg, end)
    left, right = _drawn_sides(s, p)
    f1, f2 = (left[0][1], right[0][1]) if end == 0 else (left[-1][-1], right[-1][-1])
    if kind == 'beak':
        xs = [q[0] for o in g.strokes for sg in o.segs for q in sg[1:]]
        side = 1 if x > (min(xs) + max(xs)) / 2 else -1  # the outer side: away from the glyph's middle
        out, inn = (f1, f2) if side * f1[0] > side * f2[0] else (f2, f1)
        d = 1 if ty > 0 else -1  # +1: the stroke ends rising (a foot terminal), the beak stands up from the face
        face = min(out[1], inn[1]) if d < 0 else max(out[1], inn[1])  # the face's far corner: the beak starts below (above) it
        tip = face + d * reach * (BEAK_LEN - BEAK_SHORT * _black(p))
        # Round 12: the wedge carries both of the stroke's sides on past the face, corner to corner. As an arm's spur, a box reaching half
        # its width back up a curved stroke, it stood out past both sides: a spike outside and a tooth in the counter.
        side_in = _side_pts(left if inn in (left[0][1], left[-1][-1]) else right, end)
        ux, uy = norm((inn[0] - side_in[1][0], inn[1] - side_in[1][1]))
        # Round 18: one curve, turning only as the stroke's inner side does, from its end tangent to upright. The tip was 0.72 of the end
        # face, further out than that tangent leads: the edge ran out and came back, a dent in the counter of the italic S s
        dy = tip - inn[1]
        mid = (inn[0] + (ux / uy * dy / 2 if uy * d > 0.5 else 0.0), inn[1] + dy / 2)  # where the two tangents meet
        xt = mid[0]
        m = ((f1[0] + f2[0]) / 2 - tx * p.H * 0.6, (f1[1] + f2[1]) / 2 - ty * p.H * 0.6)
        return orient([L(out, (out[0], tip)), L((out[0], tip), (xt, tip)),
                       C((xt, tip), (xt, tip - dy / 3), (inn[0] + (mid[0] - inn[0]) * 2 / 3, inn[1] + dy / 3), inn),
                       L(inn, m), L(m, out)], outer=True)
    # ball: tangent to the end face's outer corner, hanging toward the curve's inside (a teardrop, as Source Serif's r and f)
    a, b = (seg[-1], seg[-2]) if end == 0 else (seg[1], seg[2])
    q1 = seg[2] if end == 0 else seg[-2]
    t0 = ((seg[1] if end == 0 else seg[-1])[0] - q1[0], (seg[1] if end == 0 else seg[-1])[1] - q1[1])
    t1 = (b[0] - a[0], b[1] - a[1])
    turn = t1[0] * t0[1] - t1[1] * t0[0]
    nx, ny = (-ty, tx) if turn > 0 else (ty, -tx)
    out, inn = (f1, f2) if (f1[0] - x) * nx + (f1[1] - y) * ny < (f2[0] - x) * nx + (f2[1] - y) * ny else (f2, f1)
    r = p.V * _pw(p.V, BALL_R)
    if g.tab or swell:
        r = max(r, ((f1[0] - f2[0]) ** 2 + (f1[1] - f2[1]) ** 2) ** 0.5 / 2 * FIG_BALL_SWELL)
    cx, cy = out[0] + nx * r - tx * r * BALL_BACK, out[1] + ny * r - ty * r * BALL_BACK
    return orient(arc(cx, cy, r * wide, r, 90, 450), outer=True)


A_FACE = 0.8  # the stroke's end over a's ball, at most
A_SB = 2  # units of white for the ink the ball gave up on the left; toward Black the bowl stands further out than the ball
A_SHORT = 0.12  # share of its end quarter Black's arm gives up: thinner, its outer side sits lower, and the ball touched the bowl at 48


def _thin_to_ball(g, p, s, end):
    """Round 18: a's arm thins into its ball. From 500 up its square end was wider than the ball (Black 1.3 of it), and stood out below as a
    flat facet. The figures' cure, a ball as wide as the end (FIG_BALL_SWELL), would close Black's a on its bowl."""
    left, right = _drawn_sides(s, p)
    f1, f2 = (left[0][1], right[0][1]) if end == 0 else (left[-1][-1], right[-1][-1])
    face = ((f1[0] - f2[0]) ** 2 + (f1[1] - f2[1]) ** 2) ** 0.5
    k = min(1.0, A_FACE * 2 * p.V * _pw(p.V, BALL_R) / face)
    s.segs = _cut_back(s.segs, end, A_SHORT * _black(p))
    s.taper = tuple(t * k if e == end else t for e, t in enumerate(s.taper))


def _span(g, p):
    xs = [q[0] for s in g.strokes for side in _drawn_sides(s, p) for sg in side for q in sg[1:]]
    return min(xs), max(xs)


TAIL_BALL = [(84, 1.18), (194, 1.08)]  # a tail's ball is wider than high, as Source Serif's j y
R_BALL_KEEP = 0.5  # share of the ball's overhang Black still adds to r: taking all of it back would set the ball on the stem


def _tuck_ball(g, p, s, end, reach):
    """Shorten r's arm by what its ball stands out past it, so the ball ends where the bare arm did and Regular's advance stays."""
    right = lambda: max(q[0] for sg in _terminal(g, p, 'ball', s, end, reach) for q in sg[1:])  # noqa: E731
    x0 = s.segs[0][1][0]
    edge = max(q[0] for side in _drawn_sides(s, p) for sg in side for q in sg[1:])  # the bare arm's right edge
    want = edge + R_BALL_KEEP * _black(p) * max(0.0, right() - edge)
    for _ in range(3):  # the ball turns with the arm's end, so settle
        f = 1 - (right() - want) / (right() - x0)
        s.segs = s.transformed(lambda q, f=f: (x0 + (q[0] - x0) * f, q[1])).segs


def _diag_serif(cx, hw, Y, d, sl, sr, rl, rr, t, Bl, Br):
    """A slab on a diagonal's end: the stem's walls lean by sl and sr (x per unit away from the slab; a tapered stroke's differ), the
    brackets follow them."""
    P = lambda x, y: (x, Y + d * y)  # noqa: E731
    wl = lambda y: cx - hw + sl * y  # noqa: E731
    wr = lambda y: cx + hw + sr * y  # noqa: E731
    xl, xr = wl(0) - rl, wr(0) + rr
    # The bracket starts 0.6 of the way out along what the slab still shows past the wall. Where the wall leans out over the slab, 0.6 of
    # the full reach lay past the slab's own tip: the contour doubled back and stood a spike beside a slit (X x k K at every weight)
    er, el = max(1.0, xr - wr(t)), max(1.0, wl(t) - xl)
    xsr, xsl = wr(t) + min(rr, er) * 0.6, wl(t) - min(rl, el) * 0.6
    c = [L(P(xl, 0), P(xr, 0)), L(P(xr, 0), P(xr, t)), L(P(xr, t), P(xsr, t)),
         C(P(xsr, t), P(wr(t) + min(rr, er) * 0.2, t), P(wr(t + Br * 0.35), t + Br * 0.35), P(wr(t + Br), t + Br)),
         L(P(wr(t + Br), t + Br), P(wl(t + Bl), t + Bl)),
         C(P(wl(t + Bl), t + Bl), P(wl(t + Bl * 0.35), t + Bl * 0.35), P(wl(t) - min(rl, el) * 0.2, t), P(xsl, t)),
         L(P(xsl, t), P(xl, t)), L(P(xl, t), P(xl, 0))]
    return orient(c, outer=True)


def _spur(xe, sx, Ym, d, edge, ln, wt, wb):
    """An arm serif: its outer side continues the bar's end (xe) from the metric line Ym past the bar's inner edge by ln, d the
    direction away from the metric; its inner side a concave bracket from the tip (wt wide) into the bar (wb wide)."""
    tip = edge + d * ln
    c = [L((xe, Ym), (xe, tip)), L((xe, tip), (xe - sx * wt, tip)),
         C((xe - sx * wt, tip), (xe - sx * wt, tip - d * ln * 0.45), (xe - sx * wb, edge + d * ln * 0.12), (xe - sx * wb, edge - d * 2)),
         L((xe - sx * wb, edge - d * 2), (xe - sx * wb, Ym)), L((xe - sx * wb, Ym), (xe, Ym))]
    return orient(c, outer=True)


_PLAN = {}
_DPLAN = {}
_TPLAN = {}
_DOTS = {}
_VPLAN = {}
_COVERED = set()


# A foot serif under a bowl that runs into the stem shut a pocket of white between the two at 100-300: a's left half and the italic
# b's flick. Source Serif 4's a has a tail to the right only, its italic b no foot.
NO_LEFT_FOOT = {'a', 'uni0430'}
NO_FOOT = {('b', True)}
FULL_FOOT = {'one'}  # round 31: the italic 1 stood on an exit flick like an l; Source Serif 4 Italic's has the roman's foot
BARE_LEFT = {'E.oe'}  # round 20: the O stands there
# Round 12: η's right leg runs through the baseline to the descender. Its arch ends there, and took a slab, and the leg's own end a second one
# with a bracket: a double hook. Source Serif's leg ends plain; only the left stem keeps its foot.
PLAIN_LEG = {'uni03B7', 'Eng'}  # Eng: round 16, a slab crossed the stem on its way to the hook


def _plan(g, p, name):
    reach, _, t, bf = _sizes(p)
    B = reach * bf
    plan = []
    cap = is_cap(name)  # by codepoint: a uni0416 is a capital too
    tail = name.split('.')[0] == 'dotlessj'  # its tail reaches left of the stem, whose top still stands alone
    xmin = min((q[0] for s in g.strokes for seg in s.segs for q in seg[1:]), default=0)
    xmax = max((q[0] for s in g.strokes for seg in s.segs for q in seg[1:]), default=0)
    for i, end, kind in _ends(g, p):
        if kind == 'base' and (name.split('.')[0], bool(p.italic)) in NO_FOOT:
            continue
        s = g.strokes[i]
        seg = s.segs[0] if end == 0 else s.segs[-1]
        b = seg[1] if end == 0 else seg[2]
        cx, hw = b[0], _half(s, p)
        if name.split('.')[0] in PLAIN_LEG and kind in ('base', 'desc') and cx > (xmin + xmax) / 2:
            continue
        d = 1 if kind in ('base', 'desc') else -1
        sides = []
        for side in (-1, 1):
            if d > 0 and side < 0 and name.split('.')[0] in NO_LEFT_FOOT:
                continue
            if side < 0 and name in BARE_LEFT:
                continue
            if not cap and d < 0 and side > 0:
                continue  # lowercase head serifs point left only
            if not cap and kind == 'xh' and cx - hw > xmin + 1 and not tail:
                continue  # an x-height top inside the letter (q, d, u's right stem) joins a bowl
            if not _blocked(g, p, i, cx, hw, b[1], d, side, reach, t + B):
                outer = tail or cx - hw <= xmin + 1 if side < 0 else cx + hw >= xmax - 1
                sides.append((side, outer))
        if sides:
            plan.append((i, end, kind, tuple(sides)))
    return plan


def _serif(cx, hw, Y, d, rl, rr, t, bf, wedge=0.0):
    """Slab plus bracket on one stem end; rl / rr: reach left / right (0: no serif on that side). The bracket is a
    concave fillet from the stem (bf x reach above the slab) to 0.6 x reach out along the slab top."""
    P = lambda x, y: (x, Y + d * y)  # noqa: E731
    xl, xr = cx - hw - rl, cx + hw + rr
    B = max(rl, rr) * bf  # one bracket height for both sides: the contour's points stay the same in every master
    # wedge: the left tip drops below the stem top (a lowercase head serif). The slope ends at the stem's near edge: run on to the far
    # one, it left the stem's own square end standing over it, a notch
    c = [L(P(xl, wedge), P(cx - hw, 0)), L(P(cx - hw, 0), P(xr, 0))] if wedge else [L(P(xl, 0), P(xr, 0))]
    if rr:
        xs = cx + hw + rr * 0.6
        c += [L(P(xr, 0), P(xr, t)), L(P(xr, t), P(xs, t)), C(P(xs, t), P(cx + hw + rr * 0.2, t), P(cx + hw, t + B * 0.35), P(cx + hw, t + B))]
    else:
        c += [L(P(xr, 0), P(xr, t + B))]
    c += [L(P(cx + hw, t + B), P(cx - hw, t + B))]
    if rl:
        xs = cx - hw - rl * 0.6
        c += [C(P(cx - hw, t + B), P(cx - hw, t + B * 0.35), P(cx - hw - rl * 0.2, t), P(xs, t)), L(P(xs, t), P(xl, t)), L(P(xl, t), P(xl, wedge))]
    else:
        c += [L(P(xl, t + B), P(xl, 0))]
    return orient(c, outer=True)


def _round_dot(s):
    (x, y0), (_, y1) = s.segs[0][1], s.segs[0][2]
    r = s.w / 2 * ROUND_DOT
    return orient(arc(x, (y0 + y1) / 2, r, r, 90, 450), outer=True)


THIN_DIAG = (1.15, 0.45)  # a / stroke's width: the larger of 1.15 hairlines and 0.45 stems (Source Serif's V: ~0.45 of the \\ stroke)


def _thin_slashes(g, p):
    """Serif contrast on diagonals: a / stroke (rising to the right) is thin, a \\ stroke thick. The angle pen drew both alike, so
    Black's X carried 1.11-1.24x E's ink density (Source Serif 0.91) and set beside Z it read a weight heavier. Z and z keep their
    thick / diagonal, as every serif Z does."""
    w = max(p.H * THIN_DIAG[0], p.V * THIN_DIAG[1])
    for s in g.strokes:
        if s.closed or s.w is not None or not s.segs or s.segs[0][0] != 'L':
            continue
        (x0, y0), (x1, y1) = s.segs[0][1], s.segs[0][2]
        if abs(x1 - x0) > 0.5 and abs(y1 - y0) > 40 and (x1 - x0) * (y1 - y0) > 0:
            s.w = w


COMMA_BELOW_HEAD = [(24, 1.0), (84, 0.85), (151, 0.7), (194, 0.65)]  # the comma below's head over the full stop's
COMMA_BELOW_H = 1.75  # the shortest mark, in heads
COMMA_BELOW_FLOOR = -282  # its tail's end goes no lower: Black 8's ran to -309, past the 300 Windows clips at


def _comma_below(g, p):
    """Round 17: with the full stop's disc for a head the tail hid inside it from SemiBold up, and ș ț ķ ļ ņ ģ took a dot. The mark takes
    a smaller head and a tail that reaches COMMA_BELOW_H heads down. The tail is drawn, not stroked: its right side leaves the disc on
    the tangent and its left side starts inside it, where a stroke's square shoulders stood out at the neck."""
    i, s = next((i, s) for i, s in enumerate(g.strokes) if s.w is not None and len(s.segs) == 2)
    top, tip = s.segs[0][1][1], s.segs[1][-1][1]
    r = p.dot / 2 * ROUND_DOT * _pw(p.V, COMMA_BELOW_HEAD)
    cx, cy = r * 0.1, top - r  # off the anchor by the tail's share, so head and tail together centre on it
    end = min(tip, max(top - 2 * r * COMMA_BELOW_H, COMMA_BELOW_FLOOR))
    g.strokes = g.strokes[:i] + g.strokes[i + 1:]
    g.raw += _disc_comma(cx, cy, r, cx - r * 0.85, end)


def _disc_comma(cx, cy, r, xt, end, bow=0.35):
    """A disc and the tail drawn under it, its tip at (xt, end): the mark below and the quotes. `bow`: how far right the tail hangs, in radii."""
    depth = cy - end
    cut = r * 0.14  # the tip is blunt: a point would vanish at text sizes
    a, b, t0, t1 = (cx + r, cy), (cx - r * 0.2, cy - r * 0.7), (xt + cut, end), (xt - cut, end + cut * 1.6)
    return [orient([C(a, (cx + r, cy - depth * 0.5), (cx + r * bow, end + depth * 0.2), t0), L(t0, t1),
                    C(t1, (cx - r * bow, end + depth * 0.3), (cx - r * 0.05, cy - depth * 0.45), b), L(b, a)], outer=True),
            orient(arc(cx, cy, r, r, 90, 450), outer=True)]


# Round 30: the quotes are drawn apart from the comma. Built from it they were as wide as it, head and lean (’ 284 units, “ at Bold 588;
# Source Serif 4 225 and 483), so don’t and “yes” stood apart in holes. Keyed by the stem.
QUOTE_HEAD = [(24, 1.0), (92, 0.92), (158, 0.84), (190, 0.82)]  # the head over the full stop's
QUOTE_H = [(24, 3.5), (92, 2.35), (158, 1.95), (190, 1.9)]  # the height, in heads
QUOTE_PITCH = [(24, 1.5), (92, 1.34), (190, 1.28)]  # from one mark of “ to the next, in widths
QUOTE_SB = 0.62  # the white either side, in S; the comma's is 0.9 and more
QUOTE_DISPLAY = 0.94  # its size at opsz 48


@_G.glyph('quote.s')
def _quote(g, p):
    r = p.dot / 2 * ROUND_DOT * _pw(p.V, QUOTE_HEAD) * (QUOTE_DISPLAY if p.opsz == 48 else 1)
    g.raw += _disc_comma(r, p.cap - r, r, -r * 0.2, p.cap - 2 * r * _pw(p.V, QUOTE_H))
    g.sb = QUOTE_SB, QUOTE_SB


TITTLE_LIFT = 25  # units the i's and j's dot rises at Regular in text: at 62 over the stem it was one mark with it below 16 px


def composites(o, comp):
    p, adv = o.p, o.adv['quote.s']
    x0, low, x1, _ = o.bounds['quote.s']
    pitch, turned, base = (x1 - x0) * _pw(p.V, QUOTE_PITCH), p.cap + low, o.bounds['comma'][3] - p.cap
    for name, parts in (('quoteright', (0, 0, 1)), ('quoteleft', (adv, turned, -1)), ('quotesinglbase', (0, base, 1))):
        comp(name, [('quote.s', *parts)], adv)
    for name, (x, y, k) in (('quotedblright', (0, 0, 1)), ('quotedblleft', (adv, turned, -1)), ('quotedblbase', (0, base, 1))):
        comp(name, [('quote.s', x, y, k), ('quote.s', x + pitch, y, k)], adv + pitch)
    comp('uni02BC', o.comps['uni02BC'], adv)
    comp('uni02BB', o.comps['uni02BB'], adv)
    n = adv - p.S * 0.4
    comp('napostrophe', [('quoteright', 0, 0, 1), ('n', n, 0, 1)], n + o.adv['n'])
    if p.opsz < 48 and not (p.opsz == 8 and not p.italic):  # the upright Caption's is up already (glyphs.I_DOT_CAP8)
        for name in 'ij':
            stem, (dot, x, y, k) = o.comps[name]
            o.comps[name] = [stem, (dot, x, y + TITTLE_LIFT * (1 - p.heavy), k)]


def _comma_heads(g, p):
    """Sans's comma (and every curly quote, built from it: glyphs.comma_shape) has a square head; a serif's is round, the period's
    dot with the tail leaving its foot. The head stroke starts at the dot's centre so its square corners stay inside the disc."""
    for s in g.strokes:
        if s.closed or s.w is None or len(s.segs) != 2 or s.segs[0][0] != 'L' or s.segs[1][0] != 'C' or s.taper != (1, _G.comma_tail(p)):
            continue
        (x, ya), (_, yb) = s.segs[0][1], s.segs[0][2]
        if abs(s.segs[0][1][0] - s.segs[0][2][0]) > 0.5 or abs(yb - ya) < 1:
            continue
        u = 1 if yb > ya else -1  # +1: a turned quote, the head at the bottom
        r = p.dot / 2 * ROUND_DOT
        cx = x - u * (p.dot - s.w) / 2  # the stroke keeps its left (turned: right) edge where the dot's is: the disc sits over it
        cy = ya + u * r
        start = cy if (yb - cy) * u > 1 else yb - u * 1  # never past the neck, so every master keeps one point order
        s.segs[0] = ('L', (x, start), (x, yb))
        g.raw.append(orient(arc(cx, cy, r, r, 90, 450), outer=True))


def _straight(s):
    return not s.closed and len(s.segs) >= 1 and s.segs[0][0] == 'L' and not _is_dot(s) and abs(s.segs[0][1][0] - s.segs[0][2][0]) > 0.5


def _vertex_pairs(g, p):
    """(thin stroke, its end, thick stroke, its end) for every vertex of a thin / and a thick \\ (the feet of v V w W, the apex of A)."""
    out = []
    ends = [(i, e, s.segs[0][1 + e]) for i, s in enumerate(g.strokes) if _straight(s) and len(s.segs) == 1 for e in (0, 1)]
    for i, e, b in ends:
        if g.strokes[i].w is None or g.strokes[i].caps[e] != 'h':
            continue
        for j, k, q in ends:
            if g.strokes[j].w is None and g.strokes[j].caps[k] == 'h' and abs(q[1] - b[1]) < 1 and abs(q[0] - b[0]) < 1.2 * p.V:
                out.append((i, e, j, k))
                break
    return out


def _fit_vertices(g, pairs):
    """Slide a thin stroke's end until its outer edge meets the thick stroke's corner. _thin_slashes thinned it about its own middle, so
    the thick stroke's corner stood out past it: a notch at the foot of v w y, a step on A's apex."""
    for i, e, j, k in pairs:
        s, u = g.strokes[i], g.strokes[j]
        for _ in range(3):
            pts = list(s.segs[0][1:])
            a, b = pts[1 - e], pts[e]
            ua, ub = u.segs[0][2 - k], u.segs[0][1 + k]
            side = 1 if a[0] > b[0] else -1
            pts[e] = (ub[0] + side * (_hw(g, u, ua, ub, k) - _hw(g, s, a, b, e)), b[1])
            s.segs = [('L', *pts)]


Y_LAP = 5  # units Y's arms run into its stem: two strokes that only touched parted between the masters (a white seam at 48 opsz)


def _join_Y(g, p):
    """Y's arms meet the stem's two corners, whatever the serif squeeze and the thinned arm did to them. The thick arm is drawn as an
    outline: down its walls to the stem's left corner and the thin arm's middle, so nothing of it shows past the thin arm."""
    thick, thin, stem = g.strokes
    c = stem.segs[0][1][0]
    hv = _hw(g, stem, *stem.segs[0][1:])
    yj = p.cap * 0.43
    fits = []
    for s, side in ((thick, -1), (thin, 1)):
        a = s.segs[0][1]
        b = (c, yj)
        for _ in range(4):
            h = _hw(g, s, a, b)
            b = (c + side * (hv - h), yj)
        fits.append((a, b, h))
    (a, b, h), (ta, tb, _) = fits
    stem.segs = [L((c, 0), (c, yj))]
    m = (tb[0] - ta[0]) / (tb[1] - ta[1])
    thin.segs = [L(ta, (tb[0] - m * Y_LAP, yj - Y_LAP))]
    thin.caps = ('h', 'h')
    k = _cross((a[0] + h, a[1]), (b[0] + h, b[1]), ta, tb)
    return [(a[0] - h, a[1]), (a[0] + h, a[1]), k, (tb[0] - m * Y_LAP, yj - Y_LAP), (c - hv, yj - Y_LAP), (c - hv, yj)]


def _join_y(g, p):
    """y's thick arm ends on the thin stroke's middle, not on a square cut: wider than the thinned stroke, the cut stood out both sides."""
    thin, thick = g.strokes
    a, b = thick.segs[0][1:]
    h = _hw(g, thick, a, b)
    ta, tb = thin.segs[0][1:]
    return [(a[0] - h, a[1]), (a[0] + h, a[1]), _cross((a[0] + h, a[1]), (b[0] + h, b[1]), ta, tb), _cross((a[0] - h, a[1]), (b[0] - h, b[1]), ta, tb)]


def _cross(p0, p1, q0, q1):
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = p0, p1, q0, q1
    r, s = (bx - ax, by - ay), (dx - cx, dy - cy)
    t = ((cx - ax) * s[1] - (cy - ay) * s[0]) / (r[0] * s[1] - r[1] * s[0])
    return ax + r[0] * t, ay + r[1] * t


def _polygon(pts):
    return orient([L(q, pts[(i + 1) % len(pts)]) for i, q in enumerate(pts)], outer=True)


FOOT_GAP = 30  # white kept between two facing slabs on one line: m's, k's, x's and Cyrillic ya's inner serifs met at 800-900


def _part_feet(slabs):
    """Shorten facing serifs until FOOT_GAP is left between their tips. slabs: dicts with Y, d, l and r (the wall at the slab's edge) and
    rl, rr (the reaches). Every step is continuous, so the masters stay in line."""
    for a in slabs:
        near = [b for b in slabs if b is not a and (b['Y'], b['d']) == (a['Y'], a['d']) and b['l'] > a['l']]
        if not near:
            continue
        b = min(near, key=lambda b: b['l'])
        over = FOOT_GAP - ((b['l'] - b['rl']) - (a['r'] + a['rr']))
        total = a['rr'] + b['rl']
        if over > 0 and total > 0:
            keep = max(0.05, 1 - over / total)
            a['rr'], b['rl'] = a['rr'] * keep, b['rl'] * keep


K_LEGS, K_TAPER = {'k', 'uni043A', 'kgreenlandic'}, 0.3
SMALL_BOWLS = {'uni0432', 'uni044A', 'uni044B', 'uni044C', 'uni0459', 'uni045A'}
JOIN_Y, JOIN_y = {'Y'}, {'y', 'uni0423'}

SPACE = [(100, -37), (400, -13), (900, 42)]  # units on the Sans word space: its space over n's advance stood 0.44 / 0.39 / 0.26 at Thin /
# Regular / Black (Source Serif 0.39 / 0.37 / 0.32): Thin's words drifted apart, Black's headline words ran together


def _level_bars(g, p):
    """Round 15: the italic's stress axis leans, so a bar penned by angle drew thicker than its H and stood 5 units past the serifs
    on its line (Cyrillic Г П Т at Black). Bars on a metric line take H itself, as the Latin ones do."""
    for s in g.strokes:
        if s.w is None and s.pen is None and len(s.segs) == 1 and s.segs[0][0] == 'L':
            (x0, y0), (x1, y1) = s.segs[0][1:]
            if abs(y0 - y1) < 0.5 and abs(x1 - x0) >= p.V and (_metric(p, y0 + p.H / 2) or _metric(p, y0 - p.H / 2)):
                s.w = p.H


def _bar_meets_leg(g, p):
    """Д д: the top bar starts inside the left leg. At the leg's top corner it stood out under the bar, a jog from Regular up."""
    top = p.cap if max(q[1] for s in g.strokes for sg in s.segs for q in sg[1:]) > p.xh + p.ov else p.xh
    leg = next(s for s in g.strokes if _straight(s) and s.caps == ('h', 'h') and abs(s.segs[0][1][1] - top) < 1)
    bar = next(s for s in g.strokes if len(s.segs) == 1 and abs(s.segs[0][1][1] - s.segs[0][2][1]) < 0.5 and s.segs[0][1][1] > top / 2)
    (ax, ay), (bx, by) = leg.segs[0][1:]
    (_, y), end = bar.segs[0][1:]
    bar.segs = [L((ax + (bx - ax) * (ay - y) / (ay - by), y), end)]


def glyph(g, p, name):
    if name in ('space', 'nbspace') and g.adv_fixed is not None:
        g.adv_fixed = round(g.adv_fixed + _pw(p.wght, SPACE))
        return
    # Round 8: the plans are keyed by style too. Upright and italic build in one process, and keyed by name alone the italic
    # reused the upright's stroke indices wherever its drawing differs: the italic f took the upright's stem foot on its tail tip.
    key = (name, bool(p.italic))
    if name in K_LEGS:  # Black's strokes thinned to half toward their join; over so short a run their walls flared into the serifs
        for s in g.strokes:
            s.taper, s.reach = tuple(max(v, 1 - (1 - v) * K_TAPER) for v in s.taper), (None, None)
    if name.split('.')[0] in ('six', 'nine') and any(s.closed for s in g.strokes):
        # Round 12: the bowl's pen is capped at a third of its width, the hook's was not: at Black the stem stood 15 units out into the
        # counter and stopped half way up it. The hook takes the bowl's pen, its outer edge where it was.
        ring = next(s for s in g.strokes if s.closed)
        dx = (p.V - ring.pen[0]) / 2 * (1 if name.startswith('nine') else -1)
        g.strokes = [s if s.closed else s.transformed(lambda q: (q[0] + dx, q[1])) for s in g.strokes]
        for s in g.strokes:
            s.pen = s.pen or (ring.pen[0], p.H)
    if name in SMALL_BOWLS:  # я's fault (see _ya): Black's pen is wider than the bowls' radius, their inner edges folded
        for s in g.strokes:
            if any(sg[0] == 'C' for sg in s.segs):
                v, h = s.pen or (p.V, p.H)
                s.pen = (v * (1 - YA_LIGHT * p.heavy), h)
    # Sans's dots are squares; a serif's are round (Source Serif's), in punctuation, the i j tittles and the accents alike
    # (decided at the first master, like _PLAN: zero.dot's dot is square at some weights only, and masters must stay compatible)
    if key not in _DOTS:
        _DOTS[key] = {i for i, s in enumerate(g.strokes) if _is_dot(s)}
    dots = [s for i, s in enumerate(g.strokes) if i in _DOTS[key]]
    g.strokes = [s for i, s in enumerate(g.strokes) if i not in _DOTS[key]]
    g.raw += [_round_dot(s) for s in dots]
    if name == 'commaaccentcomb':
        _comma_below(g, p)
    else:
        _comma_heads(g, p)
    # Round 6: tabular figures (g.tab) take serifs too: skipped, 0-9 read as the Sans's beside serifed text (critique). Their
    # advance is fixed, so the serifs sit inside it.
    if name.split('.')[0] == 'question':  # round 31: a flat cut beside the balled 2 and 3
        g.raw.append(_terminal(g, p, 'ball', g.strokes[0], 0, 0, swell=True))
    if g.mark or (g.tab and not name.split('.')[0] in FIGS) or g.adv_fixed is not None or not g.strokes or not _serifed(name):
        return
    if p.italic:
        _level_bars(g, p)
    if name.split('.')[0] not in ('Z', 'z') and unicodedata.category(_char(name))[0] == 'L':
        _thin_slashes(g, p)
    if key not in _PLAN:
        _PLAN[key] = _plan(g, p, name)
        letter = unicodedata.category(_char(name))[0] == 'L'
        base = name.split('.')[0]
        # g's ear is a flag, not an arm: no spur
        _DPLAN[key] = (_diag_ends(g, p), [] if base == 'g' else _arm_ends(g, p)) if letter else ([], [a for a in _arm_ends(g, p) if a[3] == FIG_ARM.get(base)])
        if base in ('uni0414', 'uni0434'):  # their left leg runs into the top bar: a head serif there was a hook under it
            _COVERED.update((key, i, end) for i, end, kind, _ in _DPLAN[key][0] if kind not in ('base', 'desc'))
        if base in PLAIN_LEG:
            _DPLAN[key] = ([v for v in _DPLAN[key][0] if v[2] not in ('base', 'desc') or v[3] < 0], _DPLAN[key][1])
        _TPLAN[key] = _terminals(g, name) if letter or base in FIG_BALL else []
    nk = NARROW.get(name, 1.0) * _pw(p.V, NARROW_W.get(name, [(0, 1.0)]))
    if nk != 1.0:
        xs = [q[0] for st in g.strokes for seg in st.segs for q in seg[1:]]
        _squeeze(g, nk, (min(xs) + max(xs)) / 2)
    outer, inner, t, bf = _sizes(p)
    arm = None
    k = _pw(p.V, CAP_REACH) if is_cap(name) else 1.0
    if _DPLAN[key][0]:
        xs = [q[0] for s in g.strokes for seg in s.segs for q in seg[1:]]
        sides = {side for *_, side in _DPLAN[key][0]}
        give = k * outer * DIAG_OUTER * DIAG_TAKE * len(sides)
        _squeeze(g, 1 - give / (max(xs) - min(xs) + p.V), (min(xs) + max(xs)) / 2)
    if key not in _VPLAN:
        _VPLAN[key] = _vertex_pairs(g, p)
    _fit_vertices(g, _VPLAN[key])
    if name in ('uni0414', 'uni0434'):
        _bar_meets_leg(g, p)
    if name in JOIN_Y:
        arm = 0, _join_Y(g, p)
    elif name in JOIN_y:
        arm = 1, _join_y(g, p)
    slabs = []
    thins = p.italic and any(k == 'beak' for k, *_ in _TPLAN[key])
    was = _span(g, p) if thins else None
    for kind, i, end in _TPLAN[key]:
        if name == 'r' and not p.italic:
            _tuck_ball(g, p, g.strokes[i], end, outer * k)
        if kind == 'beak' and p.italic:
            s = g.strokes[i]
            s.taper = tuple(v * BEAK_THIN if e == end else v for e, v in enumerate(s.taper))
            if name == 'S':  # over its longer end quarter the thinning is spread, or the counter came to a point under the arch
                s.reach = tuple(BEAK_REACH if e == end else v for e, v in enumerate(s.reach))
        if name == 'a' and not p.italic:
            _thin_to_ball(g, p, g.strokes[i], end)
            g.sb = (g.sb[0] + A_SB * (1 - _black(p)) / p.S, g.sb[1])
        g.raw.append(_s_beak(g, p, name, i, end, outer * k) if name in S_BEAK and not p.italic
                     else _terminal(g, p, kind, g.strokes[i], end, outer * k, _pw(p.V, TAIL_BALL) if name in ('dotlessj', 'y') else 1.0))
    if thins:  # what the thinner ends gave up of the ink comes back as white: the advances stay
        now, unit = _span(g, p), p.Sc if is_cap(name) else p.S
        g.sb = (g.sb[0] + (now[0] - was[0]) / unit, g.sb[1] + (was[1] - now[1]) / unit)
    if name in VBEAK:
        h = p.cap if is_cap(name) else p.xh
        g.raw.append(_vbeak(g, p, g.strokes[0], 0, VBEAK[name] * h, p.V * VBEAK_TIP, p.V * VBEAK_TIP + outer * k * BRACKET))
        if name == 'C':  # the lower end: a short spur standing up, as Merriweather's (Source Serif's a hint of one)
            g.raw.append(_vbeak(g, p, g.strokes[0], 1, 0, p.V * VBEAK_TIP * 0.7, p.V * 0.35 + outer * k * 0.6, rise=VBEAK_FOOT * (h * (1 - VBEAK[name]))))
    for i, end, kind, side in _DPLAN[key][0]:
        s = g.strokes[i]
        seg = s.segs[0] if end == 0 else s.segs[-1]
        b, a = (seg[1], seg[2]) if end == 0 else (seg[2], seg[1])
        d = 1 if kind in ('base', 'desc') else -1
        sl = (a[0] - b[0]) / abs(a[1] - b[1])  # x the walls move per unit away from the slab
        ro, ri = k * outer * DIAG_OUTER, k * outer * DIAG_INNER
        if is_cap(name):
            ri = max(ri, -side * sl * t + k * outer * DIAG_LEDGE)
        rl, rr = (ro, ri) if side < 0 else (ri, ro)
        B = outer * k * bf
        Bl, Br = (B * DIAG_LEAN, B) if sl < 0 else (B, B * DIAG_LEAN)
        if (key, i, end) in _COVERED:
            continue
        hw = _hw(g, s, a, b)
        thin = hw * (1 - s.taper[1 - end]) / abs(a[1] - b[1])  # w's and k's strokes thin toward their joins, evenly
        s.reach = (None, None)
        slabs.append(dict(Y=b[1], d=d, l=b[0] - hw, r=b[0] + hw, rl=rl, rr=rr, at=len(g.raw),
                          draw=lambda rl, rr, x=b[0], y=b[1], hw=hw, d=d, sl=sl + thin, sr=sl - thin, Bl=Bl, Br=Br: _diag_serif(x, hw, y, d, sl, sr, rl, rr, t, Bl, Br)))
        g.raw.append(None)
    for i, end, d, sx, h in _DPLAN[key][1]:
        s = g.strokes[i]
        xe, ye = s.segs[0][1 + end]
        # h is the first master's (Regular's): a lighter bar is thinner, and the spur stood past it, a tick on Thin Г Б
        h = min(h, s.w if s.w is not None else (s.pen[1] if s.pen else p.H))
        Ym = ye - d * h / 2
        g.raw.append(_spur(xe, sx, Ym, d, ye + d * h / 2, outer * k * SPUR_LEN, max(14.0, p.V * SPUR_TIP), max(14.0, p.V * SPUR_TIP) + outer * SPUR_BASE))
        # the spur fills the white beside the arm (EH set 0.66 of Source Serif's 0.85 gap at Bold): that side stands off further
        sb = list(g.sb)
        sb[sx > 0] += SPUR_SB * (p.V * SPUR_TIP + outer * SPUR_BASE) / p.S / len(_DPLAN[key][1])
        g.sb = tuple(sb)
    tuck = set()
    head_back = 0.0
    for i, end, kind, sides in _PLAN[key]:
        s = g.strokes[i]
        seg = s.segs[0] if end == 0 else s.segs[-1]
        b = seg[1] if end == 0 else seg[2]
        trim = _pw(p.V, HEAVY_TRIM) if not is_cap(name) and not p.italic else 0.0
        if p.opsz == 48 and _for_black and not is_cap(name):
            r = {side: outer - trim - DISPLAY_REACH[0] if out else inner - DISPLAY_REACH[1] for side, out in sides}
        else:
            r = {side: k * (outer - trim if out else inner) for side, out in sides}
        if p.italic and not is_cap(name) and name.split('.')[0] not in FULL_FOOT and kind == 'base' and r:
            # Round 7: an italic lowercase foot is an exit flick to the right, not a slab (Source Serif 4 Italic): the left half
            # goes and the right shortens. Both sides stay in the contour (zero reach), so the masters stay compatible.
            r = {1: max(r.values()) * ITALIC_FOOT}
        tuck.update(side for side, out in sides if out)
        d = 1 if kind in ('base', 'desc') else -1
        if p.italic and not is_cap(name) and d < 0:
            if any(side < 0 and out for side, out in sides):
                head_back = max(head_back, r[-1] * (1 - ITALIC_HEAD) * HEAD_BACK)
            r = {side: v * ITALIC_HEAD for side, v in r.items()}
        wedge = t * WEDGE if d < 0 and not is_cap(name) and -1 in r else 0.0
        hw = _hw(g, s, *seg[1:])
        slabs.append(dict(Y=b[1], d=d, l=b[0] - hw, r=b[0] + hw, rl=r.get(-1, 0), rr=r.get(1, 0), at=len(g.raw),
                          draw=lambda rl, rr, x=b[0], y=b[1], hw=hw, d=d, wedge=wedge: _serif(x, hw, y, d, rl, rr, t, bf, wedge)))
        g.raw.append(None)
    if name == 'E.oe':
        g.raw += _oe_wedges(g, p)
    if name in PLAIN_LEG:  # the left foot keeps its distance from the bare leg as from another foot
        x, hv = max(s.segs[-1][-1][0] for s in g.strokes), p.V / 2
        slabs.append(dict(Y=0, d=1, l=x - hv, r=x + hv, rl=0, rr=0))
    _part_feet(slabs)
    for sl in (sl for sl in slabs if 'draw' in sl):
        g.raw[sl['at']] = sl['draw'](sl['rl'], sl['rr'])
    if arm:
        g.raw.append(_polygon(arm[1]))
        del g.strokes[arm[0]]
    if head_back:
        # the engine spaces the ink's extremes: a shorter outer head would pull the stem toward its neighbour by what it gave up,
        # so the sidebearing takes it back and only the x-height white grows
        g.sb = (g.sb[0] + head_back / p.S, g.sb[1])
    if tuck and not is_cap(name):
        # An outer serif widens the ink, so the stem would sit a reach further from its neighbour: heavy lowercase set
        # loose (nn 1.29 gap/counter at 900, Source Serif 1.14). Part of the reach is taken back from the sidebearing.
        d = (_pw(p.V, TUCK) + (_pw(p.V, ITALIC_TUCK) if p.italic else -TRIM_BACK * _pw(p.V, HEAVY_TRIM))) / p.S
        g.sb = (g.sb[0] - d * (-1 in tuck), g.sb[1] - d * (1 in tuck))
    base = name.split('.')[0]
    if base == 'dotlessj':
        _seat_j(g, p)
    if base in U_LSB:
        g.sb = (g.sb[0] - _pw(p.V, U_LSB[base][bool(p.italic)]) / p.S, g.sb[1])
    if base in ROUND_SB:
        add = _pw(p.V, ROUND_SB_IT if p.italic else ROUND_SB_K)
        g.sb = tuple(v + add / p.S * on for v, on in zip(g.sb, ROUND_SB[base]))
    if base in LC_ROUND_SB:
        add = _pw(p.V, LC_ROUND_SB_K[bool(p.italic)])
        g.sb = tuple(v + add / p.S * on for v, on in zip(g.sb, LC_ROUND_SB[base]))
    if p.opsz == 48 and not is_cap(name):
        stem, rnd, keep = (t[_for_black][bool(p.italic)] for t in (DISPLAY_STEM, DISPLAY_ROUND, DISPLAY_OPEN))
        g.sb = tuple(v + (o - stem * (side in tuck) - rnd * on) / p.S for v, o, side, on in zip(g.sb, keep.get(base, (0, 0)), (-1, 1), LC_ROUND_SB.get(base, (0, 0))))


# Round 8, rhythm (score's spacing row, gap over n's counter against Source Serif 4): Bold's lowercase set loose (nn 1.18 at 700,
# Source Serif 1.01), so the tuck gains a Bold point (151: Bold's stem); u set looser still (nu 1.34 at 700, 1.36 at 900, Source
# Serif 1.06 / 1.07; italic 1.15 at 400 against 0.98): its left side, which carries the head serif, comes in further.
TUCK = [(20, 0), (84, 10), (151, 30), (194, 24)]
# Round 9: with the tuck, Bold and Black's neighbouring foot serifs all but touched (nn foot-to-foot 29 / 22 units at 700 / 900, opsz
# 48; Source Serif 4 54 / 47): the stems sat at Source Serif's distance, the slabs reached further. The upright lowercase outer reach
# gives up HEAVY_TRIM units a side and the tuck TRIM_BACK of it: a pair's feet part by the trim and its stems close by it (nn feet
# 30 -> 44 at 900, opsz 14). Giving all of it back (stems held, feet +2x a 10 / 12 trim) cost the rhythm row 9.03 -> 8.86, which
# averages white over the whole x-height band, so the shorter feet alone read as looser letters.
HEAVY_TRIM = [(20, 0), (92, 0), (151, 14), (194, 16)]
TRIM_BACK = 0.5
U_LSB = {'u': ([(20, 0), (92, 0), (151, 16), (194, 22)], [(20, 0), (92, 22), (151, 30), (194, 36)])}  # (upright, italic), units
# Heavy round capitals set tight (OO 0.61 at 900, Source Serif 0.94; DO 0.66 / 0.94): Black's capital sidebearings (CAP_SB_K 0.8)
# suit H's straight sides, not a round's, which give back white at its extremes. The italic's light rounds set loose instead
# (OO 0.58 at 200, Source Serif Italic 0.44), and its heavy ones already match (Source Serif Italic's rounds sit close). Units per
# round side.
ROUND_SB = {'O': (1, 1), 'Q': (1, 1), 'C': (1, 0), 'G': (1, 0), 'D': (0, 1)}
ROUND_SB_K = [(20, 0), (92, 0), (151, 28), (194, 48)]
ROUND_SB_IT = [(20, -32), (92, 0), (151, 10), (194, 16)]
# Round 10: the italic's light lowercase stems set loose (nn 1.11 gap over counter at 400, 1.08 at 300; Source Serif 4 Italic 0.97 /
# 0.95; "H a m b u r g" at 48 px): its feet are exit flicks and its heads shorter, so the white between stems reads open. Units a
# tucked side, on top of TUCK; Bold and Black already matched.
ITALIC_TUCK = [(20, 14), (84, 15), (151, 0)]
# Round 10: heavy lowercase rounds set tight (oo 0.97 at 900, Source Serif 4 1.18; italic 0.92 / 0.95 at 700 / 900 against 1.11 /
# 1.27), the lowercase twin of ROUND_SB. Units per round side, (upright, italic).
LC_ROUND_SB = {'o': (1, 1), 'c': (1, 0), 'e': (1, 0), 'd': (1, 0), 'q': (1, 0), 'b': (0, 1), 'p': (0, 1)}
LC_ROUND_SB_K = ([(20, 0), (170, 0), (194, 14)], [(20, 0), (92, 0), (151, 12), (194, 19)])


# ------------------------------------------------------------------------------------------------
# build.py, adjusted from here (the engine stays untouched on disk)

# Round 30: the files are packed as Condensed's, the outlines the same: the best of build.BROTLI_TRIES, and WOFF2's hmtx transform (a left
# sidebearing that equals the glyph's xMin is not stored, the decoder rebuilds it). That makes room for the quotes' kerning.
BROTLI_TRIES = True


def woff2(font):
    from fontTools.ttLib.woff2 import WOFF2FlavorData

    font.flavorData = WOFF2FlavorData(transformedTables={'glyf', 'loca', 'hmtx'})


_VFS = []
_patched = False


def master(o):
    global _patched
    (ring, x, y, k), (_, ex, ey, ek) = o.comps['OE']
    o.comps['OE'] = [(ring, x, y, k), ('E.oe', ex + o.anchors['E']['stem'][0] - o.anchors['E.oe']['stem'][0], ey, ek)]
    if o.p.opsz == 48 and not _for_black:
        for cp, name in o.cmap.items():
            d = unicodedata.normalize('NFD', chr(cp))
            if d[0].islower() and len(d) == 3 and d[1] in '\u0302\u0306' and name in o.comps:
                o.adv[name] += DISPLAY_STACK
    if o.p.opsz == 48:
        for ch, (left, right) in DISPLAY_WIDE[_for_black].items():
            name = o.cmap[ord(ch)]
            o.comps[name] = [(g, x + left, y, k) for g, x, y, k in o.comps[name]]
            o.adv[name] += left + right
    if _patched:
        return
    _patched = True
    B = sys.modules['__main__']
    # build.py draws the Bold of T V W X Y Z itself (BOLD_OWN), but converts curves from Regular's and Black's: right for Sans, whose six
    # are all straight lines. Here their brackets are curves, so at 500-800 each bracket stood up to 11 units off its own slab and
    # stroke. They interpolate like every other letter.
    B.BOLD_OWN = B.BOLD_OWN - set('TVWXYZ')
    # Bold's narrowed counters (counter_squeeze) move a point by where it stands in the counter: along a diagonal that bends the wall away
    # from its bracket (k's leg at 700)
    B.BOLD_UNSQUEEZED = B.BOLD_UNSQUEEZED | DIAGONAL
    # Windows clips to usWinAscent / usWinDescent, and Font Bakery wants one pair for the family: the extremes of upright and italic.
    # Both are finished before either is saved.
    finish, extent = B.finish, B._win_extent

    def collect(vf, *a, **k):
        _VFS.append(vf)
        return finish(vf, *a, **k)

    cache = []

    def family_extent(vf):
        if not cache:
            cache.append(tuple(max(v) for v in zip(*(extent(f) for f in _VFS or [vf]))))
        return cache[0]

    B.finish, B._win_extent = collect, family_extent
    _display_black(B)


def _display_black(B):
    """Adds the seventh master, Black at opsz 48. Without it the font draws Black + Display - Regular there; this master is that same sum with
    the Display drawn for Black, kerning included, so it stores only where the two Displays differ."""
    drawn, kerning = {}, {}
    corners, build_glyf, kern_fea = B._black_corners, B.build_glyf, B.kern_fea

    def display(like):
        global _for_black
        key = bool(like.p.italic)
        if key not in drawn:
            _for_black = True
            try:
                drawn[key] = B.draw_master(B.P(wght=400, opsz=48, italic=key))
            finally:
                _for_black = False
            B.apply_slant(drawn[key])
            drawn[key].name, drawn[key].loc = like.name, like.loc
        return drawn[key]

    def black_corners(outs, wght=900):
        return corners([display(o) if wght == 900 and o.loc['opsz'] == 48 else o for o in outs], wght)

    def total(b, d, r):
        """b + d - r, through whatever holds the numbers."""
        if isinstance(b, dict):
            return {k: total(v, d[k], r[k]) for k, v in b.items()}
        if isinstance(b, (list, tuple)):
            return type(b)(total(*q) for q in zip(b, d, r))
        return b + d - r if isinstance(b, (int, float)) and not isinstance(b, bool) else b

    def with_corner(outs, order):
        at = {(o.loc['wght'], o.loc['opsz']): o for o in outs}
        reg, black, disp = at[400, 14], at[900, 14], display(at[400, 48])
        glyfs = build_glyf(outs + [disp], order)
        g_reg, g_black, g_disp = glyfs[outs.index(reg)], glyfs[outs.index(black)], glyfs.pop()
        p = copy.copy(black.p)
        vars(p).update(total(vars(black.p), vars(disp.p), vars(reg.p)))
        corner = B.Out(p)
        for field in ('adv', 'anchors', 'bounds', 'topleft'):
            setattr(corner, field, total(*(getattr(o, field) for o in (black, disp, reg))))
        # the scale of a part stays Black's
        corner.comps = {n: [(g, *total((x, y), q[1:3], s[1:3]), a) for (g, x, y, a), q, s in zip(parts, disp.comps[n], reg.comps[n])] for n, parts in black.comps.items()}
        corner.contours, corner.cmap, corner.kind = black.contours, black.cmap, black.kind
        if hasattr(black, 'mark_origin'):
            corner.mark_origin = total(black.mark_origin, disp.mark_origin, reg.mark_origin)
        corner.name, corner.loc = 'Display ' + black.name, dict(black.loc, opsz=48)
        outs.append(corner)  # build() pairs its masters with the outlines returned here
        return glyfs + [{n: _sum_glyphs(g, g_disp[n], g_reg[n]) for n, g in g_black.items()}]

    def kern_with_corner(o):
        key, at = bool(o.p.italic), (o.loc['wght'], o.loc['opsz'])
        if at != (900, 48):
            kerning[key, *at] = fea = kern_fea(o)
            return fea
        parts = [re.split(r'(-?\d+)(?=;)', fea) for fea in (kerning[key, 900, 14], kern_fea(drawn[key]), kerning[key, 400, 14])]
        assert len({len(q) for q in parts}) == 1 and parts[0][::2] == parts[1][::2] == parts[2][::2]
        return ''.join(str(int(b) + int(d) - int(r)) if i % 2 else b for i, (b, d, r) in enumerate(zip(*parts)))

    B._black_corners, B.build_glyf, B.kern_fea = black_corners, with_corner, kern_with_corner


def _sum_glyphs(b, d, r):
    """The outline b + d - r, from three masters' TrueType outlines."""
    g = copy.deepcopy(b)
    if g.isComposite():
        for c, cd, cr in zip(g.components, d.components, r.components):
            c.x, c.y = c.x + cd.x - cr.x, c.y + cd.y - cr.y
    elif g.numberOfContours:
        g.coordinates = b.coordinates + d.coordinates - r.coordinates
    return g


DIAGONAL = set('kvwxyz') | {'uni0445', 'uni0443', 'uni043A', 'uni0436'}
