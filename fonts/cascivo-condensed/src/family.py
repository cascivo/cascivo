"""Cascivo Condensed v2: a condensed sibling of Cascivo Sans (fonts/PLAN-families.md).

Mostly `tune`: nearly every width in glyphs.py derives from the n counter (cn) or the capital
counters (cH, cHd), so narrowing those three narrows the letters, diagonals included (W, M, w,
m are multiples of Hd, Hw, dnw, cn). v1 kept Sans's stems, so Black (stem-dominated) condensed
least (0.93x); v2 sets counter, sidebearing and stem factors per weight so every weight sits near
0.80x Sans, thins Black's stems, horizontals and bowl joins so its counters stay open, and squares
the rounds further (higher k).
"""

NAME = 'Cascivo Condensed'
PS = 'CascivoCondensed'
MAX_ERR = 1.0  # cu2qu tolerance (build.MAX_ERR, Sans 2.5): at 2.5 units the Black rounds showed flats and kinks in 136 px headlines
ITALIC = True  # round 24: Sans's italic shapes (one-storey a, descending f, cursive Cyrillic) on this family's widths

WIDTH = (0.76, 0.70, 0.58)  # counter factor at Thin, Regular, Black
SPACE = (0.86, 0.78, 0.76)  # sidebearing factor at Thin, Regular, Black (round 6: Black 0.72 -> 0.76, rt ly nd touched in 72 px headlines)
STEM = (1.0, 0.95, 0.87)  # stem factor at Thin, Regular, Black (round 6: Black 0.92 -> 0.87, its a e s g crotches filled at 12 px and 900 sat a bigger step past 800 than Roboto Condensed's)
FIG = (0.82, 0.82, 0.786)  # tabular figure advance at Thin, Regular, Black: Black's figure ink ran 13% wider than Roboto Condensed Black's (0 495 vs 427 units)
SPACE_IT = (0.86, 0.78, 0.82)  # round 24, the italic's: slanted, Black's letters lean into each other, and at the upright's factor 27 pairs of letters stood under 14 units at opsz 48
SFIG = (0.86, 0.78, 0.90)  # figure (and math sign, word space) sidebearing factor: Black's 0123 sat 30 units apart (RC 40) and its figures read as one bar
SQUARE = 0.08  # superellipse factor added: condensed rounds read straighter-sided
BLACK_H = 0.08  # share of the horizontals Black loses


# Sans's Black / Regular value of each scaled quantity at opsz 14 (params.P): its n counter, stem and sidebearing all run
# linearly in the stem between Regular and Black, so a factor that itself ran linearly would bend them (a product of two lines)
# and the Bold master would leave the Regular-Black line (a width kink at 700, score wstep). by_weight keeps the product linear.
R_COUNTER, R_STEM, R_SPACE = 0.55, 190 / 84, 0.6
R_SPACE_IT = 0.56  # Sans Italic's sidebearing tightens a little more
R_FIG, R_SFIG = 635 / 577, 48.1 / 70.2  # Sans's fig_adv and Sfig, Black over Regular


def by_weight(p, f, r):
    """f (Thin, Regular, Black) at this master, as a factor on a quantity whose Black value is r x its Regular one."""
    if p.wght <= 400:
        return f[1] + (f[0] - f[1]) * (400 - p.wght) / 300
    t = (p.wght - 400) / 500  # the master's place on the stem line (Bold sits at MID_WGHT)
    return (f[1] + (f[2] * r - f[1]) * t) / (1 + (r - 1) * t)


def tune(p):
    h = p.heavy  # read before the stem changes: p.heavy derives from p.V
    p.sans_heavy = h  # round 10: the thinner stems below hold p.heavy to 0.75 at Black; _t_full_heavy draws the t with this
    w = by_weight(p, WIDTH, R_COUNTER)
    sp = by_weight(p, SPACE_IT, R_SPACE_IT) if p.italic else by_weight(p, SPACE, R_SPACE)
    p.cn *= w
    p.cH *= w
    p.cHd *= w
    p.S *= sp
    p.Sc *= sp
    p.Sfig *= by_weight(p, SFIG, R_SFIG)
    p.fig_adv = round(p.fig_adv * by_weight(p, FIG, R_FIG))
    p.k += SQUARE
    p.V *= by_weight(p, STEM, R_STEM)
    p.H *= 1 - BLACK_H * h
    p.bar *= 1 - BLACK_H * h
    p.dot *= DOT_UP


DOT_UP = 1.08  # round 6: . , : ; i j dots, Sans's size, read small and light against the narrower letters at 100-400


import family as _hooks  # noqa: E402  the engine's hook module (fonts/cascivo-sans/src/family.py)
import glyphs as _GL  # noqa: E402  the engine has loaded glyphs.py before this module (family.load)

# Black's bowl and arch joins (glyphs.BLACK_JOIN, Sans 0.45): narrower counters put the d b p q a g 9 6 joins closer to the
# far side, and at 12-14 px Black the crotches filled in. Set for this family's build only.
_GL.BLACK_JOIN = BLACK_JOIN = 0.36

# The Y's arms and stem as one outline (glyphs.Y_DRAWN_JOIN): drawn as strokes, the steep arms' cut turned horizontal, stood over the
# stem's top (a white seam at 400-900) and out past its sides (two ledges)
_GL.Y_DRAWN_JOIN = True

# The M's diagonals flush with its stems' inner top corners (glyphs.M_FLUSH_JOIN): Black's thinner diagonals left a stub of the stems'
# inner faces at the top
_GL.M_FLUSH_JOIN = True

# Round 24, the italic. Its slanted pen draws a horizontal thicker than the upright's, and its slanted strokes wider; the engine takes that back in
# step with p.heavy, which this family's thinner stems hold at 0.75 at Black. The bars and bowls of B D E F P R stood 2 units over the capitals'
# stems and under the baseline, a step at each corner. Both corrections now follow Sans's heaviness. The upright has nothing to take back.
_flat_pen, _exact_shift = _GL.flat_pen, _GL.exact_shift


