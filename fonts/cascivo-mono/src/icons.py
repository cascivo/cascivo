"""Developer icons on the Nerd Fonts codepoints (https://www.nerdfonts.com/cheat-sheet).

A curated set of the icons terminals, editors and file trees actually use, drawn on the same
cell as box.py: 600 wide, line box 1000/-300, ink inside the cell. Codepoints match the Nerd
Fonts patcher so existing shell/editor configs (starship, oh-my-zsh, lsd, exa, vim-devicons)
work without remapping. Shapes are original simplified drawings, not copies of the upstream
icon fonts (Font Awesome, Devicons, Octicons, Seti are CC-BY/MIT/OFL; we draw clean geometric
interpretations at this cell size rather than tracing their outlines).

Ranges (verified against JetBrainsMono Nerd Font v3.3.0):
  U+E0A0-E0A3  Powerline: branch, line-number, lock, globe
  U+E0B4-E0B7  Powerline extra: half-circle dividers (curved complements of E0B0-E0B3)
  U+E0C0-E0C1  Powerline extra: flame dividers
  U+E603-E620  Seti-UI file icons: folder, home, html, css, js, python, markdown, config, ...
  U+F002-F1EB  Font Awesome: search, gear, home, lock, folder, file, arrows, check, code, ...
  U+F401-F47F  Octicons: repo, git-branch, git-commit, git-merge, git-pull-request, ...
"""

import math

from geom import L, arc, orient

W, ASC, DESC = 600, 1000, -300
CX, CY = W / 2, (ASC + DESC) / 2  # cell centre: (300, 350)
CAP = 700  # cap height, for icon sizing
XH = 550  # x-height


def rect(x0, y0, x1, y1):
    x0, x1 = sorted((x0, x1))
    y0, y1 = sorted((y0, y1))
    pts = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
    return orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True)


def poly(pts):
    return orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=True)


def circle(cx, cy, r, inner=0.0):
    """A ring (inner > 0) or disc (inner = 0) as one or two contours."""
    outer = orient(arc(cx, cy, r, r, 0, 360), outer=True)
    if inner <= 0:
        return [outer]
    hole = orient(arc(cx, cy, inner, inner, 0, 360), outer=False)
    return [outer, hole]


def ring(cx, cy, r, t):
    """A stroked circle of thickness t (outer radius r, inner r - t)."""
    return circle(cx, cy, r, r - t)


def rrect(x0, y0, x1, y1, r):
    """A rounded rectangle as one closed contour (a list of segments, like rect/poly)."""
    x0, x1 = sorted((x0, x1))
    y0, y1 = sorted((y0, y1))
    r = min(r, (x1 - x0) / 2, (y1 - y0) / 2)
    segs = []
    segs += arc(x1 - r, y0 + r, r, r, 270, 360)  # bottom-right corner
    segs += [L((x1, y0 + r), (x1, y1 - r))]  # right edge
    segs += arc(x1 - r, y1 - r, r, r, 0, 90)  # top-right corner
    segs += [L((x1 - r, y1), (x0 + r, y1))]  # top edge
    segs += arc(x0 + r, y1 - r, r, r, 90, 180)  # top-left corner
    segs += [L((x0, y1 - r), (x0, y0 + r))]  # left edge
    segs += arc(x0 + r, y0 + r, r, r, 180, 270)  # bottom-left corner
    segs += [L((x0 + r, y0), (x1 - r, y0))]  # bottom edge
    return orient(segs, outer=True)


def bar(x0, y0, x1, y1, t):
    """A thick line from (x0,y0) to (x1,y1) with thickness t. Returns one contour (list of segments)."""
    dx, dy = x1 - x0, y1 - y0
    d = math.hypot(dx, dy)
    if d < 1e-9:
        return poly([(x0, y0), (x0 + 1, y0), (x0 + 1, y0 + 1), (x0, y0 + 1)])
    nx, ny = -dy / d * t / 2, dx / d * t / 2
    return poly([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)])


# ---------------------------------------------------------------------------------------------
# Powerline extras (U+E0A0-E0A3, U+E0B4-E0B7, U+E0C0-E0C1)
# These tile across cells like box.py's E0B0-E0B3: they reach the cell edges.

OVER_X, OVER_Y = 20, 100
X0, X1 = -OVER_X, W + OVER_X
Y0, Y1 = DESC - OVER_Y, ASC + OVER_Y


def _pl_branch():
    """U+E0A0: the git-branch glyph every prompt uses. A vertical line with two nodes
    branching off to the right, drawn as circles on stems."""
    t = 50  # stroke thickness
    x = CX - 80
    top, bot = ASC - 120, DESC + 120
    out = [rect(x - t / 2, bot, x + t / 2, top)]
    # branch node (upper right)
    bx, by = x + 130, top - 180
    out += [rect(x - t / 2, by - t / 2, bx, by + t / 2)]
    out += circle(bx, by, 55, 55 - t)
    # main nodes
    out += circle(x, top, 55, 55 - t)
    out += circle(x, bot, 55, 55 - t)
    # lower branch node
    bx2, by2 = x + 130, bot + 180
    out += [rect(x - t / 2, by2 - t / 2, bx2, by2 + t / 2)]
    out += circle(bx2, by2, 55, 55 - t)
    return out


def _pl_line_number():
    """U+E0A1: 'LN' monogram for the line-number segment."""
    t = 42
    lx = CX - 130
    out = [rect(lx, DESC + 200, lx + t, ASC - 200)]
    out += [rect(lx, DESC + 200, lx + 110, DESC + 200 + t)]
    nx = CX + 20
    out += [rect(nx, DESC + 200, nx + t, ASC - 200)]
    out += [rect(nx + 110 - t, DESC + 200, nx + 110, ASC - 200)]
    out += [bar(nx, ASC - 200, nx + 110, DESC + 200, t)]
    return out


