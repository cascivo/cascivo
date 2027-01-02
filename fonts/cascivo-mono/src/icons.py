"""Developer icons on the Nerd Fonts codepoints (https://www.nerdfonts.com/cheat-sheet).

The signs terminals, prompts and file trees print, on box.py's cell (600 wide, line box 1000/-300). The codepoints are
the Nerd Fonts patcher's, so shell and editor configs work without remapping. The drawings are our own.

Ranges:
  U+E0A3         Powerline: column number (box.py draws the branch, line number and padlock, E0A0-E0A2, and E0B0-E0B3)
  U+E0B4-E0B7    Powerline extra: half-circle dividers, solid and thin
  U+F002-F1EB    Font Awesome: search, check, cross, power, gear, home, file, clock, lock, flag, arrows, folders, cloud,
                 bolt, terminal, code, rocket, database, wifi
  U+F233         server
  U+F401-F419    Octicons: repo, pull request, commit, branch, merge
  SAME           codepoints of other sets that show one of these pictures (U+26A1 is the bolt)

No language or product logos: they cannot be told apart at cell size, and a terminal's fallback icon font shows the
real ones, which a placeholder square here would block.

One icon box for all but Powerline: about 500 x 500 around (300, 365), pen about 60, so each reads at 14 px.
"""

import math

from geom import L, arc, orient

W, ASC, DESC = 600, 1000, -300
CX, CY = W / 2, 365  # the icons' centre: mid-capital, where the text around them sits
PEN = 60
THIN = 90  # box.py's LIGHT: the pen of its thin divider
OVER_X = 20  # past the flat edge: a terminal rounds cells to whole pixels, and a seam showed otherwise

# {alias: source}: one drawing, two characters
SAME = {0x26A1: 0xF0E7, 0xE613: 0xF07B, 0xE617: 0xF015, 0xE702: 0xF418, 0xE760: 0xF120}


def _closed(pts, outer=True):
    return orient([L(a, b) for a, b in zip(pts, pts[1:] + pts[:1])], outer=outer)


def rect(x0, y0, x1, y1, outer=True):
    return _closed([(x0, y0), (x0, y1), (x1, y1), (x1, y0)], outer)


def rrect(x0, y0, x1, y1, r, outer=True):
    segs = []
    for cx, cy, a, end in ((x1 - r, y0 + r, 270, (x1, y1 - r)), (x1 - r, y1 - r, 0, (x0 + r, y1)),
                           (x0 + r, y1 - r, 90, (x0, y0 + r)), (x0 + r, y0 + r, 180, (x1 - r, y0))):
        segs += arc(cx, cy, r, r, a, a + 90)
        segs.append(L(segs[-1][-1], end))
    return orient(segs, outer=outer)


def disc(cx, cy, r, outer=True):
    return orient(arc(cx, cy, r, r, 0, 360), outer=outer)


def ring(cx, cy, r, inner):
    return [disc(cx, cy, r), disc(cx, cy, inner, outer=False)]


def path(pts, t=PEN):
    """An open line through `pts`, t thick, corners mitred, ends cut square."""
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        near = pts[max(i - 1, 0) : i + 2]
        ns = []
        for (ax, ay), (bx, by) in zip(near, near[1:]):
            d = math.hypot(bx - ax, by - ay)
            ns.append(((ay - by) / d, (bx - ax) / d))
        k = t / 2 / (1 + ns[0][0] * ns[1][0] + ns[0][1] * ns[1][1] if len(ns) == 2 else 1)
        nx, ny = sum(n[0] for n in ns) * k, sum(n[1] for n in ns) * k
        left.append((x + nx, y + ny))
        right.append((x - nx, y - ny))
    return _closed(left + right[::-1])


def band(cx, cy, r, t, a0, a1):
    """An arc t thick as one closed contour: outer arc, end, inner arc back, end."""
    outer, inner = arc(cx, cy, r, r, a0, a1), arc(cx, cy, r - t, r - t, a1, a0)
    return orient([*outer, L(outer[-1][-1], inner[0][1]), *inner, L(inner[-1][-1], outer[0][1])], outer=True)


# --- Powerline ---------------------------------------------------------------------------------


def _column():
    """'CN', laid out and penned as box.py's 'LN'."""
    t = 76
    return [
        path([(330, 792), (110, 792), (110, 430), (330, 430)], t),
        path([(270, -130), (270, 270)], t),
        path([(490, -130), (490, 270)], t),
        _closed([(270 - t / 2, 270), (270 + t / 2, 270), (490 + t / 2, -130), (490 - t / 2, -130)]),
    ]


