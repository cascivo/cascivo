"""Sibling-family hook: one engine, several families (fonts/PLAN-families.md).

CASCIVO_FAMILY=mono|serif|condensed loads fonts/cascivo-<name>/src/family.py on top of this engine.
Unset (or 'sans'), every hook is a no-op and the Sans build is byte-identical.

CASCIVO_FAMILY=math (EXTENDS) is not a design of its own: it is Sans with more glyphs (fonts/PLAN-math.md). Its module is loaded and its
files are saved as a sibling's, but NAME and ACTIVE stay Sans's, so every drawing rule that asks for them draws what Sans ships.

A family module may define (all optional):
  NAME, PS                family name and PostScript stem
  ITALIC = False          build the italic too
  tune(p)                 after params.P.__init__: move any master number (V, cn, S, xh, ...)
  glyph(g, p, name)       after a glyph is drawn, before spacing: add strokes, set g.sb / g.adv_fixed
  composites(o, comp)     add composites of its own, for every master: comp(name, [(glyph, dx, dy, scale)], advance, cp)
  master(o)               after a master is drawn and composed: e.g. force one advance (mono)
  fea(text) -> text       filter the feature source (e.g. drop kerning)
  vf(font)                after the variable font is finished, before any file is saved: e.g. monospace metadata
  STATICS = ()            (style, wght) pairs: static TTFs cut at opsz 14 beside the variable font
  woff2(font)             before a WOFF2 is saved: e.g. set font.flavorData (WOFF2's hmtx transform)
  WEB = None              code points: write one WOFF2 with only these, in place of the full and the Latin one
  web(font)               after WEB's subset is cut, before it is saved: e.g. put back what the subsetter cannot carry
  BROTLI_TRIES = False    True: compress the WOFF2s the several ways Sans does (build.BROTLI_TRIES) and keep the smallest
and override drawings with the `override(name)` decorator below.
"""

import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.environ.get('CASCIVO_FAMILY', 'sans')  # which family's files are being made
EXTENDS = BUILD == 'math'  # Sans with more glyphs, see above
NAME = 'sans' if EXTENDS else BUILD  # whose drawing rules apply
ACTIVE = NAME != 'sans'
SAVED = BUILD != 'sans'  # has a module, and files, of its own
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', f'cascivo-{BUILD}'))
_mod = None


def load():
    """Import the family module. Called by build.py once glyphs.py is loaded, so a family can override drawings."""
    global _mod
    if SAVED and _mod is None:
        spec = importlib.util.spec_from_file_location(f'cascivo_family_{BUILD}', os.path.join(ROOT, 'src', 'family.py'))
        _mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_mod)
    return _mod


def get(attr, default=None):
    return getattr(_mod, attr, default) if _mod is not None else default


def tune(p):
    f = get('tune')
    if f:
        f(p)


def glyph(g, p, name):
    f = get('glyph')
    if f:
        f(g, p, name)


def master(o):
    f = get('master')
    if f:
        f(o)


def composites(o, comp):
    f = get('composites')
    if f:
        f(o, comp)


def fea(text):
    f = get('fea')
    return f(text) if f else text


def vf(font):
    f = get('vf')
    if f:
        f(font)


def woff2(font):
    f = get('woff2')
    if f:
        f(font)


def web(font):
    f = get('web')
    if f:
        f(font)


def override(name):
    """Replace the drawing of an existing glyph (keeps its codepoints and order)."""
    import glyphs as GL

    def deco(fn):
        GL.GLYPHS[name] = (GL.GLYPHS[name][0], fn)
        return fn

    return deco