def _flat_pen_full(p, H=None):
    H = p.H if H is None else H
    if not p.italic:
        return _flat_pen(p, H)
    c = _GL.pen_thickness((1.0, 0.0), 1.0, 0.0, p.slant)
    return (p.V, _GL.lerp(H, (H - p.V * c) / (1 - c), p.sans_heavy))


def _exact_shift_full(g, dx, dy, ws):
    return (g.hw(dx, dy, ws, exact=True) - g.hw(dx, dy, ws)) * g.p.sans_heavy if g.p.italic else _exact_shift(g, dx, dy, ws)


_GL.flat_pen, _GL.exact_shift = _flat_pen_full, _exact_shift_full

# The ! keeps white over its dot (glyphs.EXCLAM_GAP, as the ?): with DOT_UP the Black dot rose into the stem
_GL.EXCLAM_GAP = 0.07

# Double quotes' pitch at Black (Sans +0.08 of a mark): 572 units wide against Roboto Condensed's 408, its two wedges read as two blobs
_GL.QUOTE_GAP_HEAVY = QUOTE_GAP_HEAVY = -0.22

T_OPEN = 0.2  # round 6: extra right sidebearing on t (in S units): its crossbar met the next letter at 12 px Black ("t able", "ts")
R_OPEN = 0.25  # extra right sidebearing on r (in S units): condensed rn otherwise reads as m at 11-12 px
R_OPEN_IT = 0.2  # round 24: and on the italic's Black r (by p.heavy), whose arm leans over the letter after it: ro kept 4 units at opsz 48
C_OPEN = 0.35  # extra right sidebearing on c at Thin (in S units, fading out by Regular): close-set hairline cl read as d at 11 px
T_LEFT = 0.46  # round 10: 0.4 -> 0.46, the t drawn with Sans's heaviness sits 1-2 units further left. Round 8: extra left sidebearing on t at Black (in S units, by p.heavy): its crossbar's left arm sat 11 units off the stem's left edge, and st, ct, rt touched at 12-16 px Bold and Black ("Get started", "Activity")
CE_OPEN = 0.2  # round 8: extra right sidebearing on c and e at Black (in S units, by p.heavy): c 14 and e 16 units against o's 30, so "cc", "ce", "ee" clumped at 12-14 px Black


def glyph(g, p, name):
    if name == 'r':
        g.sb = (g.sb[0], g.sb[1] + R_OPEN + (R_OPEN_IT * p.heavy if p.italic else 0))
    elif name == 't':
        g.sb = (g.sb[0] + T_LEFT * p.heavy, g.sb[1] + T_OPEN)
    elif name == 'c':
        g.sb = (g.sb[0], g.sb[1] + C_OPEN * max(0.0, (400 - p.wght) / 300) + CE_OPEN * p.heavy)
    elif name == 'e':
        g.sb = (g.sb[0], g.sb[1] + CE_OPEN * p.heavy)
    elif name in ('space', 'nbspace'):
        g.adv_fixed += round(SPACE_BLACK_ADD * p.heavy)


ONE_SHIFT = (0.05, 0.06, 0.06)  # (Thin, Regular, Black) left sidebearing added to the proportional 1 (share of the tabular advance): narrowed, its stem sat on l's and I's at 11 px; round 7: halved (0.10-0.12 left a hole after 0 in tracked "01 ·" eyebrows and "1,513": 1's left sidebearing 106 units, Roboto Condensed's 79)
SPACE_BLACK_ADD = 40  # units added to Black's word space: at 170 (RC 230, Inter Tight 210) Black words ran together; round 6: 20 still let 700-900 headline words run on


def _pnum_left(p, name):
    # v2 moved the 1's outline right by this much, and the proportional 1 (the default figure, a composite of it) overhung its
    # right side (-7 units at Regular, -44 at Black: 12, 1l and 1/2 collided). Its advance now carries the shift on the left,
    # through the engine's hook, and the tabular 1 stays as Sans centres it.
    return by_weight(p, ONE_SHIFT, R_FIG * FIG[2] / FIG[1]) * p.fig_adv if name == 'one' else 0.0  # linear in the stem: no Bold kink


_GL.pnum_left = _pnum_left

THREE_W = 0.97  # round 8: the 3's width (Sans draws it 1.06-1.08 of the figure width, or its bowls pinch) at this share: in the condensed
# tabular advance Black's 3 inked 475 units against the 2's 445, 9 units from the cell edge at display sizes, and "33" in a table ran together
_three = _GL.GLYPHS['three'][1]


@_hooks.override('three')
def _three_narrow(g, p):
    import copy

    pc = copy.copy(p)
    pc.fig_adv = p.fig_adv - _GL.fw(p) * (1 - THREE_W)  # fw(pc) = THREE_W x fw(p): only the drawing narrows, the advance stays p's
    _three(g, pc)


MIDDOT = 0.8  # periodcentered drawn at this share of the full stop's dot, about its centre: between tracked caps ("01 · WHAT") it was a blob at Bold and Black
DASH = {'endash': 0.84, 'emdash': 0.72}  # Sans's 500 and 1000 unit dashes: the em dash set as a double-width bar between condensed letters (RC 660)


COMMA_TAIL = 0.8  # round 7: the comma's tail (ink under the baseline) shortened to this share: with DOT_UP it hung 173 units (Roboto Condensed 142) and read as a blob at 48 px


