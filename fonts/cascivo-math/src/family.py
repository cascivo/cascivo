"""Cascivo Math: Cascivo Sans with the signs of formulas and the MATH table browsers lay them out by (fonts/PLAN-math.md).

Letters, figures and operators are Sans's own (family.EXTENDS): the web file leaves the letters and figures out and a page takes them from
Sans, so a + drawn here has to be the + drawn there. Built with CASCIVO_FAMILY=math; not shipped yet.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import glyphs as GL  # noqa: E402  the engine has loaded these before this module (family.load)
import math_table  # noqa: E402
import signs  # noqa: E402
import symbols  # noqa: E402

NAME = 'Cascivo Math'
PS = 'CascivoMath'
VERSION = '0.1.0'
WEB = signs.WEB

GL.glyph('uni221A', 0x221A)(symbols._one_size(symbols._root))  # Sans draws the root, but has no bytes for it

_masters = []


def master(o):
    if not any((o.p.wght, o.p.opsz) == (m.p.wght, m.p.opsz) for m in _masters):  # Black is drawn again at the end, as a reference for kerning
        _masters.append(o)


def vf(font):
    math_table.add(font, _masters)


web = math_table.vary  # subsetting drops the variation data MATH points to