def _pl_lock():
    """U+E0A2: a padlock (read-only segment)."""
    t = 40
    bw, bh = 220, 170  # body
    bx0, by0 = CX - bw / 2, DESC + 180
    bx1, by1 = bx0 + bw, by0 + bh
    out = [rect(bx0, by0, bx1, by1)]
    # shackle: an arc over the body
    sr = bw / 2 - t
    scy = by1 + sr - 10
    out += [orient(arc(CX, scy, sr + t, sr + t, 0, 180), outer=True)]
    out += [orient(arc(CX, scy, sr, sr, 180, 0), outer=False)]
    # keyhole
    out += circle(CX, by0 + bh * 0.6, 22)
    out += [poly([(CX - 12, by0 + bh * 0.6), (CX + 12, by0 + bh * 0.6), (CX + 20, by0 + 30), (CX - 20, by0 + 30)])]
    return out


def _pl_globe():
    """U+E0A3: a globe (network segment). Circle with meridian and parallel."""
    r = 230
    t = 36
    out = ring(CX, CY, r, t)
    # vertical meridian (ellipse)
    out += [orient(arc(CX, CY, r * 0.45, r, 0, 360), outer=True)]
    out += [orient(arc(CX, CY, r * 0.45 - t, r - t, 360, 0), outer=False)]
    # horizontal parallel
    out += [rect(CX - r, CY - t / 2, CX + r, CY + t / 2)]
    return out


def _pl_half_circle(thick, right):
    """U+E0B4-E0B7: half-circle powerline dividers. thick=True for the solid variant.
    right=True curves to the right (E0B4/E0B5), False to the left (E0B6/E0B7).
    Fills the line box height and reaches the cell edge, so segments tile."""
    r = (ASC - DESC) / 2 + OVER_Y  # fills the line box height plus overshoot
    t = 90 if thick else 40
    edge_x = X1 if right else X0
    cx = edge_x  # circle centre on the cell edge
    # outer arc sweeps from top to bottom (right) or bottom to top (left)
    a0, a1 = (90, 270) if right else (270, 90)
    outer = arc(cx, CY, r, r, a0, a1)
    inner = arc(cx, CY, r - t, r - t, a1, a0)
    # Build one closed contour: start at top edge, outer arc down, across the bottom,
    # inner arc back up, close along the edge.
    segs = [L((edge_x, CY + r), outer[0][1])]
    segs += outer
    segs += [L(outer[-1][-1], (edge_x, CY - r))]
    segs += [L((edge_x, CY - r), (edge_x, CY - (r - t)))]
    segs += [L((edge_x, CY - (r - t)), inner[0][1])]
    segs += inner
    segs += [L(inner[-1][-1], (edge_x, CY + (r - t)))]
    segs += [L((edge_x, CY + (r - t)), (edge_x, CY + r))]
    return [orient(segs, outer=True)]


def _pl_flame(thick, mirrored):
    """U+E0C0/E0C1: flame-style powerline divider (pointed lexer-style separator).
    A triangle reaching the cell edges top and bottom, coming to a point mid-cell."""
    t = 90 if thick else 40
    edge_x = X1 if not mirrored else X0
    tip_x = (X0 + (W + 2 * OVER_X) * 0.65) if not mirrored else (X0 + (W + 2 * OVER_X) * 0.35)
    inner_tip = tip_x - (60 if not mirrored else -60)
    pts_outer = [(edge_x, Y1), (tip_x, CY), (edge_x, Y0)]
    pts_inner = [(edge_x, Y0 + t), (inner_tip, CY), (edge_x, Y1 - t)]
    segs = [L(a, b) for a, b in zip(pts_outer, pts_outer[1:])]
    segs += [L(pts_outer[-1], pts_inner[0])]
    segs += [L(a, b) for a, b in zip(pts_inner, pts_inner[1:])]
    segs += [L(pts_inner[-1], pts_outer[0])]
    return [orient(segs, outer=True)]


# ---------------------------------------------------------------------------------------------
# Seti-UI file icons (U+E603-E620) and general file/folder icons
# Drawn inside the cell with a margin, not tiling.

M = 70  # margin from cell edge for standalone icons
IX0, IX1 = M, W - M
IY0, IY1 = DESC + M, ASC - M


def _folder(open_=False):
    """A folder shape. open_=True draws the open variant with the front flap tilted."""
    fw, fh = IX1 - IX0, 340
    fx0, fy0 = IX0, CY - fh / 2 - 20
    fx1, fy1 = fx0 + fw, fy0 + fh
    tab_w = fw * 0.42
    tab_h = 70
    t = 36
    if not open_:
        # back panel with tab
        out = [poly([(fx0, fy0), (fx0, fy1), (fx0 + tab_w, fy1), (fx0 + tab_w + 30, fy1 + tab_h),
                     (fx1, fy1 + tab_h), (fx1, fy0)])]
        # front panel (slightly shorter, overlapping)
        out += [poly([(fx0, fy0 + 60), (fx0, fy0 + fh - 40), (fx1, fy0 + fh - 40), (fx1, fy0 + 60)])]
    else:
        # open: back panel + tilted front flap
        out = [poly([(fx0, fy0), (fx0, fy1), (fx0 + tab_w, fy1), (fx0 + tab_w + 30, fy1 + tab_h),
                     (fx1, fy1 + tab_h), (fx1, fy0)])]
        out += [poly([(fx0 - 20, fy0 + 30), (fx0 + 30, fy0 + fh - 60), (fx1 + 20, fy0 + fh - 60), (fx1 - 10, fy0 + 30)])]
    return out