def master(o):
    from geom import transform_contour

    for name in ('comma', 'semicolon'):
        if o.contours.get(name):
            o.contours[name] = [transform_contour(c, lambda q: (q[0], q[1] * COMMA_TAIL if q[1] < 0 else q[1])) for c in o.contours[name]]
            x0, y0, x1, y1 = o.bounds[name]
            o.bounds[name] = (x0, min(y0 * COMMA_TAIL, 0), x1, y1)

    for name, f in DASH.items():
        a = o.adv[name]
        o.contours[name] = [transform_contour(c, lambda q: (q[0] * f, q[1])) for c in o.contours[name]]
        x0, y0, x1, y1 = o.bounds[name]
        o.bounds[name] = (x0 * f, y0, x1 * f, y1)
        o.adv[name] = round(a * f)
    x0, y0, x1, y1 = o.bounds['periodcentered']
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    o.contours['periodcentered'] = [transform_contour(c, lambda q: (cx + (q[0] - cx) * MIDDOT, cy + (q[1] - cy) * MIDDOT)) for c in o.contours['periodcentered']]
    o.bounds['periodcentered'] = (cx + (x0 - cx) * MIDDOT, cy + (y0 - cy) * MIDDOT, cx + (x1 - cx) * MIDDOT, cy + (y1 - cy) * MIDDOT)


# Round 16: the dieresis kept Sans's width on narrower letters (i with dieresis inked 478 units at Black on a 231 advance, into both
# neighbours). Dot side and the white between, (Thin, Regular, Black), as shares of Sans's drawing. Regular's dot stays near the i's;
# Thin's is at the floor already (params.DOT_FLOOR). R_: Black over Regular, for by_weight.
UML_DOT = (1.0, 0.92, 0.8)
UML_GAP = (0.95, 0.85, 0.8)
R_DOT, R_GAP = 1.58, 1.37


def _dieresis(g, p):
    d = p.dot * 0.94 * by_weight(p, UML_DOT, R_DOT)
    gap = (54 + p.V * 0.35) * by_weight(p, UML_GAP, R_GAP)
    for x in (-(gap + d) / 2, (gap + d) / 2):
        g.dot(x, _GL.lift_dots(p), d)
    g.mark = True


for _n in ('dieresiscomb', 'dieresiscomb.case'):
    _hooks.override(_n)(_dieresis)


# And the tilde, which also kept Sans's width: at Black wider than the n under it was narrow (ĩ 406 units on a 231 advance, ñ's from
# stem to stem). Its wave narrows about the centre, the pen kept; less than the dieresis, or Black's closes into a slanted bar.
TILDE_W = (0.95, 0.9, 0.86)
R_TILDE = 1.5  # its width, Black over Regular


def _narrow_tilde(draw):
    def _tilde(g, p):
        n, f = len(g.strokes), by_weight(p, TILDE_W, R_TILDE)
        draw(g, p)
        g.strokes[n:] = [s.transformed(lambda q: (q[0] * f, q[1])) for s in g.strokes[n:]]

    return _tilde


for _n in ('tildecomb', 'tildecomb.case'):
    _hooks.override(_n)(_narrow_tilde(_GL.GLYPHS[_n][1]))


# Round 8 bytes, the same outlines: WOFF2 may also transform hmtx (its left sidebearings dropped where they equal the glyph's
# xMin, as here for every glyph; the decoder rebuilds them), and the compressor is tried the ways Sans's is (build.BROTLI_TRIES).
BROTLI_TRIES = True


def woff2(font):
    from fontTools.ttLib.woff2 import WOFF2FlavorData

    font.flavorData = WOFF2FlavorData(transformedTables={'glyf', 'loca', 'hmtx'})


# Round 9: punctuation that kept Sans's width. At opsz 14 the parentheses were 0.91 of Sans's advance at Regular and 0.85 at
# Black, the brackets the same, the straight double quote 0.90 and 0.89 and the hyphen 0.95, against the letters' 0.79: "(Mobile)",
# "[Beta]" and "\"Draft\"" set loose, and "2026-11-25" read as long bars between narrow figures. Each is narrowed in its drawing,
# not scaled, so its stroke keeps its weight.
PAREN_PEN = 0.8  # round 30: the parentheses' pen at Black (1.3 of Roboto Condensed's). Round 27 gave them a BLACK_PEN, which never reached a stroke drawn with the master's pen
PAREN_BOW = 0.75  # the parentheses' bow depth (Sans 123 units, the arc's horizontal reach) at this share, about the stroke's ends
BRACKET_ARM = 0.85  # the brackets' arms (from the stem's centre) at this share
QUOTEDBL_GAP = 0.82  # the straight double quote's mark pitch at this share
HYPHEN_W = 0.84  # the hyphen's bar at this share, as the en dash (DASH)


def _narrowed(name, f, about):
    """Redraw `name` with its strokes' x scaled by f about x = about(g, p, flip), the centreline's fixed side."""
    flip = name.endswith('right')
    draw = _GL.GLYPHS[name][1]

    @_hooks.override(name)
    def _draw(g, p):
        n = len(g.strokes)
        draw(g, p)
        c = about(p) * (-1 if flip else 1)
        g.strokes[n:] = [s.transformed(lambda q: (c + (q[0] - c) * f, q[1])) for s in g.strokes[n:]]
        if name.startswith('paren'):
            k = 1 + (PAREN_PEN - 1) * _GL.black_share(p)
            for s in g.strokes[n:]:
                s.pen = (p.V * k, p.H * k)


def _scaled(name, attr, k):
    """Draw Sans's glyph with one of its master numbers scaled."""
    draw = _GL.GLYPHS[name][1]

    @_hooks.override(name)
    def scaled(g, p):
        import copy

        q = copy.copy(p)
        setattr(q, attr, getattr(p, attr) * k(p))
        real, g.p = g.p, q
        try:
            draw(g, q)
        finally:
            g.p = real


