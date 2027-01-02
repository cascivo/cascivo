"""Box drawing (U+2500-257F), block elements (U+2580-259F), the Powerline arrows (U+E0B0-E0B3), braille's dot and the solid and outlined
signs of command-line tools, drawn on the terminal cell.

The cell is the advance (600) by the line box (hhea ascent 1000 to descent -300): at line-height 1 a terminal stacks cells with no
gap, so lines and blocks reach the cell's edges. Lines run OVER units past the edges (JetBrains Mono's 20/100): a terminal rounds the
cell to whole pixels, and ink that stopped exactly at the edge left a hairline seam whenever the rounding went the other way. Blocks
and shades stop at the edges, or a shade's tile would overlap its neighbour's. Every master draws the same outlines: a box glyph
does not change with the weight (JetBrains Mono's and Fira Code's do not), so TUIs mixing Regular and Bold frames stay joined.
"""

import math
import unicodedata

from geom import L, arc, orient

W, ASC, DESC = 600, 1000, -300
CX, CY = W / 2, (ASC + DESC) / 2
OVER_X, OVER_Y = 20, 100
X0, X1, Y0, Y1 = -OVER_X, W + OVER_X, DESC - OVER_Y, ASC + OVER_Y
LIGHT, HEAVY, DOUBLE, GAP = 90, 180, 70, 110  # double lines: two DOUBLE-thick lines GAP either side of the centre
ARC_R = 240
DIRS = {'LEFT': 'L', 'RIGHT': 'R', 'UP': 'U', 'DOWN': 'D'}
AXES = {'HORIZONTAL': 'LR', 'VERTICAL': 'UD'}
STYLE = {'LIGHT': 1, 'SINGLE': 1, 'HEAVY': 2, 'DOUBLE': 3}
U = {'R': (1, 0), 'L': (-1, 0), 'U': (0, 1), 'D': (0, -1)}
OPP = {'L': 'R', 'R': 'L', 'U': 'D', 'D': 'U'}


def rect(x0, y0, x1, y1):
    x0, x1 = sorted((x0, x1))
    y0, y1 = sorted((y0, y1))
    pts = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
    return orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True)


def poly(pts):
    return orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True)


def thick(s):
    return {1: LIGHT, 2: HEAVY, 3: DOUBLE}[s]


def offs(s):
    return (-GAP, GAP) if s == 3 else (0,)


def parse(name):
    """'BOX DRAWINGS DOWN LIGHT AND RIGHT HEAVY' -> {'D': 1, 'R': 2}; a part without a weight takes the previous part's."""
    arms, last = {}, 1
    for part in name.removeprefix('BOX DRAWINGS ').split(' AND '):
        words = part.split()
        w = next((STYLE[x] for x in words if x in STYLE), last)
        for x in words:
            for d in DIRS.get(x, '') or AXES.get(x, ''):
                arms[d] = w
        last = w
    return arms


def lines(arms):
    """Each arm's lines as rectangles. A line stops where it meets the perpendicular arm on its side (corners and T joins of double
    lines), runs through to the centre when the opposite arm continues it, and otherwise reaches the far line of the one perpendicular
    arm (an outer corner). Each stop runs on half the met line's thickness so the joint is square."""
    out = []
    for d, s in arms.items():
        ux, uy = U[d]
        horiz = ux != 0
        perp = ('U', 'D') if horiz else ('R', 'L')  # +v side first
        t = thick(s)
        for o in offs(s):
            side = perp[0] if o > 0 else perp[1] if o < 0 else None
            far = perp[1] if o > 0 else perp[0] if o < 0 else None
            if side and side in arms:
                e = max(offs(arms[side])) - thick(arms[side]) / 2
            elif OPP[d] in arms:
                e = 0.0
            elif o == 0 and all(q in arms for q in perp):
                e = min(max(offs(arms[q])) for q in perp) - max(thick(arms[q]) for q in perp) / 2
            elif o == 0 and any(q in arms for q in perp):
                q = next(q for q in perp if q in arms)
                e = -max(offs(arms[q])) - thick(arms[q]) / 2
            elif far and far in arms:
                e = -max(offs(arms[far])) - thick(arms[far]) / 2
            else:
                e = 0.0
            if horiz:
                out.append(rect(CX + ux * e, CY + o - t / 2, X1 if ux > 0 else X0, CY + o + t / 2))
            else:
                out.append(rect(CX + o - t / 2, CY + uy * e, CX + o + t / 2, Y1 if uy > 0 else Y0))
    return out