def _file(text_lines=True):
    """A document/page shape with a folded corner."""
    fw, fh = 340, 440
    fx0, fy0 = CX - fw / 2, CY - fh / 2
    fx1, fy1 = fx0 + fw, fy0 + fh
    fold = 90
    out = [poly([(fx0, fy0), (fx0, fy1), (fx1 - fold, fy1), (fx1, fy1 - fold), (fx1, fy0)])]
    # folded corner
    out += [poly([(fx1 - fold, fy1), (fx1 - fold, fy1 - fold), (fx1, fy1 - fold)])]
    if text_lines:
        t = 28
        for i, frac in enumerate((0.72, 0.72, 0.50)):
            ly = fy1 - 120 - i * 80
            out += [rect(fx0 + 50, ly, fx0 + 50 + (fw - 100) * frac, ly + t)]
    return out


def _home():
    """A house: square body with a pitched roof."""
    hw = 380
    hx0, hx1 = CX - hw / 2, CX + hw / 2
    hy0 = DESC + 120
    wall_top = CY - 30
    roof_peak = ASC - 100
    t = 40
    out = [poly([(hx0, hy0), (hx0, wall_top), (CX, roof_peak), (hx1, wall_top), (hx1, hy0),
                 (hx1 - t, hy0), (hx1 - t, wall_top - t * 0.7), (CX, roof_peak - t * 1.4),
                 (hx0 + t, wall_top - t * 0.7), (hx0 + t, hy0)])]
    # door
    dw = 80
    out += [rect(CX - dw / 2, hy0, CX + dw / 2, hy0 + 160)]
    return out


def _gear(teeth=8):
    """A cog/gear: a ring with rectangular teeth around it."""
    r_out = 230
    r_in = 170
    r_hole = 70
    t = 60
    out = ring(CX, CY, r_in, r_in - r_hole)
    for i in range(teeth):
        a = 2 * math.pi * i / teeth
        tx, ty = CX + math.cos(a) * (r_in + r_out) / 2, CY + math.sin(a) * (r_in + r_out) / 2
        tw, th = 70, r_out - r_in + 20
        # tooth as a rotated rectangle (approximated as a polygon)
        ca, sa = math.cos(a), math.sin(a)
        pts = []
        for dx, dy in ((-tw / 2, -th / 2), (tw / 2, -th / 2), (tw / 2, th / 2), (-tw / 2, th / 2)):
            pts.append((tx + dx * ca - dy * sa, ty + dx * sa + dy * ca))
        out += [poly(pts)]
    return out


def _search():
    """A magnifying glass: a ring with a handle at 45 degrees."""
    r = 160
    t = 44
    hx, hy = CX - 40, CY + 40
    out = ring(hx, hy, r, t)
    ha = math.radians(45)
    hx0 = hx + math.cos(ha) * r
    hy0 = hy - math.sin(ha) * r
    hx1 = hx + math.cos(ha) * (r + 130)
    hy1 = hy - math.sin(ha) * (r + 130)
    out += [bar(hx0, hy0, hx1, hy1, t + 10)]
    return out


def _arrow(direction):
    """A bold arrow. direction: 'right', 'left', 'up', 'down'."""
    t = 50
    head = 110
    cx, cy = CX, CY
    if direction == 'right':
        x0, x1 = IX0, IX1
        out = [rect(x0, cy - t / 2, x1 - head, cy + t / 2)]
        out += [poly([(x1 - head, cy + head * 0.7), (x1, cy), (x1 - head, cy - head * 0.7)])]
    elif direction == 'left':
        x0, x1 = IX0, IX1
        out = [rect(x0 + head, cy - t / 2, x1, cy + t / 2)]
        out += [poly([(x0 + head, cy + head * 0.7), (x0, cy), (x0 + head, cy - head * 0.7)])]
    elif direction == 'up':
        y0, y1 = IY0, IY1
        out = [rect(cx - t / 2, y0, cx + t / 2, y1 - head)]
        out += [poly([(cx - head * 0.7, y1 - head), (cx, y1), (cx + head * 0.7, y1 - head)])]
    else:  # down
        y0, y1 = IY0, IY1
        out = [rect(cx - t / 2, y0 + head, cx + t / 2, y1)]
        out += [poly([(cx - head * 0.7, y0 + head), (cx, y0), (cx + head * 0.7, y0 + head)])]
    return out


def _check():
    """A bold checkmark."""
    t = 56
    x0, y0 = IX0 + 20, CY - 30
    x1, y1 = CX - 30, IY0 + 40
    x2, y2 = IX1 - 10, IY1 - 30
    return [bar(x0, y0, x1, y1, t), bar(x1, y1, x2, y2, t)]


def _times():
    """A bold X (close/cross)."""
    t = 52
    pad = 90
    return [bar(IX0 + pad, IY0 + pad, IX1 - pad, IY1 - pad, t),
            bar(IX0 + pad, IY1 - pad, IX1 - pad, IY0 + pad, t)]


def _power():
    """A power symbol: a circle with a gap at top and a vertical line through the gap."""
    r = 200
    t = 44
    gap = 50  # half-angle of the gap at top, degrees
    out = [orient(arc(CX, CY - 20, r, r, 90 + gap, 90 - gap + 360), outer=True)]
    out += [orient(arc(CX, CY - 20, r - t, r - t, 90 - gap + 360, 90 + gap), outer=False)]
    # close the ring ends
    a0 = math.radians(90 + gap)
    a1 = math.radians(90 - gap)
    out += [poly([(CX + math.cos(a0) * r, CY - 20 + math.sin(a0) * r),
                  (CX + math.cos(a0) * (r - t), CY - 20 + math.sin(a0) * (r - t)),
                  (CX + math.cos(a0) * (r - t), CY - 20 + math.sin(a0) * (r - t) + 10),
                  (CX + math.cos(a0) * r, CY - 20 + math.sin(a0) * r + 10)])]
    out += [poly([(CX + math.cos(a1) * r, CY - 20 + math.sin(a1) * r),
                  (CX + math.cos(a1) * (r - t), CY - 20 + math.sin(a1) * (r - t)),
                  (CX + math.cos(a1) * (r - t), CY - 20 + math.sin(a1) * (r - t) + 10),
                  (CX + math.cos(a1) * r, CY - 20 + math.sin(a1) * r + 10)])]
    # vertical line
    out += [rect(CX - t / 2, CY + r - 40, CX + t / 2, CY - 20 + r + 80)]
    return out