# Round 27: at Black these signs kept Sans's pen on letters whose stems and counters are narrower: © 1.7, | 1.6, # 1.4, « » 1.36, " ' 1.2-1.3 of
# Roboto Condensed's stroke, the darkest marks of a headline. Each keeps this share of its pen there; Regular and lighter are as they were.
BLACK_PEN = {'ring.circle': 0.72, 'ring.circle.small': 0.84, 'copyright.c': 0.86, 'bar': 0.72, 'brokenbar': 0.72, 'numbersign': 0.88,
             'quotesingle': 0.86, 'quotedbl': 0.86}
GUIL_BLACK = 0.78  # « » ‹ ›, which are outlines


def _black_pen():
    for name, k in BLACK_PEN.items():
        for attr in ('V', 'H'):
            _scaled(name, attr, lambda p, k=k: 1 + (k - 1) * _GL.black_share(p))


def _paren_end(p):
    # the arc's ends (122 and 238 degrees on a 262-unit radius centred 262 + V/2 in): the bow shallows towards them
    import math

    return 262 + p.V / 2 + 262 * math.cos(math.radians(122))


for _n in ('parenleft', 'parenright'):
    _narrowed(_n, PAREN_BOW, _paren_end)
for _n in ('bracketleft', 'bracketright'):
    _narrowed(_n, BRACKET_ARM, lambda p: p.V / 2)


@_hooks.override('quotedbl')
def _quotedbl(g, p):
    w, ln, gap = _GL._straight_quote(p)
    for x in (w / 2, w / 2 + gap * QUOTEDBL_GAP):
        g.line((x, p.cap), (x, p.cap - ln), w=w, taper=(1, 0.8))
    g.sb = (0.9, 0.9)
    g.ht = 'c'


@_hooks.override('hyphen')
def _hyphen(g, p):
    w = (270 + p.V * 0.3) * HYPHEN_W
    g.hbar(0, w, p.xh * 0.5 - p.H * 0.55, h=p.H * 1.1)
    g.sb = (0.55, 0.55)


_black_pen()

# Round 10: glyphs whose shape still carried Sans's width. At opsz 14 the slash and backslash were 0.98 of Sans's advance at
# Regular and 0.99 at Black, the guillemets 0.96 and 0.93, the braces 0.93 and 0.88, against the letters' 0.79: "Read/Write",
# "Home / Projects", "«Oui»" and "{name}" set loose, and the slash leaned flatter than the condensed letters' diagonals.
SLASH_RUN = 0.83  # the slash's and backslash's horizontal run (Sans 0.42 cap) at this share: steeper, the stroke keeps its width
BACKSLASH_IT = (38, 68)  # units added to the italic backslash's run, from Regular down and more at Black
GUIL_RUN = 0.8  # the chevrons' run back from the tip (Sans 200 units) and the white inside a pair, at this share
BRACE_W = 0.8  # the braces' curls (their reach from the stem's centre) at this share, as PAREN_BOW


for _n, _a, _b in (('slash', 0, 1), ('backslash', 1, 0)):

    def _sl(g, p, a=_a, b=_b):
        w = p.cap * 0.42 * SLASH_RUN
        if p.italic and a:  # the slant took the backslash's lean back: Regular's all but stood, Black's leaned forward
            w += BACKSLASH_IT[0] + BACKSLASH_IT[1] * p.sans_heavy
        y = (p.desc * 0.6, p.cap)
        g.diag(0, y[a], w, y[b], 'l', 'r', ws=_GL.slash_pen(p))
        g.sb = (0.15, 0.15)

    _hooks.override(_n)(_sl)