def dashes(n, s, horiz):
    t = thick(s)
    span = W if horiz else ASC - DESC
    period = span / n
    dash = period * 0.62
    out = []
    for i in range(n):
        a = i * period + (period - dash) / 2
        out.append(rect(a, CY - t / 2, a + dash, CY + t / 2) if horiz else rect(CX - t / 2, DESC + a, CX + t / 2, DESC + a + dash))
    return out


def arc_corner(hx, vy):
    """A quarter circle joining the vertical arm (vy: +1 up, -1 down) to the horizontal one (hx: +1 right, -1 left), drawn for down
    and right and mirrored."""
    t = LIGHT
    ox, oy = CX + ARC_R, CY - ARC_R  # centre of the down-and-right arc
    outer = arc(ox, oy, ARC_R + t / 2, ARC_R + t / 2, 180, 90, 0.5523)
    inner = arc(ox, oy, ARC_R - t / 2, ARC_R - t / 2, 90, 180, 0.5523)
    segs = [L((CX + t / 2, Y0), (CX - t / 2, Y0)), L((CX - t / 2, Y0), outer[0][1])] + outer
    segs += [L(outer[-1][-1], (X1, CY + t / 2)), L((X1, CY + t / 2), (X1, CY - t / 2)), L((X1, CY - t / 2), inner[0][1])] + inner
    segs.append(L(inner[-1][-1], (CX + t / 2, Y0)))
    fx = (lambda x: x) if hx > 0 else (lambda x: W - x)
    fy = (lambda y: y) if vy < 0 else (lambda y: ASC + DESC - y)
    segs = [(sg[0],) + tuple((fx(q[0]), fy(q[1])) for q in sg[1:]) for sg in segs]
    return [orient(segs, outer=True)]


def diag(rising):
    t = LIGHT * math.hypot(W, ASC - DESC) / (ASC - DESC)  # across the stroke LIGHT; measured horizontally a little more
    a, b = (0, DESC), (W, ASC)
    if not rising:
        a, b = (0, ASC), (W, DESC)
    return [poly([(a[0] - t / 2, a[1]), (a[0] + t / 2, a[1]), (b[0] + t / 2, b[1]), (b[0] - t / 2, b[1])])]


# ------------------------------------------------------------------------------------------------ blocks

H = ASC - DESC


