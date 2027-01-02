"""ss03: -> => <- <-> <=> == === != !== <= >= drawn as one sign across their cells, off by default.

Every character keeps its own 600 cell, so cursor, selection and columns are those of plain text: a sign is cut at the cell's edge and
its level strokes run OVER units past it, as the box lines do, so that no seam shows. The diagonals are cut exactly at the edge.
"""

import math

from geom import L, orient

W, OVER = 600, 8


def poly(*pts):
    return orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True)


def bar(x0, x1, y, t):
    return poly((x0, y - t / 2), (x0, y + t / 2), (x1, y + t / 2), (x1, y - t / 2))


def flip(cs):
    return [poly(*[(W - sg[1][0], sg[1][1]) for sg in c]) for c in cs]


def pieces(p, mathy):
    """name -> contours, in cell coordinates."""
    w, cy, t = mathy
    m = (W - w) / 2
    gap = w * 0.17 + t / 2  # the = sign's
    t3 = t * (0.94 - 0.18 * p.heavy)  # three bars keep their white at Black
    gap3 = gap * 1.8 - 34 * p.heavy
    ends = {'l': (m, W + OVER), 'm': (-OVER, W + OVER), 'r': (-OVER, W - m)}
    out = {}
    for k, (x0, x1) in ends.items():
        out[f'one.{k}'] = [bar(x0, x1, cy, t)]
        out[f'two.{k}'] = [bar(x0, x1, cy + d, t) for d in (gap, -gap)]
        out[f'three.{k}'] = [bar(x0, x1, cy + d, t3) for d in (gap3, 0, -gap3)]

    def head(run, half, shafts, ts, dx=0, through=False):
        """An arrow's right end: a chevron with a flat tip, its shafts ending on the arm's middle or running on through it."""
        th = t * math.hypot(run, half) / half  # the arm's thickness, measured level
        x, c = W - m + 6 + dx, t * 0.32  # the flat tip's half height
        back = x - run - th  # the outer edge runs from (back + th, half) to the tip, the inner one parallel to it
        tip = poly((back, cy + half), (back + th, cy + half), (x, cy + c), (x, cy - c), (back + th, cy - half), (back, cy - half),
                   (back + run * half / (half - c), cy))
        if through:
            return [tip, bar(-OVER, W + OVER, cy, ts)]
        return [tip] + [bar(-OVER, x - run * (abs(d) - c) / (half - c) - th * 0.5 if d else x - th * 0.5, cy + d, ts) for d in shafts]

    out['one.head'] = head(w * 0.4, w * 0.42, (0,), t)
    # ->> (ss04 only): the two heads drawn together, each in its own cell
    out['one.through'], out['one.last'] = head(w * 0.4, w * 0.42, (0,), t, dx=25, through=True), head(w * 0.4, w * 0.42, (0,), t, dx=-185)
    out['two.head'] = head(w * 0.46, w * 0.54, (gap, -gap), t)  # the bars of =, which run on into it (round 30: they met 10 units apart)
    out['one.tail'], out['two.tail'] = flip(out['one.head']), flip(out['two.head'])

    # the stroke through != and !==, level cuts at both ends
    def slash(x, half):
        k = t * math.hypot(half * 0.55, half) / half / 2
        lean = min(half * 0.55, W / 2 - 12 - k)  # round 28: Black's stroke, heavier now, left its cell in !==; 12 is what opsz 8 adds
        return (x - lean, x + lean, k)

    half = gap3 + t * 1.1
    x0, x1, k = slash(W, half)
    at = lambda x: cy + (x - W) * half / (x1 - W)  # noqa: E731  (the stroke's middle line)
    out['ne.l'] = [*out['two.l'], poly((x0 - k, cy - half), (W, at(W + k)), (W, at(W - k)), (x0 + k, cy - half))]
    out['ne.r'] = [*out['two.r'], poly((0, at(W + k)), (x1 - k - W, cy + half), (x1 + k - W, cy + half), (0, at(W - k)))]
    x0, x1, k = slash(W / 2, half)
    out['three.ne'] = [*out['three.m'], poly((x0 - k, cy - half), (x1 - k, cy + half), (x1 + k, cy + half), (x0 + k, cy - half))]

    # <= and >=: the chevron and its bar, centred on the edge between the cells
    reach, up = w * 0.62, w * 0.42
    tv = t * math.hypot(2 * reach, up) / (2 * reach)
    y0 = cy + t * 0.7
    mid, x = up / 2, W - reach
    inner = x + tv / up * reach
    below = y0 - up - t * 1.75
    left = [poly((x, y0 + tv / 2), (W, y0 + mid + tv / 2), (W, y0 + mid - tv / 2), (inner, y0), (W, y0 - mid + tv / 2),
                 (W, y0 - mid - tv / 2), (x, y0 - tv / 2)), bar(x, W + OVER, below, t)]
    right = [poly((0, y0 + s * mid - tv / 2), (0, y0 + s * mid + tv / 2), (reach, y0 + s * up + tv / 2), (reach, y0 + s * up - tv / 2)) for s in (1, -1)]
    right.append(bar(-OVER, reach, below, t))
    out['le.l'], out['le.r'] = left, right
    out['ge.l'], out['ge.r'] = flip(right), flip(left)
    return {f'op.{n}': cs for n, cs in out.items()}


NAMES = [f'op.{n}' for n in ('one.l', 'one.m', 'one.r', 'two.l', 'two.m', 'two.r', 'three.l', 'three.m', 'three.r', 'one.head', 'two.head',
                             'one.tail', 'two.tail', 'ne.l', 'ne.r', 'three.ne', 'le.l', 'le.r', 'ge.l', 'ge.r', 'one.through', 'one.last')]
SEQS = {'->': 'one.l one.head', '<-': 'one.tail one.r', '<->': 'one.tail one.m one.head', '=>': 'two.l two.head',
        '<=>': 'two.tail two.m two.head', '==': 'two.l two.r', '===': 'three.l three.m three.r', '!=': 'ne.l ne.r',
        '!==': 'three.l three.ne three.r', '<=': 'le.l le.r', '>=': 'ge.l ge.r'}


def feature(glyph_of, run):
    """The feature's source. `glyph_of`: character -> glyph name. `run`: the operator glyphs, for leaving longer runs alone."""
    subs, rules = [], []  # single substitutions, each used by several sequences
    for s in sorted(SEQS, key=len, reverse=True):
        marked = []
        for ch, piece in zip(s, SEQS[s].split()):
            a, b = glyph_of[ch], f'op.{piece}'
            i = next((i for i, m in enumerate(subs) if m.get(a, b) == b), len(subs))
            if i == len(subs):
                subs.append({})
            subs[i][a] = b
            marked.append(f"{a}' lookup JOIN_{i}")
        plain = ' '.join(f"{glyph_of[c]}'" for c in s)
        rules.append(f'    ignore sub {run} {plain}, {plain} {run};\n    sub {" ".join(marked)};\n')
    out = [f'lookup JOIN_{i} {{\n' + ''.join(f'  sub {a} by {b};\n' for a, b in m.items()) + f'}} JOIN_{i};\n' for i, m in enumerate(subs)]
    return ''.join(out) + ('feature ss03 {\n  featureNames { name "Joined operators"; };\n  lookup JOIN {\n' + ''.join(rules) + '  } JOIN;\n} ss03;\n')