def _clock():
    """A clock face: ring with two hands."""
    r = 230
    t = 36
    out = ring(CX, CY, r, t)
    out += [bar(CX, CY, CX + 80, CY + 100, 36)]
    out += [bar(CX, CY, CX, CY + 170, 30)]
    out += circle(CX, CY, 25)
    return out


def _bolt():
    """A lightning bolt."""
    pts = [(CX + 40, IY1), (CX - 120, CY - 20), (CX - 10, CY - 20),
           (CX - 40, IY0), (CX + 120, CY + 60), (CX + 10, CY + 60)]
    return [poly(pts)]


def _cloud():
    """A cloud: overlapping circles with a flat bottom."""
    t = 0  # filled shape
    out = []
    out += circle(CX - 100, CY, 110)
    out += circle(CX + 60, CY + 30, 140)
    out += circle(CX + 170, CY - 20, 90)
    out += [rect(CX - 200, CY - 110, CX + 250, CY - 40)]
    return out


def _terminal():
    """A terminal prompt: '>_' inside a rounded rectangle."""
    t = 36
    px, py = IX0 + 90, CY
    return [
        rrect(IX0, IY0, IX1, IY1, 40),
        rrect(IX0 + 30, IY0 + 30, IX1 - 30, IY1 - 30, 25),
        bar(px, py + 70, px + 70, py, t),
        bar(px + 70, py, px, py - 70, t),
        rect(px + 110, py - 90, px + 250, py - 90 + t),
    ]


def _code():
    """Code brackets: '</>' style angle brackets with a slash."""
    t = 44
    cx, cy = CX, CY
    s = 130
    return [
        bar(cx - 40, cy + s, cx - 40 - s, cy, t),
        bar(cx - 40 - s, cy, cx - 40, cy - s, t),
        bar(cx + 40, cy + s, cx + 40 + s, cy, t),
        bar(cx + 40 + s, cy, cx + 40, cy - s, t),
        bar(cx + 50, cy - s - 30, cx - 50, cy + s + 30, t - 8),
    ]


def _rocket():
    """A simplified rocket: body, window, fins, flame."""
    out = []
    bw = 120
    bx = CX
    by0, by1 = IY0 + 80, IY1 - 60
    # body: one contour (arc top + straight sides + tapered bottom)
    body = arc(bx, by1 - bw / 2, bw / 2, bw / 2, 0, 180)
    body += [L((bx - bw / 2, by1 - bw / 2), (bx - bw / 2, by0 + 80))]
    body += [L((bx - bw / 2, by0 + 80), (bx, by0))]
    body += [L((bx, by0), (bx + bw / 2, by0 + 80))]
    body += [L((bx + bw / 2, by0 + 80), (bx + bw / 2, by1 - bw / 2))]
    out += [orient(body, outer=True)]
    # window
    out += circle(bx, by1 - 140, 36, 36 - 22)
    # fins
    out += [poly([(bx - bw / 2, by0 + 120), (bx - bw / 2 - 60, by0 + 20), (bx - bw / 2, by0 + 40)])]
    out += [poly([(bx + bw / 2, by0 + 120), (bx + bw / 2 + 60, by0 + 20), (bx + bw / 2, by0 + 40)])]
    # flame
    out += [poly([(bx - 30, by0), (bx, by0 - 70), (bx + 30, by0)])]
    return out


def _wifi():
    """WiFi arcs: three concentric arcs with a dot."""
    out = []
    cx, cy = CX, IY0 + 80
    for i, r in enumerate((100, 190, 280)):
        t = 40
        a0, a1 = 35, 145
        out += [orient(arc(cx, cy, r, r, a0, a1), outer=True)]
        out += [orient(arc(cx, cy, r - t, r - t, a1, a0), outer=False)]
        # close ends
        for a in (a0, a1):
            ar = math.radians(a)
            out += [poly([(cx + math.cos(ar) * r, cy + math.sin(ar) * r),
                          (cx + math.cos(ar) * (r - t), cy + math.sin(ar) * (r - t)),
                          (cx + math.cos(ar) * (r - t) + 5, cy + math.sin(ar) * (r - t)),
                          (cx + math.cos(ar) * r + 5, cy + math.sin(ar) * r)])]
    out += circle(cx, cy, 38)
    return out


def _server():
    """A server rack: stacked rounded rectangles with slots."""
    out = []
    sw, sh = 380, 110
    sx0 = CX - sw / 2
    for i in range(3):
        sy0 = IY0 + 60 + i * (sh + 30)
        out += [rrect(sx0, sy0, sx0 + sw, sy0 + sh, 20)]
        out += [rrect(sx0 + 20, sy0 + 20, sx0 + sw - 20, sy0 + sh - 20, 10)]
        out += circle(sx0 + 50, sy0 + sh / 2, 14)
        out += circle(sx0 + 90, sy0 + sh / 2, 14)
        out += [rect(sx0 + 130, sy0 + sh / 2 - 8, sx0 + sw - 40, sy0 + sh / 2 + 8)]
    return out


