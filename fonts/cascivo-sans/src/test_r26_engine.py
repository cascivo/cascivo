"""Rounds 26, 27 and 29: the signs and the S weigh what the letters beside them do. Measured on the outline: its area over half its perimeter is
the mean stroke, and its share of the n's is compared with that of the family's reference (Inter, Source Serif 4, Roboto Condensed, JetBrains
Mono, each at the same weight; read once, 2027-01, as the tests must not depend on those fonts). Run for a sibling with CASCIVO_FAMILY."""

import functools
import os
import unittest

import pathops
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.perimeterPen import PerimeterPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

from build import DIST, PS

FAMILY = os.environ.get('CASCIVO_FAMILY') or 'sans'
VF = os.path.join(DIST, f'{PS}[opsz,wght].ttf')
LIGHT, DARK = 0.79, 1.36  # times the reference's share: below it a sign is a scratch beside the letters, above it a blot
REFERENCE = {
    'sans': {
        100: {'™': 1.01, '“': 0.889, ',': 0.889, '°': 1.034, '/': 1.036, '\\': 0.996, '~': 0.992, '@': 1.035, '|': 0.995, '#': 1.015, '«': 0.949, '(': 0.995, '{': 1.009, '[': 0.993, '¥': 1.002, '¢': 1.013, '+': 0.986, '=': 0.951, '<': 0.983},
        400: {'™': 0.555, '“': 0.809, ',': 0.809, '°': 0.94, '/': 0.919, '\\': 0.919, '~': 0.912, '@': 0.961, '|': 0.922, '#': 0.938, '«': 0.858, '(': 1.014, '{': 0.933, '[': 0.979, '¥': 0.977, '¢': 0.949, '+': 0.938, '=': 0.876, '<': 0.946},
        900: {'™': 0.447, '“': 0.681, ',': 0.681, '°': 0.794, '/': 0.89, '\\': 0.89, '~': 0.814, '@': 0.939, '|': 1.085, '#': 0.929, '«': 0.767, '(': 1.039, '{': 0.966, '[': 1.022, '¥': 0.922, '¢': 0.863, '+': 0.87, '=': 0.801, '<': 0.897},
    },
    'serif': {
        200: {'™': 0.748, '“': 0.978, ',': 0.968, '°': 0.972, '/': 0.937, '\\': 0.937, '~': 1.02, '@': 0.953, '|': 1.016, '#': 0.967, '«': 0.894, '(': 0.976, '{': 0.937, '[': 1.015, '¥': 0.952, '¢': 1.0, '+': 1.048, '=': 0.983, '<': 0.991},
        400: {'™': 0.592, '“': 0.775, ',': 0.809, '°': 0.603, '/': 0.793, '\\': 0.793, '~': 0.761, '@': 0.782, '|': 0.845, '#': 0.856, '«': 0.784, '(': 0.98, '{': 0.801, '[': 0.936, '¥': 0.819, '¢': 0.851, '+': 0.818, '=': 0.749, '<': 0.779},
        900: {'™': 0.487, '“': 0.614, ',': 0.667, '°': 0.429, '/': 0.793, '\\': 0.793, '~': 0.671, '@': 0.672, '|': 0.808, '#': 0.789, '«': 0.635, '(': 0.861, '{': 0.758, '[': 0.872, '¥': 0.707, '¢': 0.732, '+': 0.706, '=': 0.638, '<': 0.701},
    },
    'condensed': {
        100: {'™': 0.92, '“': 0.889, ',': 1.018, '°': 1.068, '/': 1.002, '\\': 0.984, '~': 0.946, '@': 1.034, '|': 1.138, '#': 0.989, '«': 1.029, '(': 0.962, '{': 0.976, '[': 1.011, '¥': 1.018, '¢': 0.991, '+': 0.989, '=': 0.942, '<': 0.956},
        400: {'™': 0.456, '“': 0.766, ',': 0.8, '°': 0.785, '/': 0.813, '\\': 0.903, '~': 0.867, '@': 0.812, '|': 0.86, '#': 0.846, '«': 0.72, '(': 0.898, '{': 0.956, '[': 1.01, '¥': 0.968, '¢': 0.971, '+': 1.0, '=': 0.821, '<': 0.884},
        900: {'™': 0.422, '“': 0.581, ',': 0.676, '°': 0.568, '/': 0.724, '\\': 1.004, '~': 0.747, '@': 0.73, '|': 0.613, '#': 0.691, '«': 0.587, '(': 0.783, '{': 0.861, '[': 1.046, '¥': 0.96, '¢': 0.896, '+': 0.934, '=': 0.725, '<': 0.827},
    },
    'mono': {
        100: {'™': 0.685, '“': 1.124, ',': 1.124, '°': 0.934, '/': 1.046, '\\': 1.046, '~': 0.905, '@': 1.023, '|': 1.036, '#': 0.964, '«': 0.921, '(': 1.107, '{': 0.999, '[': 1.022, '¥': 1.03, '¢': 0.986, '+': 0.984, '=': 0.885, '<': 0.933},
        400: {'™': 0.603, '“': 0.959, ',': 0.959, '°': 0.713, '/': 1.035, '\\': 1.035, '~': 0.911, '@': 0.939, '|': 1.047, '#': 0.86, '«': 0.86, '(': 1.022, '{': 0.996, '[': 1.041, '¥': 0.991, '¢': 0.966, '+': 0.976, '=': 0.86, '<': 0.892},
        800: {'™': 0.436, '“': 0.808, ',': 0.808, '°': 0.575, '/': 1.023, '\\': 1.023, '~': 0.826, '@': 0.871, '|': 1.05, '#': 0.83, '«': 0.811, '(': 1.035, '{': 1.035, '[': 1.069, '¥': 0.948, '¢': 0.9, '+': 1.001, '=': 0.862, '<': 0.848},
    },
}


