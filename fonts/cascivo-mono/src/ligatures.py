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
# Round 16: shift operators, ranges, null-safety, increment, comments, compound assignment


def _shift_strokes(g, dx):
    """Shift all strokes in g horizontally by dx units."""
    for st in g.strokes:
        st.segs = [(sg[0],) + tuple((pt[0] + dx, pt[1]) for pt in sg[1:]) for sg in st.segs]


def _chevron_shift(g, p, base_name, dx):
    """Draw a </> chevron shifted horizontally by dx. Used for <<, >>, <<<, >>>, <>."""
    import copy
    import glyphs as GL
    q = copy.copy(p)
    orig = GL.GLYPHS[base_name][1]
    orig(g, q)
    _shift_strokes(g, dx)
    g.tab = True


def _less_ligR(g, p):
    """First < of <<: chevron shifted right toward the cell edge."""
    _chevron_shift(g, p, 'less', 100)


def _less_ligL(g, p):
    """Second < of <<: chevron shifted left toward the cell edge."""
    _chevron_shift(g, p, 'less', -100)


def _less_ligM(g, p):
    """Middle < of <<<: chevron stays centered."""
    _chevron_shift(g, p, 'less', 0)


def _greater_ligR(g, p):
    """First > of >>: chevron shifted right toward the cell edge."""
    _chevron_shift(g, p, 'greater', 100)


def _greater_ligL(g, p):
    """Second > of >>: chevron shifted left toward the cell edge."""
    _chevron_shift(g, p, 'greater', -100)


def _greater_ligM(g, p):
    """Middle > of >>>: chevron stays centered."""
    _chevron_shift(g, p, 'greater', 0)


def _dot_shift(g, p, dx):
    """Draw a period dot shifted horizontally by dx. Used for .., ..., ?.."""
    d = p.dot
    cx = W * 0.5 + dx
    g.dot(cx, d / 2)
    g.tab = True


def _period_ligR(g, p):
    """First dot of .. or ...: shifted right."""
    _dot_shift(g, p, 130)


def _period_ligM(g, p):
    """Middle dot of ...: centered."""
    _dot_shift(g, p, 0)


def _period_ligL(g, p):
    """Last dot of .. or ...: shifted left."""
    _dot_shift(g, p, -130)


def _question_shift(g, p, dx):
    """Draw a ? shifted horizontally by dx. Used for ??, ?.."""
    import copy
    import glyphs as GL
    q = copy.copy(p)
    orig = GL.GLYPHS['question'][1]
    orig(g, q)
    _shift_strokes(g, dx)
    g.tab = True


def _question_ligR(g, p):
    """First ? of ?? or ?.: shifted right."""
    _question_shift(g, p, 100)


def _question_ligL(g, p):
    """Second ? of ??: shifted left."""
    _question_shift(g, p, -100)


def _plus_shift(g, p, dx):
    """Draw a + shifted horizontally by dx. Used for ++, +=."""
    import copy
    import glyphs as GL
    q = copy.copy(p)
    orig = GL.GLYPHS['plus'][1]
    orig(g, q)
    _shift_strokes(g, dx)
    g.tab = True


def _plus_ligR(g, p):
    """First + of ++ or +=: shifted right."""
    _plus_shift(g, p, 100)


def _plus_ligL(g, p):
    """Second + of ++: shifted left."""
    _plus_shift(g, p, -100)


def _asterisk_shift(g, p, dx):
    """Draw a * shifted horizontally by dx. Used for **, */, /*."""
    import copy
    import glyphs as GL
    q = copy.copy(p)
    orig = GL.GLYPHS['asterisk'][1]
    orig(g, q)
    _shift_strokes(g, dx)
    g.tab = True


def _asterisk_ligR(g, p):
    """First * of ** or */: shifted right."""
    _asterisk_shift(g, p, 100)


def _asterisk_ligL(g, p):
    """Second * of ** or /*: shifted left."""
    _asterisk_shift(g, p, -100)


def _colon_ligM(g, p):
    """Middle colon of ::: dots centered."""
    cx = W * 0.5
    g.dot(cx, _axis(p) + 120)
    g.dot(cx, _axis(p) - 120)
    g.tab = True


def _slash_ligM(g, p):
    """Middle slash of ///: centered."""
    g.diag(W * 0.20, -150, W * 0.80, 800, 'l', 'r', ws=0.8)
    g.tab = True


def _bar_ligM(g, p):
    """Middle bar of |||: centered."""
    x = W * 0.5
    g.line((x, -190), (x, 850), w=p.V * 0.74)
    g.tab = True