def _half(solid, left):
    """A half ellipse from the line box's top to its bottom, as tall as box.py's arrows so that both cap a bar alike.
    Flat side on the left edge (E0B4/5); left=True is the mirror (E0B6/7)."""
    mid, h = (ASC + DESC) / 2, (ASC - DESC) / 2
    segs = [L((-OVER_X, DESC), (0, DESC)), *arc(0, mid, W, h, -90, 90), L((0, ASC), (-OVER_X, ASC))]
    if solid:
        segs.append(L((-OVER_X, ASC), (-OVER_X, DESC)))
    else:
        t = THIN
        segs += [L((-OVER_X, ASC), (-OVER_X, ASC - t)), L((-OVER_X, ASC - t), (0, ASC - t))]
        segs += arc(0, mid, W - t, h - t, 90, -90)
        segs += [L((0, DESC + t), (-OVER_X, DESC + t)), L((-OVER_X, DESC + t), (-OVER_X, DESC))]
    if left:
        segs = [(s[0],) + tuple((W - x, y) for x, y in s[1:]) for s in segs]
    return [orient(segs, outer=True)]


# --- signs -------------------------------------------------------------------------------------


def _search():
    return [*ring(250, 415, 200, 130), path([(375, 290), (525, 140)], 90)]


def _check():
    return [path([(75, 370), (230, 215), (525, 535)], 85)]


def _cross():
    return [path([(110, 175), (490, 555)], 80), path([(110, 555), (490, 175)], 80)]


def _power():
    return [band(CX, 345, 230, 70, 130, 410), rect(CX - 35, 370, CX + 35, 625)]


def _gear():
    pts = []
    for i in range(8):
        for da, r in ((-16, 180), (-11, 255), (11, 255), (16, 180)):
            a = math.radians(45 * i + da)
            pts.append((CX + r * math.cos(a), CY + r * math.sin(a)))
    return [_closed(pts), disc(CX, CY, 80, outer=False)]


def _home():
    return [_closed([(300, 620), (555, 385), (480, 385), (480, 115), (355, 115), (355, 290), (245, 290), (245, 115), (120, 115), (120, 385), (45, 385)])]


def _clock():
    return [*ring(CX, CY, 250, 190), path([(CX, 510), (CX, CY), (420, CY)])]


def _lock():
    keyhole = [*arc(CX, 290, 48, 48, -60, 240), L((276, 248), (262, 170)), L((262, 170), (338, 170)), L((338, 170), (324, 248))]
    shackle = [*arc(CX, 465, 155, 155, 0, 180), L((145, 465), (145, 390)), L((145, 390), (220, 390)), L((220, 390), (220, 465)),
               *arc(CX, 465, 80, 80, 180, 0), L((380, 465), (380, 390)), L((380, 390), (455, 390)), L((455, 390), (455, 465))]
    return [rrect(80, 115, 520, 420, 35), orient(keyhole, outer=False), orient(shackle, outer=True)]


def _flag():
    return [rect(80, 115, 150, 615), _closed([(150, 600), (540, 600), (450, 455), (540, 310), (150, 310)])]


def _arrow(dx, dy):
    """Pointing along the unit vector (dx, dy)."""
    at = lambda u, v: (CX + u * dx - v * dy, CY + u * dy + v * dx)  # noqa: E731
    return [_closed([at(-250, 48), at(10, 48), at(10, 215), at(250, 0), at(10, -215), at(10, -48), at(-250, -48)])]


def _folder():
    return [_closed([(50, 140), (50, 590), (245, 590), (305, 520), (550, 520), (550, 140)])]


def _folder_open():
    back = [(45, 150), (45, 590), (230, 590), (290, 520), (480, 520), (480, 425), (145, 425)]
    return [_closed(back), _closed([(75, 140), (180, 375), (575, 375), (470, 140)])]


def _file_outline():
    page = [(100, 115), (100, 615), (370, 615), (500, 485), (500, 115)]
    hole = [(165, 180), (165, 550), (343, 550), (435, 458), (435, 180)]
    return [_closed(page), _closed(hole, outer=False), _closed([(310, 615), (310, 425), (500, 425), (500, 485), (370, 615)])]


def _file_solid():
    return [_closed([(100, 115), (100, 615), (315, 615), (315, 430), (500, 430), (500, 115)]), _closed([(365, 615), (365, 480), (500, 480)])]


def _cloud():
    return [disc(175, 295, 125), disc(315, 390, 165), disc(440, 280, 110), rect(175, 170, 440, 300)]


def _bolt():
    return [_closed([(375, 625), (105, 320), (270, 320), (215, 105), (495, 420), (325, 420)])]