def _database():
    """A database cylinder: ellipse top, body, ellipse bottom curve."""
    rw, rh = 200, 60
    cx = CX
    top_y = IY1 - rh
    bot_y = IY0 + rh
    t = 36
    out = []
    # top ellipse
    out += [orient(arc(cx, top_y, rw, rh, 0, 360), outer=True)]
    out += [orient(arc(cx, top_y, rw - t, rh - t * rh / rw, 360, 0), outer=False)]
    # body sides
    out += [rect(cx - rw, bot_y, cx - rw + t, top_y)]
    out += [rect(cx + rw - t, bot_y, cx + rw, top_y)]
    # bottom curve
    out += [orient(arc(cx, bot_y, rw, rh, 180, 360), outer=True)]
    out += [orient(arc(cx, bot_y, rw - t, rh - t * rh / rw, 360, 180), outer=False)]
    # middle line
    mid_y = (top_y + bot_y) / 2
    out += [orient(arc(cx, mid_y, rw, rh, 180, 360), outer=True)]
    out += [orient(arc(cx, mid_y, rw - t, rh - t * rh / rw, 360, 180), outer=False)]
    return out


def _lock():
    """A padlock (Font Awesome style, standalone icon)."""
    return _pl_lock()


def _flag():
    """A flag on a pole."""
    t = 36
    px = IX0 + 60
    out = [rect(px, IY0, px + t, IY1)]
    # flag cloth (wavy right edge approximated)
    fx0 = px + t
    fx1 = IX1 - 30
    fy0 = IY1 - 40
    fy1 = IY1 - 260
    out += [poly([(fx0, fy0), (fx0, fy1), (fx1 - 40, fy1 - 30), (fx1, (fy0 + fy1) / 2),
                  (fx1 - 40, fy0 + 30), (fx0, fy0)])]
    return out


def _git_branch():
    """Octicons git-branch: circles connected by lines (similar to pl-branch but standalone)."""
    return _pl_branch()


def _git_commit():
    """Octicons git-commit: a circle on a horizontal line with two side nodes."""
    t = 40
    cy = CY
    out = [rect(IX0, cy - t / 2, IX1, cy + t / 2)]
    out += circle(CX, cy, 70, 70 - t)
    out += circle(IX0 + 40, cy, 40, 40 - t)
    out += circle(IX1 - 40, cy, 40, 40 - t)
    return out


def _git_merge():
    """Octicons git-merge: two branches merging into one."""
    t = 40
    x_left = IX0 + 60
    x_right = IX1 - 60
    y_top = IY1 - 60
    y_bot = IY0 + 60
    y_mid = CY
    out = []
    out += circle(x_left, y_top, 45, 45 - t)
    out += circle(x_left, y_bot, 45, 45 - t)
    out += circle(x_right, y_mid, 45, 45 - t)
    out += [bar(x_left, y_top, x_right - 40, y_mid, t)]
    out += [bar(x_left, y_bot, x_right - 40, y_mid, t)]
    return out


def _git_pull_request():
    """Octicons git-pull-request: branch with a down arrow."""
    t = 40
    x = IX0 + 80
    ax = x + 160
    out = [rect(x - t / 2, IY0 + 80, x + t / 2, IY1 - 80)]
    out += circle(x, IY1 - 80, 45, 45 - t)
    out += circle(x, IY0 + 80, 45, 45 - t)
    out += [bar(x, CY + 60, ax, CY + 60, t)]
    out += [bar(ax, CY + 60, ax, CY - 100, t)]
    out += [poly([(ax - 50, CY - 80), (ax, CY - 160), (ax + 50, CY - 80)])]
    return out


def _repo():
    """Octicons repo: a book shape."""
    bw, bh = 300, 420
    bx0, by0 = CX - bw / 2, CY - bh / 2
    bx1, by1 = bx0 + bw, by0 + bh
    t = 36
    return [
        rect(bx0, by0, bx1, by1),
        rect(bx0 + t, by0 + t, bx1 - t, by1 - t),
        rect(bx0, by0, bx0 + t + 20, by1),
    ]


# ---------------------------------------------------------------------------------------------
# Seti-UI / Devicons file-type badges: a rounded square with a 2-3 letter monogram.
# Drawn as the badge outline; the letters are simple geometric forms.

def _badge(letters, accent_bar=True):
    """A rounded-square file badge outline."""
    bw = 400
    bx0, by0 = CX - bw / 2, CY - bw / 2
    bx1, by1 = bx0 + bw, by0 + bw
    return [rrect(bx0, by0, bx1, by1, 60), rrect(bx0 + 28, by0 + 28, bx1 - 28, by1 - 28, 40)]


def _letter_l(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h), rect(x0, y0, x0 + w, y0 + t)]


def _letter_j(x0, y0, w, h, t):
    return [rect(x0 + w - t, y0 + h * 0.3, x0 + w, y0 + h),
            rect(x0, y0 + h * 0.3, x0 + w, y0 + h * 0.3 + t),
            rect(x0, y0, x0 + t, y0 + h * 0.3 + t)]


def _letter_s(x0, y0, w, h, t):
    return [rect(x0, y0 + h - t, x0 + w, y0 + h),
            rect(x0, y0 + h / 2 - t / 2, x0 + w, y0 + h / 2 + t / 2),
            rect(x0, y0, x0 + w, y0 + t),
            rect(x0, y0 + h / 2, x0 + t, y0 + h),
            rect(x0 + w - t, y0, x0 + w, y0 + h / 2)]


def _letter_h(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h), rect(x0 + w - t, y0, x0 + w, y0 + h),
            rect(x0, y0 + h / 2 - t / 2, x0 + w, y0 + h / 2 + t / 2)]


def _letter_t(x0, y0, w, h, t):
    return [rect(x0, y0 + h - t, x0 + w, y0 + h), rect(x0 + w / 2 - t / 2, y0, x0 + w / 2 + t / 2, y0 + h)]


def _letter_m(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h), rect(x0 + w - t, y0, x0 + w, y0 + h),
            bar(x0, y0 + h, x0 + w / 2, y0 + h * 0.4, t), bar(x0 + w / 2, y0 + h * 0.4, x0 + w, y0 + h, t)]


