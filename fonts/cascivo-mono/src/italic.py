"""Cascivo Mono Italic: the upright's cell, letters drawn on Cascivo Sans's italic path (geom's leaning pen, single-storey a, descending f).

A slanted glyph's ink box is no measure of where its letter stands: centred by it, l, d and b would lean out of the line. So every step of
family.py that places or redraws a glyph runs in upright space: the slant is taken off (stand), the step runs as it does for the upright
font, and the slant goes back on (lean). It is a shear about mid x-height, exact both ways.

Signs of the grid (box lines, blocks, Powerline, braille, arrows, geometric shapes) and the operators do not lean: a frame or a graph in
an italic run stays joined to the upright one beside it.
"""

GRID = [(0x2190, 0x21FF), (0x2300, 0x2307), (0x230C, 0x23FF), (0x2500, 0x25FF), (0x2600, 0x28FF), (0xE0A0, 0xE0B3)]
OPERATORS = '+-=<>*~^\u00ac\u00b1\u00d7\u00f7\u2212\u2248\u2260\u2264\u2265\u2013\u2014_'
NOT_IN_ITALIC = ('a.cv02', 'f.cv03')  # the italic's own a and f are those already


def steady(o, extra=()):
    """Names of the glyphs that do not lean."""
    names = {n for cp, n in o.cmap.items() if chr(cp) in OPERATORS or any(a <= cp <= b for a, b in GRID)}
    return names | set(extra)


def _shear(o, k, names):
    import sys

    B, yc, s = sys.modules['__main__'], o.p.xh / 2, o.p.slant * k
    for n in names:
        o.contours[n] = [B.transform_contour(c, lambda q: (q[0] + (q[1] - yc) * s, q[1])) for c in o.contours[n]]


def stand(o, fixed=()):
    """Take the slant off every outline but those in `fixed`."""
    if o.p.slant:
        _shear(o, -1, [n for n in o.contours if n not in fixed])


def lean(o, fixed=()):
    if o.p.slant:
        _shear(o, 1, [n for n in o.contours if n not in fixed])


def offsets(o, k, fixed):
    """Put the slant on (k = 1) or take it off (-1) the composites' offsets, as build.apply_slant does, around the glyphs that do not lean."""
    yc, s = o.p.xh / 2, o.p.slant * k
    for n, parts in o.comps.items():
        out = []
        for g, ox, oy, a in parts:
            if n not in fixed:
                dx = (oy - yc) * s + (0 if g in fixed else a * yc * s)
                if g in fixed:  # an operator inside a leaning sign: its middle goes where the slant takes it
                    dx += a * (o.bounds[g][1] + o.bounds[g][3]) / 2 * s
            else:  # a leaning dot in an operator (the division sign's): its middle stays
                dx = 0 if g in fixed else a * (yc - (o.bounds[g][1] + o.bounds[g][3]) / 2) * s
            out.append((g, ox + dx, oy, a))
        o.comps[n] = out


def apply_slant(o, fixed):
    """build.apply_slant for a family some of whose glyphs do not lean."""
    s, yc = o.p.slant, o.p.xh / 2
    if not s:
        return
    for n, a in o.anchors.items():
        if n not in fixed:
            o.anchors[n] = {k: (v[0] + (v[1] - yc) * s, v[1]) for k, v in a.items()}
    offsets(o, 1, fixed)
    o.mark_origin = (-yc * s, 0)
