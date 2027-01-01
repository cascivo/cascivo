"""Cascivo Math: Cascivo Sans with the signs of formulas and the MATH table browsers lay them out by (fonts/PLAN-math.md).

Letters, figures and operators are Sans's own (family.EXTENDS): the web file leaves upright letters and figures out and a page takes them
from Sans, so a + drawn here has to be the + drawn there. Built with CASCIVO_FAMILY=math.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import draw  # noqa: E402  (the engine's glyphs.py and symbols.py are loaded before this module, see its family.load)
import math_table  # noqa: E402
import signs  # noqa: E402
import symbols  # noqa: E402

NAME = 'Cascivo Math'
PS = 'CascivoMath'
VERSION = '0.1.0'
WEB = signs.WEB

symbols.SANS_SIGNS = tuple(n for n in symbols.SANS_SIGNS if n != 'uni2211')  # Sans's ∑ is its letter Σ, draw.py's an operator

glyph = draw.place
composites = draw.composites

_masters = []


def master(o):
    o.kind.update(dict.fromkeys(draw.ADDED, 'lerp'))
    o.kind['invisible'] = 'fixed'
    if not any((o.p.wght, o.p.opsz) == (m.p.wght, m.p.opsz) for m in _masters):  # Black is drawn again at the end, as a reference for kerning
        _masters.append(o)


def vf(font):
    math_table.add(font, _masters)


def web(font):
    math_table.vary(font)  # subsetting dropped the variation data MATH points to
    # unhinted, as the sibling families are: a seventh of the file
    for tag in ('fpgm', 'prep', 'cvt ', 'cvar'):
        if tag in font:
            del font[tag]
    for g in font['glyf'].glyphs.values():
        g.expand(font['glyf'])
        g.removeHinting()