def _letter_p(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h),
            rect(x0, y0 + h - t, x0 + w, y0 + h),
            rect(x0 + w - t, y0 + h / 2, x0 + w, y0 + h),
            rect(x0, y0 + h / 2 - t / 2, x0 + w, y0 + h / 2 + t / 2)]


def _letter_y(x0, y0, w, h, t):
    return [bar(x0, y0 + h, x0 + w / 2, y0 + h / 2, t), bar(x0 + w, y0 + h, x0 + w / 2, y0 + h / 2, t),
            rect(x0 + w / 2 - t / 2, y0, x0 + w / 2 + t / 2, y0 + h / 2 + t / 2)]


def _letter_c(x0, y0, w, h, t):
    return [rect(x0, y0 + h - t, x0 + w, y0 + h), rect(x0, y0, x0 + w, y0 + t),
            rect(x0, y0, x0 + t, y0 + h)]


def _letter_d(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h), rect(x0 + w - t, y0, x0 + w, y0 + h),
            rect(x0, y0 + h - t, x0 + w, y0 + h), rect(x0, y0, x0 + w, y0 + t)]


def _letter_b(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h),
            rect(x0, y0 + h - t, x0 + w, y0 + h),
            rect(x0, y0 + h / 2 - t / 2, x0 + w, y0 + h / 2 + t / 2),
            rect(x0, y0, x0 + w, y0 + t),
            rect(x0 + w - t, y0 + h / 2, x0 + w, y0 + h),
            rect(x0 + w - t, y0, x0 + w, y0 + h / 2)]


def _letter_r(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h),
            rect(x0, y0 + h - t, x0 + w, y0 + h),
            rect(x0 + w - t, y0 + h / 2, x0 + w, y0 + h),
            rect(x0, y0 + h / 2 - t / 2, x0 + w, y0 + h / 2 + t / 2),
            bar(x0 + w / 2, y0 + h / 2, x0 + w, y0, t)]


def _letter_a(x0, y0, w, h, t):
    return [bar(x0, y0, x0 + w / 2, y0 + h, t), bar(x0 + w, y0, x0 + w / 2, y0 + h, t),
            rect(x0 + w * 0.2, y0 + h * 0.35, x0 + w * 0.8, y0 + h * 0.35 + t)]


def _letter_n(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h), rect(x0 + w - t, y0, x0 + w, y0 + h),
            bar(x0, y0 + h, x0 + w, y0, t)]


def _letter_e(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h),
            rect(x0, y0 + h - t, x0 + w, y0 + h),
            rect(x0, y0 + h / 2 - t / 2, x0 + w, y0 + h / 2 + t / 2),
            rect(x0, y0, x0 + w, y0 + t)]


def _letter_x(x0, y0, w, h, t):
    return [bar(x0, y0, x0 + w, y0 + h, t), bar(x0, y0 + h, x0 + w, y0, t)]


def _letter_o(x0, y0, w, h, t):
    cx, cy = x0 + w / 2, y0 + h / 2
    rx, ry = w / 2, h / 2
    return [orient(arc(cx, cy, rx, ry, 0, 360), outer=True),
            orient(arc(cx, cy, rx - t, ry - t, 360, 0), outer=False)]


def _letter_g(x0, y0, w, h, t):
    return _letter_c(x0, y0, w, h, t) + [rect(x0 + w / 2, y0, x0 + w, y0 + t),
                                          rect(x0 + w - t, y0, x0 + w, y0 + h / 2)]


def _letter_v(x0, y0, w, h, t):
    return [bar(x0, y0 + h, x0 + w / 2, y0, t), bar(x0 + w, y0 + h, x0 + w / 2, y0, t)]


def _letter_u(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h), rect(x0 + w - t, y0, x0 + w, y0 + h),
            rect(x0, y0, x0 + w, y0 + t)]


def _letter_i(x0, y0, w, h, t):
    return [rect(x0 + w / 2 - t / 2, y0, x0 + w / 2 + t / 2, y0 + h)]


def _letter_f(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h),
            rect(x0, y0 + h - t, x0 + w, y0 + h),
            rect(x0, y0 + h / 2 - t / 2, x0 + w * 0.8, y0 + h / 2 + t / 2)]


def _letter_k(x0, y0, w, h, t):
    return [rect(x0, y0, x0 + t, y0 + h),
            bar(x0 + w, y0 + h, x0 + t, y0 + h / 2, t),
            bar(x0 + t, y0 + h / 2, x0 + w, y0, t)]


def _letter_w(x0, y0, w, h, t):
    return [bar(x0, y0 + h, x0 + w * 0.25, y0, t), bar(x0 + w * 0.25, y0, x0 + w * 0.5, y0 + h * 0.6, t),
            bar(x0 + w * 0.5, y0 + h * 0.6, x0 + w * 0.75, y0, t), bar(x0 + w * 0.75, y0, x0 + w, y0 + h, t)]


def _letter_q(x0, y0, w, h, t):
    return _letter_o(x0, y0, w, h, t) + [bar(x0 + w * 0.6, y0 + h * 0.4, x0 + w, y0, t)]


def _letter_plus(x0, y0, w, h, t):
    """Plus sign (+) for C++ badge."""
    cx, cy = x0 + w / 2, y0 + h / 2
    return [rect(cx - t / 2, y0, cx + t / 2, y0 + h),
            rect(x0, cy - t / 2, x0 + w, cy + t / 2)]


def _letter_sharp(x0, y0, w, h, t):
    """Sharp/number sign (#) for C# badge."""
    return [bar(x0 + w * 0.3, y0, x0 + w * 0.2, y0 + h, t),
            bar(x0 + w * 0.7, y0, x0 + w * 0.6, y0 + h, t),
            rect(x0, y0 + h * 0.35, x0 + w, y0 + h * 0.35 + t),
            rect(x0, y0 + h * 0.65 - t, x0 + w, y0 + h * 0.65)]