def _guil_c(g, p, x0, flip):
    # glyphs._guil with the run at GUIL_RUN; the arm's width along the line (th) is Sans's, so the steeper arm reads a little heavier,
    # as the condensed letters' diagonals do
    k = max(0.0, min(1.0, (p.wght - 400) / (_GL.MID_WGHT - 400)))
    run = (200.0 - _GL.GUIL_HEAVY[0] * k) * GUIL_RUN
    th = 8 + p.V * (1 + (GUIL_BLACK - 1) * _GL.black_share(p))
    hh = 231 - _GL.GUIL_HEAVY[1] * k
    cy = p.xh * (0.5 + _GL.GUIL_HEAVY[2] * k)
    d = -1 if flip else 1
    tip = x0 + (run + th if flip else 0)
    pts = [(tip, cy), (tip + d * run, cy + hh), (tip + d * (run + th), cy + hh), (tip + d * th, cy), (tip + d * (run + th), cy - hh), (tip + d * run, cy - hh)]
    g.raw.append(_GL.orient([_GL.L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True))
    return th


for _n, _pair, _flip in (('guilsinglleft', False, False), ('guilsinglright', False, True), ('guillemotleft', True, False), ('guillemotright', True, True)):

    def _gu(g, p, pair=_pair, flip=_flip):
        th = _guil_c(g, p, 0, flip)
        if pair:
            _guil_c(g, p, th + (105 - 20 * (1 - _GL.thin_blend(p)) - 50 * p.heavy) * GUIL_RUN, flip)
        g.sb = (0.5, 0.5)

    _hooks.override(_n)(_gu)

for _n in ('braceleft', 'braceright'):
    _narrowed(_n, BRACE_W, lambda p: 70 + p.V * 0.5)


# Round 10: the t. Its Black shape (crossbar 0.74 of n, a foot 0.55 of a stem past the stem) fades in by p.heavy, which the engine
# reads off the stem; this family's Black stem is 0.87 of Sans's, so p.heavy stops at 0.75 and the t kept a foot 0.94 of a stem long
# and a crossbar 0.70 of n. Black t inked 379 units (Sans's Black t 376, against an n 113 units narrower here), and white opened after
# it at 12-16 px: "start ed", "Set tings". Drawn with Sans's heaviness, its ink is about 0.72 of n's, as Sans's (0.71).
_t = _GL.GLYPHS['t'][1]


@_hooks.override('t')
def _t_full_heavy(g, p):
    import copy

    cls = type(p)
    pc = copy.copy(p)
    pc.__class__ = type('PFullHeavy', (cls,), {'heavy': property(lambda s: s.sans_heavy)})
    _t(g, pc)


# Round 13: the 6 and 9. Their bowl is an oval, whose pen is held under a third of its width (glyphs.G.oval), and in the narrow figure Bold's
# and Black's pens pass that: the hook kept the full pen, so its stem stood 11 (700) and 18 (900) units into the bowl, a square ledge.
# The hook takes the bowl's pen, its outer edge where it was.
_six_strokes = _GL._six_strokes


def _six_level(g, p, w):
    _six_strokes(g, p, w)
    v = min(p.V, w * 0.33)
    wide = w * (1.02 + _GL.SIX_HOOK[0] * p.heavy)  # the hook's box, as _six_strokes draws it
    cx, _, rx, _ = g.box(0, 0, wide, 1)
    f = (wide / 2 - v / 2) / rx
    hook = g.strokes[-1] = g.strokes[-1].transformed(lambda q: (cx + (q[0] - cx) * f, q[1]))
    hook.pen = (v, p.H)


_GL._six_strokes = _six_level

# Round 13: the R's leg and bowl stand 28 units off the T's bar at Bold and Black, and the measure still closed them (Regular's -23 eases to Sans's -10).
# Round 24, the italic: signs that met its descending f, a slash's foot under a T's bar or a diagonal, and E's arms over the next capital's foot,
# at Bold and Black. (Thin, Regular, Black[, more at opsz 48]), units.
import kern as _kern  # noqa: E402

_kern.CHAR_GLYPH.update({'\\': 'backslash', '_': 'underscore', '~': 'asciitilde'})  # the engine's table has no names for them
KERN_OVERRIDES = {
    'upright': {'RT': (None, -10, 14)},
    'italic': {
        '\\f': (0, 0, 12), '_f': (0, 4, 18), '*f': (0, 0, 14), '&f': (0, 0, 6, 12), 'f}': (None, None, -8), 'f\\': (0, 0, 16),
        '/T': (0, 0, 14), '/W': (0, 0, 6), '/Y': (0, 0, 6), 'X\\': (0, 0, 13), 'V\\': (0, 0, 9), 'W\\': (0, 0, 8), 'Y\\': (0, 0, 5),
        'EX': (0, 0, 9), 'EA': (0, 0, 6), '&–': (0, 0, 20), '&—': (0, 0, 20), '~–': (0, 0, 14), '~—': (0, 0, 14), '\\_': (0, 0, 16),
        'αλ': (0, 0, 16), 'ιλ': (0, 8, None),  # άλλο, φίλος
    },
}


# The engine opens these to 18 units, but at Bold and Black it reckons the optical size opens them more than it does, as with Tř
# (kern.PAIR_BLACK_MORE): at opsz 48 the italic's Τᾶ and Γᾶ touched (and lì kept 11 at Bold). (Bold, Black), units more.
IT_MORE = {('Τ', 'ᾶ'): (14, 18), ('Γ', 'ᾶ'): (16, 24), ('“', 'ї'): (3, 3), ('“', 'ï'): (3, 3)}
IT_GRAVE_MORE = 3
_pair_fixes, _acute_fix = _kern.pair_fixes, _kern.acute_fix


def _italic_heavy(o):
    loc = getattr(o, 'loc', {})
    return o.p.italic and loc.get('opsz', 14) == 14 and loc.get('wght', 400) > 400


def _pair_fixes_italic(o, have):
    out = _pair_fixes(o, have)
    if not _italic_heavy(o):
        return out
    more = {(o.cmap[ord(a)], o.cmap[ord(b)]): v[o.loc['wght'] == 900] for (a, b), v in IT_MORE.items()}
    return [(a, b, v + more.get((a, b), 0)) for a, b, v in out]


def _acute_fix_italic(o, tailed):
    out = _acute_fix(o, tailed)
    # the engine gives l and ì no room of their own here: they are clear at Black, and short only between
    return out + [(tailed, [o.cmap[ord('ì')]], IT_GRAVE_MORE if _italic_heavy(o) else 0)] if o.p.italic else out


_kern.pair_fixes, _kern.acute_fix = _pair_fixes_italic, _acute_fix_italic

# Round 18: the ampersand's leg. The engine starts it on the loop's lower left where an ellipse runs tangent to it; this family's loop is
# squarer (SQUARE), so that point lay inside the loop's line and a corner of the leg's end stood in the counter as a tooth, at every weight.
# It starts on the loop as drawn.
_amp = _GL.GLYPHS['ampersand'][1]


@_hooks.override('ampersand')
def _ampersand(g, p):
    _amp(g, p)
    loop, leg = g.strokes[:2]
    kind, start, foot = leg.segs[0]
    # every point of the loop's lower left, and the one the line from the foot touches: the furthest to the leg's left
    pts = [_GL.seg_point(sg, i / 64) for sg in loop.segs for i in range(64)]
    dx, dy = foot[0] - start[0], foot[1] - start[1]
    side = lambda q: (dx * (q[1] - foot[1]) - dy * (q[0] - foot[0]))  # noqa: E731
    leg.segs = [(kind, min(pts, key=side), foot)]
    # Round 21: from Thin to Medium its left corner stood out of the loop as a nick. It starts narrower, inside the loop's own stroke
    k0, k1 = leg.taper
    thin, full = AMP_LEG_START
    leg.taper = (k0 * (full + (thin - full) * max(0.0, (400 - p.wght) / 300)), k1)


AMP_LEG_START = (0.82, 0.97)  # at Thin (whose hairline needs a whole unit less to survive the rounding), and from Regular up


# Round 21: ẞ. Narrowed, Bold's and Black's foot ran into the stem and the diagonal's end touched it: two closed counters, a B. The foot and
# the bowl's bar stand off the stem by a share of the pen, the diagonal's end holds the bar's (which stood beside it as a step), and the
# pen is lighter where three strokes stack.
ESZETT_PEN, ESZETT_ARM, ESZETT_FOOT = 0.12, 0.12, (0.04, 0.4)  # at Black: the pen's loss, and shares of the width (the foot: of the pen too) to the right


@_hooks.override('uni1E9E')
def _eszett_capital(g, p):
    b = _GL.black_share(p)
    w = p.Hw * (1.0 + 0.08 * p.heavy + 0.04 * b)
    V, H = p.V * (1 - ESZETT_PEN * b), p.H * (1 - ESZETT_PEN * b)
    pen = (V, H)
    if p.italic:  # as flat_pen, at every weight: its bars stood 3 units over the capitals and under the baseline
        c = _GL.pen_thickness((1.0, 0.0), 1.0, 0.0, p.slant)
        pen = (V, (H - V * c) / (1 - c))
    a, yt = V / 2, p.cap - H / 2
    rc = w * 0.3
    xr = w * 0.88
    g.stroke([_GL.L((a, 0), (a, yt - rc))] + g.arc(a + rc, yt - rc, rc, rc, 180, 90) + [_GL.L((a + rc, yt), (xr, yt))], caps=('b', 'b'), pen=pen)
    ym = p.cap * (0.56 - 0.04 * p.heavy)
    x = w * (0.42 + ESZETT_ARM * b)
    g.diag(xr, yt, x, ym - H / 2, 'r', 'c', ws=0.95 * (1 - ESZETT_PEN * b), caps=('h', 'h'), exact=(True, False))  # exact: the italic's end stood out past the bar's
    ry = (ym - H / 2) / 2
    rx = min(ry * 1.1, (w - V / 2 - w * 0.38) * 0.85)
    cx = w - V / 2 - rx
    g.stroke([_GL.L((x, ym), (cx, ym))] + g.arc(cx, (ym + H / 2) / 2, rx, ry, 90, -90) + [_GL.L((cx, H / 2), (w * 0.26 + (w * ESZETT_FOOT[0] + V * ESZETT_FOOT[1]) * b, H / 2))], caps=('b', 'b'), pen=pen)
    g.ht = 'c'
    g.sb = (1, 0.6)


# Round 23: the ellipsis kept the full-size dot, which the full stop trims (glyphs.period_dot): 124 units against 114 at Regular, and at Black
# three dots 47 units apart read as a bar. Its dots are the full stop's, smaller still at Black, on the pitch and advance they had.
ELLIPSIS_BLACK = 0.1  # share of the dot Black loses


@_hooks.override('ellipsis')
def _ellipsis(g, p):
    d = _GL.period_dot(p) * (1 - ELLIPSIS_BLACK * _GL.black_share(p))
    for i in range(3):
        g.dot(d / 2 + i * (p.dot + p.S * 1.4), 0, d)
    sb = 0.9 + (p.dot - d) / 2 / p.S
    g.sb = (sb, sb)


# The bullet: Sans's, on letters 0.8 as wide, was 1.4 to 1.5 times as wide as Roboto Condensed's. It keeps its advance.
BULLET = (1.0, 0.88, 0.78)  # its diameter at Thin, Regular, Black, as a share of Sans's
R_BULLET = 1.34  # Sans's diameter, Black over Regular
_bullet_sans = _GL.GLYPHS['bullet'][1]


@_hooks.override('bullet')
def _bullet(g, p):
    f = by_weight(p, BULLET, R_BULLET)
    _bullet_sans(g, p)
    cy = p.xh * 0.5
    d = p.dot * 1.5 * (1.5 - 0.3 * p.heavy)
    from geom import transform_contour

    g.raw[:] = [transform_contour(c, lambda q: (q[0] * f, cy + (q[1] - cy) * f)) for c in g.raw]
    sb = 0.8 + d * (1 - f) / 2 / p.S
    g.sb = (sb, sb)


# The raised signs were the letters scaled, their strokes too: at Bold and Black ™ had 1.7 times Roboto Condensed's ink, ª filled in and
# touched a 1 before it. As the engine's small figures, they are drawn at a weight of their own (master's weight -> theirs).
TM_K, TM_WGHT = 0.42, [(100, 240), (400, 500), (900, 760)]  # was 0.5: Roboto Condensed's is 0.37 of the cap height
ORD_K, ORD_WGHT = 0.7, [(100, 150), (400, 430), (900, 700)]
ORD_OPEN = 10  # units added on each side at Black


def _raised(*a):
    import sys

    sys.modules['__main__'].raised(*a)


def _raised_signs(o):
    p = o.p
    _raised(o, 'trademark', ('T', 'M'), TM_K, TM_WGHT, lambda q: q.cap, p.S)
    o.cmap[0x2122] = 'trademark'
    for name, letter in (('ordfeminine', 'a'), ('ordmasculine', 'o')):
        _raised(o, name, (letter,), ORD_K, ORD_WGHT, lambda q: q.xh, p.S * 0.3, ORD_OPEN * _GL.black_share(p))


# Glyphs of their own, so the engine gives them a place in the font: master() draws them in place of the engine's composites
RAISED = ('trademark', 'ordfeminine', 'ordmasculine')
for _n in RAISED:
    _GL.glyph(_n)(lambda g, p: g.dot(0, 0))

_master = master


def _keep_raised():
    # build.mid_master composes Bold again after interpolating it, without master(): the engine's ™ ª º came back with their old advances
    import sys

    B = sys.modules['__main__']
    compose = B.add_composites
    if getattr(compose, 'keeps_raised', False):
        return

    def add_composites(o):
        adv = {n: o.adv[n] for n in RAISED}
        compose(o)
        o.adv.update(adv)
        for n in RAISED:
            o.comps.pop(n, None)

    add_composites.keeps_raised = True
    B.add_composites = add_composites


def master(o):
    _master(o)
    _raised_signs(o)
    _keep_raised()


# Round 30: the curly quotes, drawn apart from the comma. As the comma raised they were 1.5 times as wide as Roboto Condensed's at Black, in a
# stroke 1.5 times as heavy, and "it's" and "don't" opened around them. Each mark is a head about a stem wide whose tail bends left to a cut tip.
# (Thin, Regular, Black):
QUOTE_STEM = (1.15, 1.1, 0.8)  # the head's width, in stems
QUOTE_LEN = (200, 244, 266)  # top to tip, units
QUOTE_SWING = (30, 34, 30)  # units the tip stands left of the head's own left edge
QUOTE_TIP = (0.5, 0.33, 0.3)  # where the tip's cut ends, in head widths from the head's left edge
QUOTE_SB = (0.64, 0.64, 1.04)  # each sidebearing, in S (the comma's 0.9)
QUOTE_PITCH = (96, 148, 196)  # from one mark of a pair to the next, units
QUOTE_RISE = 8  # the turned quotes stand this much over the cap height: their thin tips look lower
DOT_LIFT = 18  # the white under the i and j dots, units more: 68 against Roboto Condensed's 89 closed below 16 px


def _at(p, f):
    return f[1] + (f[0] - f[1]) * max(0.0, (400 - p.wght) / 300) + (f[2] - f[1]) * _GL.black_share(p)


@_GL.glyph('quoteright')
def _quote(g, p):
    w, ln, top = p.V * _at(p, QUOTE_STEM), _at(p, QUOTE_LEN), p.cap
    L, out, foot = _GL.L, -_at(p, QUOTE_SWING), top - ln
    cut, left = (w * _at(p, QUOTE_TIP), foot), (out, foot + (w * _at(p, QUOTE_TIP) - out) * 0.45)
    n0, n1 = top - ln * 0.42, top - ln * 0.36  # where the left and right edges leave the vertical
    g.raw.append(_GL.orient([L((w, top), (0, top)), L((0, top), (0, n0)), ('C', (0, n0), (0, n0 - (n0 - left[1]) * 0.5), (out * 0.45, left[1] + (n0 - left[1]) * 0.22), left),
                             L(left, cut), ('C', cut, (w * 0.72, foot + ln * 0.14), (w, n1 - (n1 - foot) * 0.5), (w, n1)), L((w, n1), (w, top))], outer=True))
    g.sb = (_at(p, QUOTE_SB),) * 2
    g.ht = 'c'


def _quotes(o, adv):
    """The quotes built from the mark, in place of the engine's commas."""
    p, Q = o.p, 'quoteright'
    o.comps.pop(Q, None)
    o.adv[Q] = adv
    pitch = round(_at(p, QUOTE_PITCH))
    _, tip, _, top = o.bounds[Q]
    turned, low = p.cap + tip + QUOTE_RISE, p.dot - top
    for name, parts, more in (('quoteleft', [(adv, turned, -1)], 0), ('quotedblleft', [(adv, turned, -1), (adv + pitch, turned, -1)], pitch),
                              ('quotedblright', [(0, 0, 1), (pitch, 0, 1)], pitch), ('quotesinglbase', [(0, low, 1)], 0),
                              ('quotedblbase', [(0, low, 1), (pitch, low, 1)], pitch)):
        o.comps[name] = [(Q, *at) for at in parts]
        o.adv[name] = adv + more
    for name, of, part in (('uni02BB', 'quoteleft', (Q, adv, turned, -1)), ('uni02BC', Q, (Q, 0, 0, 1))):  # the engine has made them commas
        o.comps[name], o.adv[name] = [part], o.adv[of]
    x = adv - round(p.S * 0.4)
    o.comps['napostrophe'] = [(Q, 0, 0, 1), ('n', x, 0, 1)]
    o.adv['napostrophe'] = x + o.adv['n']


def _own_composites():
    # before the first master is composed (glyph() asks), as build.mid_master composes Bold a second time, without master()
    import sys

    B = sys.modules['__main__']
    if getattr(B, 'condensed_quotes', False):  # kept on the module: _keep_raised wraps this wrapper, and a second one would lift the dots twice
        return
    B.condensed_quotes, compose = True, B.add_composites

    _small_figures(B)

    def add_composites(o):
        adv, lift = o.adv['quoteright'], _GL.lift_dots
        up = 0 if o.p.opsz == 8 and not o.p.italic else DOT_LIFT  # the engine lifts the upright's Caption dot already
        _GL.lift_dots = lambda p: lift(p) - up  # compose takes this off the accent's height: the i dot rises, ż's stays
        try:
            compose(o)
        finally:
            _GL.lift_dots = lift
        _quotes(o, adv)
        _fractions(o)

    B.add_composites = add_composites


_glyph_sb = glyph


def glyph(g, p, name):
    if name == 'quoteright':
        _own_composites()
    _glyph_sb(g, p, name)


# Round 30: the quotes' pairs, against Roboto Condensed's white (Thin, Regular, Black), both styles. The engine measures few of them: .” and ,”
# had none, ’s neither, while ’a ’o and “J closed until they all but met.
def _quote_kerns():
    out = {a + q: v for a in ',.…' for q, v in {'’': (-65, -62, -80), '”': (-65, -62, -80), "'": (-65, -58, -72), '"': (-65, -58, -72)}.items()}
    out.update({a + '’': (-30, -25, -26) for a in 'nmh'})
    out.update({a + "'": (-30, -22, -18) for a in 'nmh'})
    out.update({'’' + b: (-14, -12, -14) for b in 'dcegq'})
    out.update({'’s': (-25, -26, -30), "'s": (-22, -18, -16), 'e’': (-18, -15, -12), '’a': (-20, -14, -12), '’o': (-35, -28, -24),
                '“g': (-18, -18, -8), '“s': (-22, -22, -14), '“a': (-16, -12, -6), '“J': (-20, -15, -8), '‘J': (-20, -15, -8)})
    # the narrower quotes stand further from a dash than they did
    out.update({k: (20, 25, 20) for k in ('—”', '“—', '”—', '—’', '’—')})
    return out


_kern.CHAR_GLYPH['…'] = 'ellipsis'
for _style in KERN_OVERRIDES.values():
    _style.update(_quote_kerns())


# Round 31: ¹ ² ³, the fractions and the other small figures had 0.84-0.9 of Roboto Condensed's stroke in a figure 1.17 times as tall, and ½ stood
# 1.2 (Regular) to 1.46 times (Black) as wide: every figure in one cell, a long slash between them. Smaller, drawn at a heavier weight, with a
# ¹ that has no empty cell around it and a short, steep slash the figures tuck in beside.
SMALL_K = 0.59  # of the full figures (Sans 0.64, Roboto Condensed's 0.55)
SMALL_WGHT = [(100, 180), (400, 620), (900, 900)]  # (weight, drawn from)
SMALL_PEN = 1.12  # Black's pen on top of that: no heavier weight to draw from
SMALL_OPEN = (10, 12, 4)  # units added to each one's advance
SMALL_ONE = (0.55, 0.55, 0.5)  # share of the white beside ¹ in its cell that it keeps
FRAC_RUN, FRAC_PEN = 0.34, (0.9, 0.8, 0.55)  # the slash's run, of the cap height, and its pen in stems
FRAC_TUCK = (40, 50, 72)  # units the slash's advance is short of its ink on each side


def _small_figures(B):
    B.SMALL_K, B.SMALL_WGHT = _hooks.small = SMALL_K, SMALL_WGHT
    draw, P = B.small_figures, B.P

    def heavier(**kw):
        p = P(**kw)
        k = 1 + (SMALL_PEN - 1) * _GL.black_share(p)
        p.V, p.H = p.V * k, p.H * k
        return p

    def small_figures(o):
        B.P = heavier if o.p.wght > 400 else P  # the drawings small_figures asks for
        try:
            draw(o)
        finally:
            B.P = P
        for n in [n for n in o.contours if n.endswith('.sups')]:
            x0, y0, x1, y1 = o.bounds[n]
            keep = _at(o.p, SMALL_ONE) if n == 'one.sups' else 1
            left, right = (round(white * keep + _at(o.p, SMALL_OPEN) / 2 - white) for white in (x0, o.adv[n] - x1))
            o.contours[n] = [B.transform_contour(c, lambda q, left=left: (q[0] + left, q[1])) for c in o.contours[n]]
            o.bounds[n], o.topleft[n], o.adv[n] = (x0 + left, y0, x1 + left, y1), o.topleft[n] + left, o.adv[n] + left + right

    B.small_figures = small_figures


def _fractions(o):
    """¼ ½ ¾ and the others as `frac` sets them, each figure on its own advance (the engine gives every one ¹'s)."""
    for parts, name in [(c, n) for n, c in o.comps.items() if len(c) == 3 and c[1][0] == 'fraction']:
        x, out = 0, []
        for part, _, dy, k in parts:
            out.append((part, x, dy, k))
            x += o.adv[part]
        o.comps[name], o.adv[name] = out, x


@_hooks.override('fraction')
def _fraction(g, p):
    g.diag(0, 0, p.cap * FRAC_RUN, p.cap, 'l', 'r', ws=_at(p, FRAC_PEN))
    g.sb = (-_at(p, FRAC_TUCK) / p.S,) * 2
    g.ht = 'c'


# Round 31: at Black the $'s S had 0.88 of the 5's stroke (Roboto Condensed's 0.98), and the ₩'s strokes fell under half a stem from 700 up.
DOLLAR_W, DOLLAR_PEN, DOLLAR_BOWL, DOLLAR_BAR = 0.07, 0.97, 0.06, 0.45  # what Black adds to its width; its pen; its upper bowl; what the bar loses


@_hooks.override('dollar')
def _dollar(g, p):
    w, k = _GL.fw(p) * (0.98 + DOLLAR_W * p.heavy), 1 - (1 - DOLLAR_PEN) * p.heavy
    _GL._S(g, p, w, p.cap, p.ov, pen=(p.V * k, p.H * k), bowl=DOLLAR_BOWL)
    g.line((w * 0.52, -p.ov - 90), (w * 0.52, p.cap + p.ov + 90), w=p.V * (0.72 - DOLLAR_BAR * p.heavy))
    g.tab = True
    g.ht = 'c'


WON_W = (1.06, 1.06, 1.08)  # its width, in figures
WON_OUT, WON_IN = (0.84, 0.74, 0.58), (0.84, 0.74, 0.375)  # its outer and inner strokes, in stems: the outer two have room
WON_APEX = (0.9, 0.9, 1.0)  # its middle tip, of the cap height
WON_BAR, WON_BAR_PEN = (0.5, 0.5, 0.58), (0.85, 0.85, 0.5)  # the middle of its bar, of the cap height, and its pen


@_hooks.override('uni20A9')
def _won(g, p):
    w, apex, hb = _GL.fw(p) * _at(p, WON_W), p.cap * _at(p, WON_APEX), p.H * _at(p, WON_BAR_PEN)
    for x0, x1, a in ((0, 0.26, 'l'), (0.5, 0.26, 'c'), (0.5, 0.74, 'c'), (1, 0.74, 'r')):
        g.diag(w * x0, apex if x0 == 0.5 else p.cap, w * x1, 0, a, 'c', ws=_at(p, WON_IN if x0 == 0.5 else WON_OUT))
    g.hbar(0, w, p.cap * _at(p, WON_BAR) - hb / 2, h=hb)
    g.tab = True
    g.ht = 'c'
