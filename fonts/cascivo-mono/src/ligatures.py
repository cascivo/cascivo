"""Drawn cell-preserving ligature variants for programmatic operators (round 15, COMPARISON-openmono.md B2).

Round 13's calt only repositions existing glyphs (`.nr`/`.nl` slide ink within each cell). This module
draws proper ligature shapes: bars extend to the cell edge, arrowheads meet the shaft from the next
cell, so `->` reads as one continuous arrow while every output glyph keeps its own 600 advance
(cursor, selection and column math stay exact).

Each variant is a draw function `(g, p) -> None` using the same glyph API and pen weights as the base
operators, so ligatures vary with weight exactly like the plain glyphs. Variants are registered without
a codepoint (reachable only through the `calt` feature) and named `<base>.lig<suffix>` where the suffix
describes the transformation (R = reaches right edge, L = reaches left edge, B = spans both, Arrow =
arrowhead, etc.). The same variant is shared by every sequence that needs that transformation.

Design references (ideas only, no outlines copied): Fira Code, JetBrains Mono, Cascadia Code.
The math axis is `p.cap * 0.42` (glyphs._mathy), the same axis the plain operators sit on.
"""

W = 600  # the one advance
EDGE = 0  # ink reaches this close to the cell edge on the connecting side


def _axis(p):
    return p.cap * 0.42


def _t(p):
    """Operator stroke thickness, matching glyphs._mathy."""
    from glyphs import MATH_BLACK
    return max(p.H * 0.95, 20) * (1 + MATH_BLACK * p.heavy)


def _eq_gap(p):
    """Half the gap between the equal's two bars (glyphs._equal)."""
    t = _t(p)
    return 294 * 0.17 + t / 2


# ---------------------------------------------------------------------------------------------
# hyphen variants: shaft of an arrow

def _hyphen_ligR(g, p):
    """Shaft reaching the RIGHT edge (first half of ->)."""
    cy, t = _axis(p), _t(p)
    x0 = W * 0.5 - (270 + p.V * 0.3) / 2
    g.hbar(x0, W - EDGE, cy - t / 2, h=t)
    g.tab = True


def _hyphen_ligL(g, p):
    """Shaft reaching the LEFT edge (second half of <-)."""
    cy, t = _axis(p), _t(p)
    x1 = W * 0.5 + (270 + p.V * 0.3) / 2
    g.hbar(EDGE, x1, cy - t / 2, h=t)
    g.tab = True


def _hyphen_ligB(g, p):
    """Shaft spanning the whole cell (middle of <->)."""
    cy, t = _axis(p), _t(p)
    g.hbar(EDGE, W - EDGE, cy - t / 2, h=t)
    g.tab = True


# ---------------------------------------------------------------------------------------------
# equal variants: double shaft

def _equal_ligR(g, p):
    """Double shaft reaching the RIGHT edge (first half of =>, ==)."""
    cy, t, gap = _axis(p), _t(p), _eq_gap(p)
    x0 = W * 0.5 - 294 / 2
    g.hbar(x0, W - EDGE, cy - gap - t / 2, h=t)
    g.hbar(x0, W - EDGE, cy + gap - t / 2, h=t)
    g.tab = True


def _equal_ligL(g, p):
    """Double shaft reaching the LEFT edge (second half of ==, <=)."""
    cy, t, gap = _axis(p), _t(p), _eq_gap(p)
    x1 = W * 0.5 + 294 / 2
    g.hbar(EDGE, x1, cy - gap - t / 2, h=t)
    g.hbar(EDGE, x1, cy + gap - t / 2, h=t)
    g.tab = True


def _equal_ligB(g, p):
    """Double shaft spanning the whole cell (middle of ===, <=>)."""
    cy, t, gap = _axis(p), _t(p), _eq_gap(p)
    g.hbar(EDGE, W - EDGE, cy - gap - t / 2, h=t)
    g.hbar(EDGE, W - EDGE, cy + gap - t / 2, h=t)
    g.tab = True


# ---------------------------------------------------------------------------------------------
# arrowheads: less/greater reshaped as arrow tips

def _greater_ligArrow(g, p):
    """Right-pointing arrowhead at the LEFT of the cell (second half of ->, <->, |>).
    The tip at x=EDGE meets the shaft from the previous cell. Like Fira Code and JetBrains
    Mono, the diagonal stroke's expansion overflows the nominal endpoint slightly (more at
    heavier weights); terminals render the overflow, which is what makes the join seamless."""
    cy, t = _axis(p), _t(p)
    h, xw = 130, 170
    g.line((EDGE, cy), (xw, cy + h), w=t, caps=('b', 'b'))
    g.line((EDGE, cy), (xw, cy - h), w=t, caps=('b', 'b'))
    g.tab = True


