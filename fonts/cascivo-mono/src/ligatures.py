"""ss04: 56 operators drawn as one sign or set closer together, off by default (round 15; redrawn in round 22).

Two kinds of pieces, each in its own 600 cell, so cursor, selection and columns are those of plain text:

- Arrows, comparisons and rules are joined.py's `op.*` pieces, the ones ss03 uses: one drawing of an arrow in the font.
- The rest are the plain characters moved inside their cells: composites, so they follow every change of their base, lean with it in the
  italic and cost no outlines. A move is measured from the ink, not fixed: fixed ones ran + % w and & into each other.
"""

W = 600  # the one advance
GAP = 35  # white kept to the cell's edge on the side of the neighbour: a pair stands 2 GAP apart
REACH = 130  # the furthest a narrow sign (. : ? !) moves: closer, `::` is a block of four dots
CHEVRON = 90  # << and >> nest, so their boxes overlap

# variant -> (base glyph, how it moves: 'R' or 'L' = to that edge, leaving GAP; or units, the same at every weight)
VARIANTS = {f'{base}.lig{side}': (base, side) for base, sides in {
    'equal': 'L', 'hyphen': 'R', 'less': 'RL', 'greater': 'L', 'period': 'RL', 'question': 'RL', 'plus': 'RL', 'asterisk': 'RL',
    'asciitilde': 'RL', 'ampersand': 'RL', 'percent': 'RL', 'w': 'RL', 'colon': 'RL', 'bar': 'RL', 'slash': 'RL'}.items() for side in sides}
VARIANTS |= {f'{base}.nest{side}': (base, d) for base in ('less', 'greater') for side, d in (('R', CHEVRON), ('L', -CHEVRON))}
# before an =, which cannot come closer than its cell: the first two open up to its distance
VARIANTS |= {f'{base}.far{side}': (base, d) for base in ('colon', 'bar') for side, d in (('R', 170), ('L', -10))}
SLASH = (-20, 50)  # instead of GAP: only its tip reaches the edge, the middle is far from the neighbour. The italic's lean takes that room itself


def shift(name, x0, x1, italic=False):
    """Units the base's ink (x0 to x1 in its cell) moves for this variant."""
    base, how = VARIANTS[name]
    gap = SLASH[italic] if base == 'slash' else GAP
    if how == 'R':
        return min(REACH, max(0.0, W - gap - x1))
    if how == 'L':
        return -min(REACH, max(0.0, x0 - gap))
    return float(how)


# sequence -> the glyph at each position; '-' leaves the character as it is
SEQUENCES = {s: seq.split() for s, seq in {
    # arrows; -> => <- <-> <=> <= >= != !== == === come from joined.SEQS
    '->>': 'op.one.l op.one.through op.one.last', '-->': 'op.one.l op.one.m op.one.head', '==>': 'op.two.l op.two.m op.two.head',
    '--': 'op.one.l op.one.r', '---': 'op.one.l op.one.m op.one.r',
    '<!--': 'less.ligR - op.one.m op.one.r',
    '<~': 'less.ligR asciitilde.ligL', '~>': 'asciitilde.ligR greater.ligL', '<~~': 'less.ligR - asciitilde.ligL',
    '|>': 'bar.ligR greater.ligL', '<|': 'less.ligR bar.ligL', '<>': 'less.ligR greater.ligL',
    '<<': 'less.nestR less.nestL', '<<<': 'less.nestR - less.nestL', '>>': 'greater.nestR greater.nestL', '>>>': 'greater.nestR - greater.nestL',
    # pairs and triples
    '//': 'slash.ligR slash.ligL', '///': 'slash.ligR - slash.ligL', '/*': 'slash.ligR asterisk.ligL', '*/': 'asterisk.ligR slash.ligL',
    '::': 'colon.ligR colon.ligL', ':::': 'colon.ligR - colon.ligL', '||': 'bar.ligR bar.ligL', '|||': 'bar.ligR - bar.ligL',
    '&&': 'ampersand.ligR ampersand.ligL', '..': 'period.ligR period.ligL', '...': 'period.ligR - period.ligL',
    '..<': 'period.ligR period.ligL less.ligL', '??': 'question.ligR question.ligL', '?.': 'question.ligR period.ligL',
    '?:': 'question.ligR colon.ligL', '++': 'plus.ligR plus.ligL', '+++': 'plus.ligR - plus.ligL',
    '**': 'asterisk.ligR asterisk.ligL', '***': 'asterisk.ligR - asterisk.ligL', '%%': 'percent.ligR percent.ligL', 'www': 'w.ligR - w.ligL',
    # assignments
    '+=': 'plus.ligR equal.ligL', '-=': 'hyphen.ligR equal.ligL', '*=': 'asterisk.ligR equal.ligL', '/=': 'slash.ligR equal.ligL',
    ':=': 'colon.farR equal.ligL', '::=': 'colon.farR colon.farL equal.ligL', '||=': 'bar.farR bar.farL equal.ligL',
    '&&=': 'ampersand.ligR - equal.ligL',
}.items()}