@functools.lru_cache(maxsize=None)
def at(wght):
    return instantiateVariableFont(TTFont(VF), {'wght': wght, 'opsz': 14})


@functools.lru_cache(maxsize=None)
def outline(ch, wght):
    font = at(wght)
    gs, path = font.getGlyphSet(), pathops.Path()
    gs[font.getBestCmap()[ord(ch)]].draw(path.getPen(glyphSet=gs))
    path.simplify()
    return path


@functools.lru_cache(maxsize=None)
def stroke(ch, wght):
    area, perimeter = AreaPen(), PerimeterPen()
    outline(ch, wght).draw(area)
    outline(ch, wght).draw(perimeter)
    return abs(area.value) / (perimeter.value / 2)


@unittest.skipUnless(os.path.exists(VF), 'fonts not built')
class Weight(unittest.TestCase):
    def test_signs_weigh_what_the_references_do(self):
        for wght, shares in REFERENCE[FAMILY].items():
            for ch, ref in shares.items():
                if FAMILY == 'mono' and ch == '|':
                    continue  # lighter than JetBrains Mono's on purpose: test_family.test_bar_lighter_than_the_stem
                with self.subTest(wght=wght, char=ch):
                    k = stroke(ch, wght) / stroke('n', wght) / ref
                    self.assertGreater(k, LIGHT)
                    self.assertLess(k, DARK)

    def test_regular_s_stands_with_its_capitals(self):
        # round 29: 0.83-0.92 of the references' at Regular
        ref = {'sans': 1.062, 'serif': 1.047, 'condensed': 1.03, 'mono': 1.055}[FAMILY]
        self.assertGreater(stroke('S', 400) / stroke('n', 400), 0.92 * ref)

    def test_tilde_is_a_wave_with_flat_ends(self):
        # Black's inner edge folded to a notch; a half turn maps the sign on itself, and the trough is as thick as a stroke
        for wght in (100, 400, 700, 900):
            with self.subTest(wght=wght):
                x0, y0, x1, y1 = outline('~', wght).bounds
                self.assertLess((y1 - y0) / (x1 - x0), 0.62)
                self.assertGreater(stroke('~', wght), 0.72 * stroke('+', wght))

    def test_numbersign_and_yen_keep_their_whites_open(self):
        # round 27: the whites inside a Black # were slits, the two bars of ¥ a hair apart (4 units in Condensed)
        import numpy as np
        from fontTools.pens.freetypePen import FreeTypePen

        for ch, least in (('#', 24), ('¥', 22)):
            font = at(900)
            pen = FreeTypePen(font.getGlyphSet())
            font.getGlyphSet()[font.getBestCmap()[ord(ch)]].draw(pen)
            ink = pen.array(width=800, height=1000) > 0.5
            col = ink[:, [int(font['hmtx'][font.getBestCmap()[ord(ch)]][0] * f) for f in ((0.5,) if ch == '#' else (0.27,))][0]]
            ys = np.flatnonzero(col)
            gaps = [int(b - a - 1) for a, b in zip(ys, ys[1:]) if b - a > 1]
            with self.subTest(char=ch):
                self.assertTrue(gaps)
                self.assertGreater(min(gaps), least)


if __name__ == '__main__':
    unittest.main()