def _letter_8(x0, y0, w, h, t):
    """Digit 8 for Kubernetes (k8s) badge."""
    cx = x0 + w / 2
    return [orient(arc(cx, y0 + h * 0.72, w * 0.35, h * 0.25, 0, 360), outer=True),
            orient(arc(cx, y0 + h * 0.72, w * 0.35 - t, h * 0.25 - t, 360, 0), outer=False),
            orient(arc(cx, y0 + h * 0.28, w * 0.40, h * 0.25, 0, 360), outer=True),
            orient(arc(cx, y0 + h * 0.28, w * 0.40 - t, h * 0.25 - t, 360, 0), outer=False)]


def _letter_z(x0, y0, w, h, t):
    return [rect(x0, y0 + h - t, x0 + w, y0 + h),
            bar(x0 + w, y0 + h, x0, y0, t),
            rect(x0, y0, x0 + w, y0 + t)]


def _file_badge(letter_fns):
    """A file-type badge: rounded square with letter monograms inside.
    Letters scale down to fit the badge's inner area (344 units wide)."""
    bw = 400
    pad = 28
    inner_w = bw - 2 * pad - 16  # usable width inside the inner rounded rect
    bx0, by0 = CX - bw / 2, CY - bw / 2
    out = [rrect(bx0, by0, bx0 + bw, by0 + bw, 60)]
    out += [rrect(bx0 + pad, by0 + pad, bx0 + bw - pad, by0 + bw - pad, 40)]
    n = len(letter_fns)
    gap = 20 if n > 2 else 30
    lw = min(200, (inner_w - (n - 1) * gap) / n)
    lh = min(200, lw * 1.2)
    t = max(20, min(30, lw * 0.2))
    total_w = n * lw + (n - 1) * gap
    start_x = CX - total_w / 2
    ly = CY - lh / 2
    for i, fn in enumerate(letter_fns):
        lx = start_x + i * (lw + gap)
        out += fn(lx, ly, lw, lh, t)
    return out


# ---------------------------------------------------------------------------------------------
# the registry: {codepoint: [contour]}