def _less_ligArrow(g, p):
    """Left-pointing arrowhead at the RIGHT of the cell (first half of <-, <->, <|)."""
    cy, t = _axis(p), _t(p)
    h, xw = 130, 170
    g.line((W - EDGE, cy), (W - xw, cy + h), w=t, caps=('b', 'b'))
    g.line((W - EDGE, cy), (W - xw, cy - h), w=t, caps=('b', 'b'))
    g.tab = True


def _greater_ligDArrow(g, p):
    """Double right-pointing arrowhead at the LEFT (second half of =>, <=>)."""
    cy, t = _axis(p), _t(p)
    h = 130
    for i, xw in enumerate((130, 230)):
        g.line((EDGE + i * 20, cy), (xw, cy + h), w=t, caps=('b', 'b'))
        g.line((EDGE + i * 20, cy), (xw, cy - h), w=t, caps=('b', 'b'))
    g.tab = True


def _less_ligDArrow(g, p):
    """Double left-pointing arrowhead at the RIGHT (first half of <=>)."""
    cy, t = _axis(p), _t(p)
    h = 130
    for i, xw in enumerate((130, 230)):
        g.line((W - EDGE - i * 20, cy), (W - xw, cy + h), w=t, caps=('b', 'b'))
        g.line((W - EDGE - i * 20, cy), (W - xw, cy - h), w=t, caps=('b', 'b'))
    g.tab = True


# ---------------------------------------------------------------------------------------------
# comparison operators: <= >=

def _less_ligEq(g, p):
    """Left half of <=: the < chevron with a bar below extending to the RIGHT edge."""
    cy, t, gap = _axis(p), _t(p), _eq_gap(p)
    h, xw = 130, 200
    g.line((xw, cy + h), (EDGE + 40, cy), w=t, caps=('b', 'b'))
    g.line((EDGE + 40, cy), (xw, cy - h), w=t, caps=('b', 'b'))
    g.hbar(EDGE + 40, W - EDGE, cy - gap - t / 2, h=t)
    g.tab = True


def _greater_ligEq(g, p):
    """Left half of >=: the > chevron with a bar below extending to the RIGHT edge."""
    cy, t, gap = _axis(p), _t(p), _eq_gap(p)
    h, xw = 130, 200
    g.line((W - xw, cy + h), (W - EDGE - 40, cy), w=t, caps=('b', 'b'))
    g.line((W - EDGE - 40, cy), (W - xw, cy - h), w=t, caps=('b', 'b'))
    g.hbar(EDGE, W - EDGE - 40, cy - gap - t / 2, h=t)
    g.tab = True


# ---------------------------------------------------------------------------------------------
# != !== : slash crossing the equal's bars

def _exclam_ligSlash(g, p):
    """First half of !=: a diagonal slash shifted RIGHT toward the cell edge, so its top
    tip meets the equal's bars in the next cell (the visual of a slash crossing =)."""
    cy, t = _axis(p), _t(p)
    r = 180
    cx = W * 0.5 + 100  # shifted right
    g.line((cx - r * 0.5, cy - r), (cx + r * 0.5, cy + r), w=t, caps=('b', 'b'))
    g.tab = True


def _equal_ligNe(g, p):
    """Second half of !=: the equal's bars shifted LEFT toward the cell edge, meeting the
    slash from the previous cell."""
    cy, t, gap = _axis(p), _t(p), _eq_gap(p)
    x0, x1 = W * 0.5 - 294 / 2 - 100, W * 0.5 + 294 / 2 - 100  # shifted left
    g.hbar(x0, x1, cy - gap - t / 2, h=t)
    g.hbar(x0, x1, cy + gap - t / 2, h=t)
    g.tab = True


# ---------------------------------------------------------------------------------------------
# // :: || : paired operators moved closer together

def _slash_ligR(g, p):
    """First slash of //: shifted right, top tip reaching the right edge."""
    g.diag(W * 0.30, -150, W - EDGE, 800, 'l', 'r', ws=0.8)
    g.tab = True


def _slash_ligL(g, p):
    """Second slash of //: shifted left, bottom tip reaching the left edge."""
    g.diag(EDGE, -150, W * 0.70, 800, 'l', 'r', ws=0.8)
    g.tab = True


def _colon_ligR(g, p):
    """First colon of ::: dots shifted right toward the cell edge."""
    cx = W * 0.5 + 130
    g.dot(cx, _axis(p) + 120)
    g.dot(cx, _axis(p) - 120)
    g.tab = True