def shade(level):
    """Light (1), medium (2) and dark (3) shade on a 8 x 16 grid of 75 x 81.25 tiles that repeats across cells: medium is a
    checkerboard, light fills one tile in four, dark is light's complement (whole rows plus the tiles light leaves)."""
    nx, ny = 8, 16
    tw, th = W / nx, H / ny
    out = []

    def tile(i, j, grow=0.0):
        return rect(i * tw, max(DESC, DESC + j * th - grow), (i + 1) * tw, min(ASC, DESC + (j + 1) * th + grow))

    for j in range(ny):
        if level == 2:
            out += [tile(i, j) for i in range(nx) if (i + j) % 2 == 0]
        elif level == 1:
            if j % 2 == 0:
                out += [tile(i, j) for i in range(nx) if i % 2 == (j // 2) % 2]
        else:
            if j % 2 == 1:
                out.append(rect(0, DESC + j * th, W, DESC + (j + 1) * th))
            else:
                # each tile runs a unit into the full rows either side: touching edges leave anti-aliasing seams
                out += [tile(i, j, 1.0) for i in range(nx) if i % 2 != (j // 2) % 2]
    return out


def quadrants(ul, ur, ll, lr):
    q = {'ul': (0, CY, CX, ASC), 'ur': (CX, CY, W, ASC), 'll': (0, DESC, CX, CY), 'lr': (CX, DESC, W, CY)}
    on = [k for k, v in zip(('ul', 'ur', 'll', 'lr'), (ul, ur, ll, lr)) if v]
    return [rect(*q[k]) for k in on]


def blocks():
    g = {0x2580: [rect(0, CY, W, ASC)], 0x2588: [rect(0, DESC, W, ASC)], 0x2590: [rect(CX, DESC, W, ASC)],
         0x2594: [rect(0, ASC - H / 8, W, ASC)], 0x2595: [rect(W - W / 8, DESC, W, ASC)]}
    for k in range(1, 8):  # lower one to seven eighths, left seven to one eighths
        g[0x2580 + k] = [rect(0, DESC, W, DESC + H * k / 8)]
        g[0x2588 + k] = [rect(0, DESC, W * (8 - k) / 8, ASC)]
    for k in (1, 2, 3):
        g[0x2590 + k] = shade(k)
    quad = {0x2596: '0010', 0x2597: '0001', 0x2598: '1000', 0x2599: '1011', 0x259A: '1001', 0x259B: '1110', 0x259C: '1101',
            0x259D: '0100', 0x259E: '0110', 0x259F: '0111'}
    for cp, bits in quad.items():
        g[cp] = quadrants(*(b == '1' for b in bits))
    return g


def powerline():
    t = LIGHT
    # the thin arrows' arms are LIGHT thick across; their tips reach the cell's edge like the solid ones
    k = t / 2 * math.hypot(W, H / 2) / W
    solid_r = [poly([(0, DESC), (W, CY), (0, ASC)])]
    thin_r = [poly([(0, DESC), (W, CY), (0, ASC), (0, ASC - 2 * k), (W - 2 * k * W / (H / 2), CY), (0, DESC + 2 * k)])]
    mirror = lambda cs: [orient([(sg[0],) + tuple((W - q[0], q[1]) for q in sg[1:]) for sg in c], outer=True) for c in cs]  # noqa: E731
    return {0xE0B0: solid_r, 0xE0B1: thin_r, 0xE0B2: mirror(solid_r), 0xE0B3: mirror(thin_r)}


# ------------------------------------------------------------------------------------------------ signs

AXIS = 294  # the operators' and arrows' middle (family._axis)
SPIN_Y = 344  # the asterisk's: spinners step through it and ✢ ✳ ✶ ✻ ✽
RING = 60  # the pen of ○ ◉ ◯ ◇ □
DOT = 160  # a braille dot; its lattice (half a cell by a quarter) runs on across cells, so graphs drawn with it stay even


def disc(r, cx=CX, cy=AXIS, outer=True):
    return orient(arc(cx, cy, r, r, 0, 360, 0.5523), outer=outer)


def ring(r, t=RING):
    return [disc(r), disc(r - t, outer=False)]


def turned(pts, n, cy=SPIN_Y):
    """The outline `pts`, drawn pointing up from (0, 0), n times round the cell's middle."""
    out = []
    for i in range(n):
        c, s = math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)
        out.append(poly([(round(CX + x * c + y * s), round(cy + y * c - x * s)) for x, y in pts]))  # whole units: Bold rounded apart
    return out


def drops(n, r, half):
    """n teardrops, narrow in the middle and round outside."""
    k = r - half
    round_end = [(half * math.cos(math.radians(a)), k + half * math.sin(math.radians(a))) for a in range(0, 181, 30)]
    return turned([(12, 0), *round_end, (-12, 0)], n)


def braille():
    """{codepoint: [(dx, dy)]} from U+2801's dot. Bits 0-2 and 6 are the left column from the top, 3-5 and 7 the right one."""
    at = [(0, 0), (0, 1), (0, 2), (1, 0), (1, 1), (1, 2), (0, 3), (1, 3)]
    return {0x2800 + b: [(at[i][0] * W // 2, -at[i][1] * H // 4) for i in range(8) if b >> i & 1] for b in range(2, 256)}


def frame(pts, t):
    """The polygon `pts` (clockwise) as an outline t thick, inside its edge."""
    n, inner = len(pts), []
    for i in range(n):
        (ax, ay), (bx, by), (cx, cy) = pts[i - 1], pts[i], pts[(i + 1) % n]
        u, v = ((bx - ax, by - ay), (cx - bx, cy - by))
        nu, nv = ((d[1] / math.hypot(*d), -d[0] / math.hypot(*d)) for d in (u, v))  # to the right: inside
        k = t / (1 + nu[0] * nv[0] + nu[1] * nv[1])
        inner.append((bx + (nu[0] + nv[0]) * k, by + (nu[1] + nv[1]) * k))
    return [poly(pts), orient([L(a, b) for a, b in zip(inner, inner[1:] + inner[:1])], outer=False)]


def path(pts, t):
    """An open line through `pts`, t thick, corners mitred, ends cut square."""
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        d = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts[max(i - 1, 0):], pts[max(i - 1, 0) + 1:i + 2])]
        ns = [(-v / math.hypot(u, v), u / math.hypot(u, v)) for u, v in d]
        nx, ny = sum(q[0] for q in ns), sum(q[1] for q in ns)
        k = t / 2 / (1 + ns[0][0] * ns[1][0] + ns[0][1] * ns[1][1] if len(ns) == 2 else 1)
        left.append((x + nx * k, y + ny * k))
        right.append((x - nx * k, y - ny * k))
    return poly(left + right[::-1])


def branch():
    """Powerline's Git branch: a trunk between two commits, and a third that grows out of it."""
    x, xr, r, t = 180, 430, 88, LIGHT
    y0, y1, yr, turn = -40, 760, 620, 180
    out, inn = turn + t / 2, turn - t / 2
    cx, cy = xr - turn, 440
    quarter = [L((xr - t / 2, yr), (xr + t / 2, yr)), L((xr + t / 2, yr), (xr + t / 2, cy)), *arc(cx, cy, out, out, 0, -90, 0.5523),
               L((cx, cy - out), (x, cy - out)), L((x, cy - out), (x, cy - inn)), L((x, cy - inn), (cx, cy - inn)),
               *arc(cx, cy, inn, inn, -90, 0, 0.5523), L((xr - t / 2, cy), (xr - t / 2, yr))]
    return [rect(x - t / 2, y0, x + t / 2, y1), disc(r, x, y0), disc(r, x, y1), disc(r, xr, yr), orient(quarter, outer=True)]


def padlock():
    x0, x1, y0, y1, r, t = 110, 490, 40, 420, 135, LIGHT
    a, b = r + t / 2, r - t / 2
    ys = 560
    shackle = [L((CX + b, y1 - 20), (CX + a, y1 - 20)), L((CX + a, y1 - 20), (CX + a, ys)), *arc(CX, ys, a, a, 0, 180, 0.5523),
               L((CX - a, ys), (CX - a, y1 - 20)), L((CX - a, y1 - 20), (CX - b, y1 - 20)), L((CX - b, y1 - 20), (CX - b, ys)),
               *arc(CX, ys, b, b, 180, 0, 0.5523), L((CX + b, ys), (CX + b, y1 - 20))]
    return [rect(x0, y0, x1, y1), orient(shackle, outer=True)]


def tools():
    """Mono major: the signs prompts, status lines, key hints and test runners print that a fallback font still drew."""
    t, k = 76, 215
    up = [(35, AXIS - 240), (CX, AXIS + 240), (565, AXIS - 240)]
    down = [(35, AXIS + 240), (565, AXIS + 240), (CX, AXIS - 240)]
    box = [(CX - 245, AXIS - 245), (CX - 245, AXIS + 245), (CX + 245, AXIS + 245), (CX + 245, AXIS - 245)]
    cross = lambda x, y, h, t=t: [path([(x - h, y - h), (x + h, y + h)], t), path([(x - h, y + h), (x + h, y - h)], t)]  # noqa: E731
    star = [(round(CX + r * math.sin(math.radians(36 * i))), round(AXIS + 10 + r * math.cos(math.radians(36 * i)))) for i, r in zip(range(10), (285, 125) * 5)]
    return {
        0x25B2: [poly(up)], 0x25BC: [poly(down)], 0x25B3: frame(up, RING), 0x25BD: frame(down, RING),
        0x2610: frame(box, RING), 0x2611: [*frame(box, RING), path([(CX - 130, AXIS + 10), (CX - 40, AXIS - 95), (CX + 135, AXIS + 120)], t)],
        0x2612: [*frame(box, RING), *cross(CX, AXIS, 105)], 0x2606: frame(star, 44),
        0x23F8: [rect(CX - 185, AXIS - k, CX - 55, AXIS + k), rect(CX + 55, AXIS - k, CX + 185, AXIS + k)],
        # the prompt's arrow: a shaft and a solid head
        0x279C: [rect(45, AXIS - 52, 330, AXIS + 52), poly([(290, AXIS + 235), (565, AXIS), (290, AXIS - 235)])],
        # keys, as a menu or a hint line names them
        0x21E7: frame([(CX, 640), (555, 350), (415, 350), (415, 60), (185, 60), (185, 350), (45, 350)], 66),
        0x2303: [path([(90, 370), (CX, 610), (510, 370)], t)],
        0x2325: [path([(40, 560), (190, 560), (395, 90), (560, 90)], t), rect(360, 560 - t / 2, 560, 560 + t / 2)],
        0x232B: [*frame([(30, AXIS), (200, AXIS + 230), (570, AXIS + 230), (570, AXIS - 230), (200, AXIS - 230)], 62), *cross(365, AXIS, 85, 66)],
        # Powerline: the branch, the line number (L over N) and the padlock
        0xE0A0: branch(), 0xE0A2: padlock(),
        0xE0A1: [path([(110, 830), (110, 430), (330, 430)], t), path([(270, -130), (270, 270)], t), path([(490, -130), (490, 270)], t),
                 poly([(270 - t / 2, 270), (270 + t / 2, 270), (490 + t / 2, -130), (490 - t / 2, -130)])],
    }


def hole(pts):
    return orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=False)


def half(a0, r=175):
    """Half a disc inside ○'s ring, from the angle a0 on, its flat side through the middle."""
    a = arc(CX, AXIS, r, r, a0, a0 + 180, 0.5523)
    return orient([*a, L(a[-1][-1], a[0][1])], outer=True)


def replacement():
    """U+FFFD: a diamond with the ? cut out of it, in one outline (two that overlap would fill again)."""
    y, r, q, t = 400, 112, 42, 35  # the hook's middle, its radii, half the pen
    a = math.degrees(math.acos(t / r))
    outer, inner = arc(CX, y, r, r, 175, -a, 0.5523), arc(CX, y, q, q, -90, 175, 0.5523)
    foot, neck = 205, outer[-1][-1]
    hook = [*outer, L(neck, (CX + t, foot)), L((CX + t, foot), (CX - t, foot)), L((CX - t, foot), (CX - t, y - q)), L((CX - t, y - q), inner[0][1]),
            *inner, L(inner[-1][-1], outer[0][1])]
    return [poly([(0, 330), (CX, 760), (W, 330), (CX, -100)]), orient(hook, outer=False), hole([(CX - 40, 75), (CX - 40, 155), (CX + 40, 155), (CX + 40, 75)])]


def parts():
    """Shapes of BUILT that are no character."""
    return {'ring.small': ring(120, 52), 'dot.small': [disc(38)], 'half.left': [half(90)], 'half.right': [half(-90)], 'half.low': [half(180)], 'half.top': [half(0)]}


# {codepoint: [(glyph, dx, dy)]}: ○ with something in it, and a ring of dots
BUILT = {0x25CE: [(0x25CB, 0, 0), ('ring.small', 0, 0)],
         0x25CC: [('dot.small', round(210 * math.cos(math.radians(45 * i))), round(210 * math.sin(math.radians(45 * i)))) for i in range(8)],
         **{0x25D0 + i: [(0x25CB, 0, 0), (f'half.{side}', 0, 0)] for i, side in enumerate(('left', 'right', 'low', 'top'))}}


def status():
    """Round 30: the signs status lines, progress bars and lists print that shifted their columns in a fallback font."""
    hexagon = [(round(CX + 285 * math.sin(math.radians(60 * i))), round(AXIS + 285 * math.cos(math.radians(60 * i)))) for i in range(6)]
    small = lambda h: [(CX - h, AXIS - h), (CX - h, AXIS + h), (CX + h, AXIS + h), (CX + h, AXIS - h)]  # noqa: E731
    a, b, c, d = (20, 0), (20, 560), (580, 560), (580, 0)
    gauge = [(20, AXIS - 150), (170, AXIS + 150), (580, AXIS + 150), (430, AXIS - 150)]
    y = 590  # the heart's shoulders
    heart = [L((CX, 30), (62, 320)), ('C', (62, 320), (-10, 400), (30, y), (172, y)), ('C', (172, y), (232, y), (278, 556), (CX, 500)),
             ('C', (CX, 500), (322, 556), (368, y), (428, y)), ('C', (428, y), (570, y), (610, 400), (538, 320)), L((538, 320), (CX, 30))]
    back = [(215, 455), (215, 605), (560, 605), (560, 260), (410, 260), (410, 320), (500, 320), (500, 545), (275, 545), (275, 455)]
    return {
        0xFFFD: replacement(),
        0x2726: [poly([(CX + round(r * math.sin(math.radians(45 * i))), AXIS + round(r * math.cos(math.radians(45 * i)))) for i, r in zip(range(8), (290, 105) * 4)])],
        0x2B22: [poly(hexagon)], 0x2B21: frame(hexagon, RING),
        0x2665: [orient(heart, outer=True)],
        0x2423: [path([(70, 90), (70, -70), (530, -70), (530, 90)], 76)],
        0x25AA: [poly(small(120))], 0x25AB: frame(small(125), 52),
        0x25E2: [poly([a, c, d])], 0x25E3: [poly([a, b, d])], 0x25E4: [poly([a, b, c])], 0x25E5: [poly([b, c, d])],
        0x25B0: [poly(gauge)], 0x25B1: frame(gauge, 52),
        0x29C9: [*frame([(40, -15), (40, 400), (355, 400), (355, -15)], RING), poly(back)],
        0x2630: [rect(50, AXIS + k - 42, 550, AXIS + k + 42) for k in (200, 0, -200)],
    }


SAME = {0x23F5: 0x25B6, 0x23F4: 0x25C0, 0x23F9: 0x25A0, 0x25FC: 0x25A0, 0x25FB: 0x25A1}  # one drawing, two characters


def signs():
    square = lambda h: [(CX - h, AXIS - h), (CX - h, AXIS + h), (CX + h, AXIS + h), (CX + h, AXIS - h)]  # noqa: E731
    diamond = lambda h: [(CX - h, AXIS), (CX, AXIS + h), (CX + h, AXIS), (CX, AXIS - h)]  # noqa: E731
    hole = lambda pts: orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=False)  # noqa: E731
    star = [(round(r * math.sin(math.radians(30 * i))), round(r * math.cos(math.radians(30 * i)))) for i, r in zip(range(12), (265, 125) * 6)]
    t, foot = LIGHT, 0
    return {
        0x25CF: [disc(230)], 0x25CB: ring(230), 0x25C9: [*ring(230, 50), disc(110)], 0x25EF: ring(265), 0x23FA: [disc(265)],
        0x25A0: [poly(square(215))], 0x25A1: [poly(square(215)), hole(square(215 - RING))],
        0x25C6: [poly(diamond(265))], 0x25C7: [poly(diamond(265)), hole(diamond(265 - RING * math.sqrt(2)))],
        0x25B6: [poly([(60, AXIS + 270), (540, AXIS), (60, AXIS - 270)])],
        0x25C0: [poly([(540, AXIS + 270), (60, AXIS), (540, AXIS - 270)])],
        # hangs a tool's output under its call: from the line above down to the baseline, then to the text
        0x23BF: [poly([(CX - t / 2, Y1), (CX + t / 2, Y1), (CX + t / 2, foot + t), (W, foot + t), (W, foot), (CX - t / 2, foot)])],
        0x2722: drops(4, 265, 62), 0x2733: turned([(24, 0), (34, 265), (-34, 265), (-24, 0)], 8), 0x2736: [poly([(CX + x, SPIN_Y + y) for x, y in star])],
        0x273B: drops(6, 265, 46), 0x273D: drops(6, 265, 72),
        0x2801: [disc(DOT / 2, W / 4, round(ASC - H / 8))],
    }


def glyphs():
    """{codepoint: [contour]} for every cell glyph."""
    g = {}
    for cp in range(0x2500, 0x2580):
        name = unicodedata.name(chr(cp))
        if 'DASH' in name:
            n = next(v for k, v in (('DOUBLE', 2), ('TRIPLE', 3), ('QUADRUPLE', 4)) if f'{k} DASH' in name)
            g[cp] = dashes(n, 2 if 'HEAVY' in name else 1, 'HORIZONTAL' in name)
        elif 'ARC' in name:
            g[cp] = arc_corner(1 if 'RIGHT' in name else -1, 1 if 'UP' in name else -1)
        elif 'DIAGONAL' in name:
            g[cp] = (diag(True) if 'RIGHT TO LOWER LEFT' in name or 'CROSS' in name else []) + (
                diag(False) if 'LEFT TO LOWER RIGHT' in name or 'CROSS' in name else [])
        else:
            g[cp] = lines(parse(name))
    g.update(blocks())
    g.update(powerline())
    g.update(signs())
    g.update(tools())
    g.update(status())
    return g
