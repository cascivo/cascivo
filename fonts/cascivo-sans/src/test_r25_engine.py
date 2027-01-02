"""Round 25: the characters every family gained (arrows, shapes, raised and lowered signs, fractions, transliteration letters), and the
Symbols web file that carries the signs the Latin file leaves out. Run for a sibling with CASCIVO_FAMILY=mono|serif|condensed."""

import glob
import json
import os
import re
import unicodedata
import unittest

from fontTools.pens.areaPen import AreaPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.subset import parse_unicodes
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

import extras
from build import DIST, LATIN, LATIN_ITALIC

FONTS = sorted(glob.glob(os.path.join(glob.escape(DIST), '*wght].ttf')))
MONO = os.environ.get('CASCIVO_FAMILY') == 'mono'


def codes(text):
    out = set()
    for a, b in re.findall(r'U\+([0-9A-F]+)(?:-([0-9A-F]+))?', text):
        out |= set(range(int(a, 16), int(b or a, 16) + 1))
    return out


@unittest.skipUnless(FONTS, 'fonts not built')
class Characters(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.at = {(os.path.basename(p), w, o): instantiateVariableFont(TTFont(p), {'wght': w, 'opsz': o})
                  for p in FONTS for w, o in ((100, 14), (400, 14), (900, 14), (900, 48))}

    def box(self, font, ch):
        pen = BoundsPen(font.getGlyphSet())
        font.getGlyphSet()[font.getBestCmap()[ord(ch)]].draw(pen)
        return pen.bounds

    def each(self):
        return self.at.values()

    def test_every_character_is_there(self):
        for path in FONTS:
            self.assertEqual({f'U+{c:04X}' for c in (extras.SIGNS | extras.LETTERS) - set(TTFont(path).getBestCmap())
                              - ({0x21D4} if MONO else set())}, set(), path)  # Mono's ⇔ needs more than a cell

    def test_letters_with_a_mark_contain_it(self):
        # the mark is ink of its own over or under the letter, never inside it
        for font in self.each():
            for cp in extras.LETTERS:
                parts = unicodedata.normalize('NFD', chr(cp))
                if len(parts) < 2:
                    continue
                base, box = self.box(font, parts[0]), self.box(font, chr(cp))
                below = [m for m in parts[1:] if unicodedata.combining(m) in (202, 220)]
                if below:
                    self.assertLess(box[1], base[1] - 20, chr(cp))
                if len(below) < len(parts) - 1:
                    self.assertGreater(box[3], base[3] + 20 if parts[0] not in 'ij' else 0, chr(cp))

    def test_the_eight_arrows_are_one_set(self):
        for (name, _, _), font in self.at.items():
            if 'Italic' in name:  # its slant widens the one pair and narrows the other
                continue
            size = lambda ch: [b - a for a, b in zip(self.box(font, ch)[:2], self.box(font, ch)[2:])]  # noqa: B023, E731
            ne = size('↗')
            for ch in '↖↘↙':
                for a, b in zip(ne, size(ch)):
                    self.assertAlmostEqual(a, b, delta=0.12 * max(ne), msg=ch)

    def test_shapes_do_not_lean_and_keep_their_width(self):
        # a legend's square or a star stands upright beside an italic label too, and one weight's grid fits another's
        for font in self.each():
            gs, cmap = font.getGlyphSet(), font.getBestCmap()
            for ch in '■□●○':
                x0, y0, x1, y1 = self.box(font, ch)
                self.assertAlmostEqual(x1 - x0, y1 - y0, delta=3, msg=ch)
            pen = AreaPen(gs)
            gs[cmap[ord('■')]].draw(pen)
            x0, y0, x1, y1 = self.box(font, '■')
            self.assertAlmostEqual(abs(pen.value), (x1 - x0) * (y1 - y0), delta=40)

    def test_raised_signs_sit_with_the_raised_figures(self):
        for font in self.each():
            two, two_low = self.box(font, '²'), self.box(font, '₂')
            for hi, lo in zip('⁺⁻⁼⁽⁾', '₊₋₌₍₎'):
                a, b = self.box(font, hi), self.box(font, lo)
                self.assertGreater((a[1] + a[3]) / 2, two[1], hi)
                self.assertLess((a[1] + a[3]) / 2, two[3], hi)
                self.assertLess(b[3], two_low[3] + 120, lo)
                self.assertAlmostEqual(a[2] - a[0], b[2] - b[0], delta=2, msg=hi)

    def test_fractions_keep_their_figures_apart_from_the_bar(self):
        for font in self.each():
            adv = {font['hmtx'][font.getBestCmap()[ord(c)]][0] for c in '⅕⅖⅗⅘⅙⅚⅜⅝⅞'}
            self.assertLess(max(adv) - min(adv), 140)


@unittest.skipUnless(FONTS, 'fonts not built')
class WebFiles(unittest.TestCase):
    def test_every_character_reaches_the_web(self):
        # ∞ ≈ ‰ ⅔ ★ were in the fonts, but no published rule loaded them: the reader saw a system font's
        with open(os.path.join(DIST, 'web-ranges.json'), encoding='utf-8') as fh:
            ranges = json.load(fh)
        for path in FONTS:
            stem = os.path.basename(path).replace('[opsz,wght].ttf', '')
            name = f'{stem}-Symbols[opsz,wght].woff2'
            whole = {c for c in TTFont(path).getBestCmap() if c >= 0x20 and c not in (0x200B, 0xFEFF)}  # nothing to draw
            # the range the page's rule gives the Latin file; the file may hold more, which no browser would look for there
            latin = set(parse_unicodes(LATIN_ITALIC if stem == 'CascivoSans-Italic' else LATIN))
            self.assertLessEqual(latin & whole, set(TTFont(os.path.join(DIST, f'{stem}-Latin[opsz,wght].woff2')).getBestCmap()))
            symbols = set(TTFont(os.path.join(DIST, name)).getBestCmap())
            listed = codes(ranges[name])
            with self.subTest(font=stem):
                letters = {c for c in whole if 0x100 <= c < 0x2000 or 0x20A0 <= c <= 0x20BF or c in (0xFB01, 0xFB02)}
                self.assertEqual({hex(c) for c in whole - latin - letters - listed}, set(), 'no web file carries them')
                self.assertEqual(listed - symbols, set(), 'the range promises what the file lacks')
                self.assertEqual(listed & latin, set(), 'the Latin rule loads them already')

    def test_symbols_files_stay_small(self):
        for path in glob.glob(os.path.join(glob.escape(DIST), '*-Symbols*.woff2')):
            self.assertLess(os.path.getsize(path), 18_000 if MONO else 15_000, path)


if __name__ == '__main__':
    unittest.main()