def _colon_ligL(g, p):
    """Second colon of ::: dots shifted left toward the cell edge."""
    cx = W * 0.5 - 130
    g.dot(cx, _axis(p) + 120)
    g.dot(cx, _axis(p) - 120)
    g.tab = True


def _bar_ligR(g, p):
    """First bar of ||: shifted right toward the cell edge."""
    x = W * 0.5 + 140
    g.line((x, -190), (x, 850), w=p.V * 0.74)
    g.tab = True


def _bar_ligL(g, p):
    """Second bar of ||: shifted left toward the cell edge."""
    x = W * 0.5 - 140
    g.line((x, -190), (x, 850), w=p.V * 0.74)
    g.tab = True


# ---------------------------------------------------------------------------------------------
# |> <| : pipe operators

def _bar_ligPipeR(g, p):
    """Left half of |>: vertical bar with a horizontal stub reaching the RIGHT edge."""
    cy, t = _axis(p), _t(p)
    x = W * 0.30
    g.line((x, -190), (x, 850), w=p.V * 0.74)
    g.hbar(x, W - EDGE, cy - t / 2, h=t)
    g.tab = True


def _bar_ligPipeL(g, p):
    """Right half of <|: vertical bar with a horizontal stub reaching the LEFT edge."""
    cy, t = _axis(p), _t(p)
    x = W * 0.70
    g.line((x, -190), (x, 850), w=p.V * 0.74)
    g.hbar(EDGE, x, cy - t / 2, h=t)
    g.tab = True


# ---------------------------------------------------------------------------------------------
# registry: variant name -> (base glyph, draw function)
# The calt feature maps each (sequence, position) to one of these variants.

VARIANTS = {
    'hyphen.ligR': ('hyphen', _hyphen_ligR),
    'hyphen.ligL': ('hyphen', _hyphen_ligL),
    'hyphen.ligB': ('hyphen', _hyphen_ligB),
    'equal.ligR': ('equal', _equal_ligR),
    'equal.ligL': ('equal', _equal_ligL),
    'equal.ligB': ('equal', _equal_ligB),
    'equal.ligNe': ('equal', _equal_ligNe),
    'greater.ligArrow': ('greater', _greater_ligArrow),
    'greater.ligDArrow': ('greater', _greater_ligDArrow),
    'greater.ligEq': ('greater', _greater_ligEq),
    'less.ligArrow': ('less', _less_ligArrow),
    'less.ligDArrow': ('less', _less_ligDArrow),
    'less.ligEq': ('less', _less_ligEq),
    'exclam.ligSlash': ('exclam', _exclam_ligSlash),
    'slash.ligR': ('slash', _slash_ligR),
    'slash.ligL': ('slash', _slash_ligL),
    'colon.ligR': ('colon', _colon_ligR),
    'colon.ligL': ('colon', _colon_ligL),
    'bar.ligR': ('bar', _bar_ligR),
    'bar.ligL': ('bar', _bar_ligL),
    'bar.ligPipeR': ('bar', _bar_ligPipeR),
    'bar.ligPipeL': ('bar', _bar_ligPipeL),
}

# sequence -> [variant name per position]
SEQUENCES = {
    '->': ['hyphen.ligR', 'greater.ligArrow'],
    '=>': ['equal.ligR', 'greater.ligDArrow'],
    '<-': ['less.ligArrow', 'hyphen.ligL'],
    '<->': ['less.ligArrow', 'hyphen.ligB', 'greater.ligArrow'],
    '<=>': ['less.ligDArrow', 'equal.ligB', 'greater.ligDArrow'],
    '<=': ['less.ligEq', 'equal.ligL'],
    '>=': ['greater.ligEq', 'equal.ligL'],
    '!=': ['exclam.ligSlash', 'equal.ligNe'],
    '!==': ['exclam.ligSlash', 'equal.ligB', 'equal.ligNe'],
    '==': ['equal.ligR', 'equal.ligL'],
    '===': ['equal.ligR', 'equal.ligB', 'equal.ligL'],
    '//': ['slash.ligR', 'slash.ligL'],
    '::': ['colon.ligR', 'colon.ligL'],
    '||': ['bar.ligR', 'bar.ligL'],
    '|>': ['bar.ligPipeR', 'greater.ligArrow'],
    '<|': ['less.ligArrow', 'bar.ligPipeL'],
}

# sequences that keep the round-13 reposition-only behaviour (no drawn variant)
REPOSITION_ONLY = {'&&'}


def register():
    """Register every variant as a glyph (no codepoint: reachable only via calt)."""
    import glyphs as GL

    for name, (base, fn) in VARIANTS.items():
        if name not in GL.GLYPHS:
            GL.glyph(name)(fn)