def _terminal():
    return [rrect(45, 115, 555, 615, 60), rrect(105, 175, 495, 555, 15, outer=False),
            path([(160, 475), (260, 380), (160, 285)]), rect(290, 220, 445, 280)]


def _code():
    return [path([(185, 520), (70, 365), (185, 210)], 65), path([(415, 520), (530, 365), (415, 210)], 65), path([(345, 570), (255, 160)], 55)]


def _rocket():
    body = [('C', (300, 650), (370, 590), (405, 515), (405, 430)), L((405, 430), (405, 210)), L((405, 210), (195, 210)),
            L((195, 210), (195, 430)), ('C', (195, 430), (195, 515), (230, 590), (300, 650))]
    return [
        orient(body, outer=True),
        disc(CX, 430, 58, outer=False),
        _closed([(200, 370), (85, 250), (85, 140), (200, 225)]),
        _closed([(400, 370), (515, 250), (515, 140), (400, 225)]),
        _closed([(235, 165), (365, 165), (300, 60)]),
    ]


def _database():
    rx, ry = 215, 75

    def slab(top, bottom):
        a, b = arc(CX, top, rx, ry, 180, 360), arc(CX, bottom, rx, ry, 360, 180)
        return orient([*a, L(a[-1][-1], b[0][1]), *b, L(b[-1][-1], a[0][1])], outer=True)

    return [orient(arc(CX, 550, rx, ry, 0, 360), outer=True), slab(490, 355), slab(295, 185)]


def _wifi():
    return [*(band(CX, 180, r, 68, 48, 132) for r in (390, 275, 160)), disc(CX, 180, 58)]


def _server():
    out = []
    for y in (400, 115):
        out += [rrect(60, y, 540, y + 215, 35), disc(165, y + 108, 52, outer=False), rect(265, y + 73, 475, y + 143, outer=False)]
    return out


# --- git: every node a ring, and the lines stop inside its rim so the hole stays open ----------

NODE, HOLE = 90, 36
TOP, BOTTOM = 530, 200


def _node(x, y):
    return ring(x, y, NODE, HOLE)


def _trunk(x):
    return rect(x - PEN / 2, BOTTOM + 60, x + PEN / 2, TOP - 60)


def _branch():
    return [*_node(160, TOP), *_node(160, BOTTOM), *_node(440, TOP), _trunk(160), path([(440, TOP - 60), (440, 440), (370, 365), (160, 365)])]


def _merge():
    return [*_node(160, TOP), *_node(160, BOTTOM), *_node(445, 295), _trunk(160), path([(185, 470), (290, 295), (385, 295)], 65)]


def _pull_request():
    return [
        *_node(140, TOP), *_node(140, BOTTOM), *_node(450, BOTTOM), _trunk(140),
        path([(450, BOTTOM + 60), (450, TOP), (360, TOP)]),
        _closed([(245, TOP), (380, TOP + 110), (380, TOP - 110)]),
    ]


def _commit():
    return [*ring(CX, CY, 150, 70), rect(30, CY - 37, 170, CY + 37), rect(430, CY - 37, 570, CY + 37)]


def _repo():
    """A closed book: the bookmark and the page edge are cut out of the cover."""
    return [rrect(90, 115, 510, 625, 50), _closed([(285, 565), (285, 345), (355, 400), (425, 345), (425, 565)], outer=False),
            rect(165, 185, 450, 255, outer=False)]


def glyphs():
    """{codepoint: [contour]}; the codepoints in SAME are not repeated."""
    return {
        0xE0A3: _column(),
        0xE0B4: _half(True, False), 0xE0B5: _half(False, False), 0xE0B6: _half(True, True), 0xE0B7: _half(False, True),
        0xF002: _search(), 0xF00C: _check(), 0xF00D: _cross(), 0xF011: _power(), 0xF013: _gear(), 0xF015: _home(),
        0xF016: _file_outline(), 0xF017: _clock(), 0xF023: _lock(), 0xF024: _flag(),
        0xF060: _arrow(-1, 0), 0xF061: _arrow(1, 0), 0xF062: _arrow(0, 1), 0xF063: _arrow(0, -1),
        0xF07B: _folder(), 0xF07C: _folder_open(), 0xF0C2: _cloud(), 0xF0E7: _bolt(),
        0xF120: _terminal(), 0xF121: _code(), 0xF135: _rocket(), 0xF15B: _file_solid(), 0xF1C0: _database(), 0xF1EB: _wifi(),
        0xF233: _server(),
        0xF401: _repo(), 0xF407: _pull_request(), 0xF417: _commit(), 0xF418: _branch(), 0xF419: _merge(),
    }