def glyphs():
    g = {}
    # Powerline
    g[0xE0A0] = _pl_branch()
    g[0xE0A1] = _pl_line_number()
    g[0xE0A2] = _pl_lock()
    g[0xE0A3] = _pl_globe()
    g[0xE0B4] = _pl_half_circle(True, True)
    g[0xE0B5] = _pl_half_circle(False, True)
    g[0xE0B6] = _pl_half_circle(True, False)
    g[0xE0B7] = _pl_half_circle(False, False)
    g[0xE0C0] = _pl_flame(True, False)
    g[0xE0C1] = _pl_flame(True, True)
    # Seti-UI / general file icons
    g[0xE613] = _folder(False)  # seti-folder
    g[0xE617] = _home()  # seti-home
    g[0xF07B] = _folder(False)  # fa-folder
    g[0xF07C] = _folder(True)  # fa-folder-open
    g[0xF15B] = _file(True)  # fa-file
    g[0xF016] = _file(True)  # fa-file-o (file-text)
    g[0xF015] = _home()  # fa-house
    # Font Awesome general
    g[0xF002] = _search()
    g[0xF013] = _gear()
    g[0xF023] = _lock()
    g[0xF060] = _arrow('left')
    g[0xF061] = _arrow('right')
    g[0xF062] = _arrow('up')
    g[0xF063] = _arrow('down')
    g[0xF00C] = _check()
    g[0xF00D] = _times()
    g[0xF011] = _power()
    g[0xF017] = _clock()
    g[0xF024] = _flag()
    g[0xF0E7] = _bolt()
    g[0xF0C2] = _cloud()
    g[0xF120] = _terminal()
    g[0xF121] = _code()
    g[0xF135] = _rocket()
    g[0xF1EB] = _wifi()
    g[0xF233] = _server()
    g[0xF1C0] = _database()
    # Octicons (git)
    g[0xF401] = _repo()
    g[0xF417] = _git_commit()
    g[0xF418] = _git_branch()
    g[0xF419] = _git_merge()
    g[0xF407] = _git_pull_request()
    # Seti file-type badges
    g[0xE60E] = _file_badge([_letter_h, _letter_t, _letter_m, _letter_l])  # HTML
    g[0xE614] = _file_badge([_letter_c, _letter_s, _letter_s])  # CSS
    g[0xE60C] = _file_badge([_letter_j, _letter_s])  # JS
    g[0xE606] = _file_badge([_letter_p, _letter_y])  # Python
    g[0xE603] = _file_badge([_letter_s, _letter_a, _letter_s, _letter_s])  # Sass
    g[0xE605] = _file_badge([_letter_r, _letter_u, _letter_b, _letter_y])  # Ruby
    g[0xE608] = _file_badge([_letter_p, _letter_h, _letter_p])  # PHP
    g[0xE609] = _file_badge([_letter_m, _letter_d])  # Markdown
    g[0xE615] = _file_badge([_letter_c, _letter_f, _letter_g])  # Config
    g[0xE619] = _file_badge([_letter_x, _letter_m, _letter_l])  # XML
    g[0xE61F] = _file_badge([_letter_h, _letter_s])  # Haskell
    g[0xE620] = _file_badge([_letter_l, _letter_u, _letter_a])  # Lua
    g[0xE604] = _file_badge([_letter_r, _letter_a, _letter_i, _letter_l, _letter_s])  # Rails
    g[0xE60B] = _file_badge([_letter_l, _letter_e, _letter_s, _letter_s])  # Less
    # ---- Round 17: expanded language icons (Devicons codepoints) ----
    g[0xE8CA] = _file_badge([_letter_t, _letter_s])  # TypeScript
    g[0xE724] = _file_badge([_letter_g, _letter_o])  # Go
    g[0xE7A8] = _file_badge([_letter_r, _letter_u, _letter_s, _letter_t])  # Rust
    g[0xE738] = _file_badge([_letter_j, _letter_a, _letter_v, _letter_a])  # Java
    g[0xE646] = _file_badge([_letter_c, _letter_plus])  # C++ (seti-cpp)
    g[0xE7B2] = _file_badge([_letter_c, _letter_sharp])  # C#
    g[0xE755] = _file_badge([_letter_s, _letter_w, _letter_i, _letter_f, _letter_t])  # Swift
    g[0xE81B] = _file_badge([_letter_k, _letter_o, _letter_t])  # Kotlin
    g[0xE798] = _file_badge([_letter_d, _letter_a, _letter_r, _letter_t])  # Dart
    g[0xE737] = _file_badge([_letter_s, _letter_c, _letter_a, _letter_l, _letter_a])  # Scala
    g[0xE73C] = _file_badge([_letter_p, _letter_y])  # Python (dev-python, alt codepoint)
    g[0xE74E] = _file_badge([_letter_j, _letter_s])  # JavaScript (dev, alt codepoint)
    g[0xE736] = _file_badge([_letter_h, _letter_t, _letter_m, _letter_l])  # HTML5 (dev, alt)
    g[0xE749] = _file_badge([_letter_c, _letter_s, _letter_s])  # CSS3 (dev, alt)
    # ---- Round 17: frameworks ----
    g[0xE7BA] = _file_badge([_letter_r, _letter_e, _letter_a, _letter_c, _letter_t])  # React
    g[0xE8DC] = _file_badge([_letter_v, _letter_u, _letter_e])  # Vue
    g[0xE71C] = _file_badge([_letter_n, _letter_g])  # Angular
    g[0xE8B7] = _file_badge([_letter_s, _letter_v, _letter_e, _letter_l, _letter_t, _letter_e])  # Svelte
    g[0xE71D] = _file_badge([_letter_d, _letter_j])  # Django
    g[0xE73F] = _file_badge([_letter_l, _letter_a, _letter_r, _letter_a, _letter_v, _letter_e, _letter_l])  # Laravel
    # ---- Round 17: tools ----
    g[0xE7B0] = _file_badge([_letter_d, _letter_o, _letter_c, _letter_k, _letter_e, _letter_r])  # Docker
    g[0xE81D] = _file_badge([_letter_k, _letter_8, _letter_s])  # Kubernetes
    g[0xE702] = _git_branch()  # Git (dev-git)
    g[0xE709] = _file_badge([_letter_g, _letter_h])  # GitHub
    g[0xE7EB] = _file_badge([_letter_g, _letter_l])  # GitLab
    g[0xE7C5] = _file_badge([_letter_v, _letter_i, _letter_m])  # Vim
    g[0xE83A] = _file_badge([_letter_n, _letter_v, _letter_i, _letter_m])  # Neovim
    g[0xE7CF] = _file_badge([_letter_e, _letter_m, _letter_a, _letter_c, _letter_s])  # Emacs
    g[0xE8DA] = _file_badge([_letter_v, _letter_s, _letter_c, _letter_o, _letter_d, _letter_e])  # VSCode
    # ---- Round 17: cloud/DevOps ----
    g[0xE7AD] = _file_badge([_letter_a, _letter_w, _letter_s])  # AWS
    g[0xE754] = _file_badge([_letter_a, _letter_z])  # Azure
    g[0xE7F1] = _file_badge([_letter_g, _letter_c, _letter_p])  # Google Cloud
    g[0xE8BD] = _file_badge([_letter_t, _letter_f])  # Terraform
    g[0xE723] = _file_badge([_letter_a, _letter_n])  # Ansible
    g[0xE767] = _file_badge([_letter_j, _letter_e, _letter_n, _letter_k, _letter_i, _letter_n, _letter_s])  # Jenkins
    g[0xE776] = _file_badge([_letter_n, _letter_g, _letter_i, _letter_n, _letter_x])  # Nginx
    # ---- Round 17: databases ----
    g[0xE76E] = _file_badge([_letter_p, _letter_g])  # PostgreSQL
    g[0xE704] = _file_badge([_letter_m, _letter_y])  # MySQL
    g[0xE76D] = _file_badge([_letter_r, _letter_e, _letter_d, _letter_i, _letter_s])  # Redis
    g[0xE7A4] = _file_badge([_letter_m, _letter_o, _letter_n, _letter_g, _letter_o])  # MongoDB
    g[0xE7C4] = _file_badge([_letter_s, _letter_q, _letter_l])  # SQLite
    # ---- Round 17: operating systems ----
    g[0xE712] = _file_badge([_letter_l, _letter_i, _letter_n, _letter_u, _letter_x])  # Linux
    g[0xE73A] = _file_badge([_letter_u, _letter_b, _letter_u])  # Ubuntu
    g[0xE77D] = _file_badge([_letter_d, _letter_e, _letter_b])  # Debian
    g[0xE7D9] = _file_badge([_letter_f, _letter_e, _letter_d, _letter_o, _letter_r, _letter_a])  # Fedora
    g[0xE732] = _file_badge([_letter_a, _letter_r, _letter_c, _letter_h])  # Arch
    g[0xE711] = _file_badge([_letter_m, _letter_a, _letter_c])  # macOS
    g[0xE70F] = _file_badge([_letter_w, _letter_i, _letter_n])  # Windows
    # ---- Round 17: file formats ----
    g[0xE80B] = _file_badge([_letter_j, _letter_s, _letter_o, _letter_n])  # JSON
    g[0xE73E] = _file_badge([_letter_m, _letter_d])  # Markdown (dev, alt codepoint)
    g[0xE760] = _terminal()  # Bash/shell
    g[0xE71E] = _file_badge([_letter_n, _letter_p, _letter_m])  # npm
    g[0xE718] = _file_badge([_letter_n, _letter_o, _letter_d, _letter_e])  # Node.js
    return g