def _plus_ligM(g, p):
    """Middle + of +++: centered."""
    _plus_shift(g, p, 0)


def _asterisk_ligM(g, p):
    """Middle * of ***: centered."""
    _asterisk_shift(g, p, 0)


def _glyph_shift(g, p, base_name, dx):
    """Draw any stroke-built glyph shifted horizontally by dx. Generic helper for www, %%, <~~, etc."""
    import copy
    import glyphs as GL
    q = copy.copy(p)
    orig = GL.GLYPHS[base_name][1]
    orig(g, q)
    _shift_strokes(g, dx)
    g.tab = True


def _w_ligR(g, p):
    """First w of www: shifted right."""
    _glyph_shift(g, p, 'w', 80)


def _w_ligM(g, p):
    """Middle w of www: centered."""
    _glyph_shift(g, p, 'w', 0)


def _w_ligL(g, p):
    """Last w of www: shifted left."""
    _glyph_shift(g, p, 'w', -80)


def _percent_ligR(g, p):
    """First % of %%: shifted right."""
    _glyph_shift(g, p, 'percent', 80)


def _percent_ligL(g, p):
    """Second % of %%: shifted left."""
    _glyph_shift(g, p, 'percent', -80)


def _asciitilde_ligR(g, p):
    """First ~ of <~~ or ~>: shifted right."""
    _glyph_shift(g, p, 'asciitilde', 80)


def _asciitilde_ligM(g, p):
    """Middle ~ of <~~: centered."""
    _glyph_shift(g, p, 'asciitilde', 0)


def _asciitilde_ligL(g, p):
    """Last ~ of <~~ or <~: shifted left."""
    _glyph_shift(g, p, 'asciitilde', -80)


def _ampersand_ligR(g, p):
    """First & of && or &&=: shifted right toward the cell edge.
    Shift is modest (40) because the ampersand is already ~525 units wide;
    a larger shift overflowed the cell at Black."""
    _glyph_shift(g, p, 'ampersand', 40)


def _ampersand_ligL(g, p):
    """Second & of && or &&=: shifted left toward the cell edge."""
    _glyph_shift(g, p, 'ampersand', -40)


def _exclam_ligR(g, p):
    """! of <!--: shifted right (the exclamation inside the comment opener)."""
    import copy
    import glyphs as GL
    q = copy.copy(p)
    orig = GL.GLYPHS['exclam'][1]
    orig(g, q)
    _shift_strokes(g, 80)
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
    'greater.ligR': ('greater', _greater_ligR),
    'greater.ligL': ('greater', _greater_ligL),
    'greater.ligM': ('greater', _greater_ligM),
    'less.ligArrow': ('less', _less_ligArrow),
    'less.ligDArrow': ('less', _less_ligDArrow),
    'less.ligEq': ('less', _less_ligEq),
    'less.ligR': ('less', _less_ligR),
    'less.ligL': ('less', _less_ligL),
    'less.ligM': ('less', _less_ligM),
    'exclam.ligSlash': ('exclam', _exclam_ligSlash),
    'exclam.ligR': ('exclam', _exclam_ligR),
    'slash.ligR': ('slash', _slash_ligR),
    'slash.ligL': ('slash', _slash_ligL),
    'slash.ligM': ('slash', _slash_ligM),
    'colon.ligR': ('colon', _colon_ligR),
    'colon.ligL': ('colon', _colon_ligL),
    'colon.ligM': ('colon', _colon_ligM),
    'bar.ligR': ('bar', _bar_ligR),
    'bar.ligL': ('bar', _bar_ligL),
    'bar.ligM': ('bar', _bar_ligM),
    'bar.ligPipeR': ('bar', _bar_ligPipeR),
    'bar.ligPipeL': ('bar', _bar_ligPipeL),
    'period.ligR': ('period', _period_ligR),
    'period.ligM': ('period', _period_ligM),
    'period.ligL': ('period', _period_ligL),
    'question.ligR': ('question', _question_ligR),
    'question.ligL': ('question', _question_ligL),
    'plus.ligR': ('plus', _plus_ligR),
    'plus.ligL': ('plus', _plus_ligL),
    'plus.ligM': ('plus', _plus_ligM),
    'asterisk.ligR': ('asterisk', _asterisk_ligR),
    'asterisk.ligL': ('asterisk', _asterisk_ligL),
    'asterisk.ligM': ('asterisk', _asterisk_ligM),
    'w.ligR': ('w', _w_ligR),
    'w.ligM': ('w', _w_ligM),
    'w.ligL': ('w', _w_ligL),
    'percent.ligR': ('percent', _percent_ligR),
    'percent.ligL': ('percent', _percent_ligL),
    'asciitilde.ligR': ('asciitilde', _asciitilde_ligR),
    'asciitilde.ligM': ('asciitilde', _asciitilde_ligM),
    'asciitilde.ligL': ('asciitilde', _asciitilde_ligL),
    'ampersand.ligR': ('ampersand', _ampersand_ligR),
    'ampersand.ligL': ('ampersand', _ampersand_ligL),
}

# sequence -> [variant name per position]
SEQUENCES = {
    # Round 15: arrows and comparisons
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
    # Round 16: shift operators
    '<<': ['less.ligR', 'less.ligL'],
    '>>': ['greater.ligR', 'greater.ligL'],
    '<<<': ['less.ligR', 'less.ligM', 'less.ligL'],
    '>>>': ['greater.ligR', 'greater.ligM', 'greater.ligL'],
    '<>': ['less.ligR', 'greater.ligL'],
    # Round 16: ranges and spread
    '..': ['period.ligR', 'period.ligL'],
    '...': ['period.ligR', 'period.ligM', 'period.ligL'],
    # Round 16: null safety
    '??': ['question.ligR', 'question.ligL'],
    '?.': ['question.ligR', 'period.ligL'],
    # Round 16: increment and exponent
    '++': ['plus.ligR', 'plus.ligL'],
    '**': ['asterisk.ligR', 'asterisk.ligL'],
    # Round 16: comments
    '/*': ['slash.ligR', 'asterisk.ligL'],
    '*/': ['asterisk.ligR', 'slash.ligL'],
    '///': ['slash.ligR', 'slash.ligM', 'slash.ligL'],
    # Round 16: compound assignment
    '+=': ['plus.ligR', 'equal.ligL'],
    '-=': ['hyphen.ligR', 'equal.ligL'],
    '*=': ['asterisk.ligR', 'equal.ligL'],
    '/=': ['slash.ligR', 'equal.ligL'],
    # Round 16: cons and assignment
    ':::': ['colon.ligR', 'colon.ligM', 'colon.ligL'],
    ':=': ['colon.ligR', 'equal.ligL'],
    # Round 16: triple bar
    '|||': ['bar.ligR', 'bar.ligM', 'bar.ligL'],
    # Round 16: long arrows
    '->>': ['hyphen.ligR', 'greater.ligArrow', 'greater.ligArrow'],
    '-->': ['hyphen.ligR', 'hyphen.ligB', 'greater.ligArrow'],
    # Round 19: decrement and triple operators
    '--': ['hyphen.ligR', 'hyphen.ligL'],
    '---': ['hyphen.ligR', 'hyphen.ligB', 'hyphen.ligL'],
    '+++': ['plus.ligR', 'plus.ligM', 'plus.ligL'],
    '***': ['asterisk.ligR', 'asterisk.ligM', 'asterisk.ligL'],
    # Round 19: long double arrow
    '==>': ['equal.ligR', 'equal.ligB', 'greater.ligDArrow'],
    # Round 19: range and Elvis operators
    '..<': ['period.ligR', 'period.ligL', 'less.ligL'],
    '?:': ['question.ligR', 'colon.ligL'],
    '::=': ['colon.ligR', 'colon.ligL', 'equal.ligL'],
    # Round 19: HTML comment open
    '<!--': ['less.ligR', 'exclam.ligR', 'hyphen.ligB', 'hyphen.ligL'],
    # Round 19: URL
    'www': ['w.ligR', 'w.ligM', 'w.ligL'],
    # Round 19: percent operators
    '%%': ['percent.ligR', 'percent.ligL'],
    # Round 19: custom operators (Haskell/Scala)
    '<~~': ['less.ligR', 'asciitilde.ligM', 'asciitilde.ligL'],
    '~>': ['asciitilde.ligR', 'greater.ligArrow'],
    '<~': ['less.ligR', 'asciitilde.ligL'],
    # Round 19: logical assignment
    '||=': ['bar.ligR', 'bar.ligL', 'equal.ligL'],
    '&&=': ['ampersand.ligR', 'ampersand.ligL', 'equal.ligL'],
    # Round 19: drawn && (was reposition-only)
    '&&': ['ampersand.ligR', 'ampersand.ligL'],
}

# sequences that keep the round-13 reposition-only behaviour (no drawn variant)
REPOSITION_ONLY = set()  # round 19: && now has drawn variants; nothing left reposition-only


def register():
    """Register every variant as a glyph (no codepoint: reachable only via calt)."""
    import glyphs as GL

    for name, (base, fn) in VARIANTS.items():
        if name not in GL.GLYPHS:
            GL.glyph(name)(fn)
