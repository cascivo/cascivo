"""Round 17: the S in the Bold desktop files is whole at text sizes, and every font file's OS/2 table says what its cmap covers."""
import glob
import os
import unicodedata
import unittest

from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = os.environ.get('CASCIVO_FAMILY') or 'sans'
DIST = os.path.join(HERE, '..', '..', f'cascivo-{NAME}', 'fonts')
FILES = sorted(glob.glob(os.path.join(DIST, '*.ttf')) + glob.glob(os.path.join(DIST, '*.woff2')))
BOLD = [f for f in FILES if f.endswith(('-Bold.ttf', '-BoldItalic.ttf'))]  # Serif and Condensed have no desktop files
CODE_PAGES = {1252: 0, 1250: 1, 1251: 2, 1253: 3, 1254: 4, 1257: 7, 1258: 8}  # code page: its ulCodePageRange1 bit


class BoldDesktopS(unittest.TestCase):
    @unittest.skipUnless(BOLD, 'this family has no Bold desktop file, or run src/build.py first')
    def test_has_no_slit(self):
        try:
            import freetype
        except ImportError:
            self.skipTest('pip install freetype-py')
        for path in BOLD:
            face = freetype.Face(path)
            cap = TTFont(path)['OS/2'].sCapHeight
            for ch in 'SЅŚŜŞŠȘ':
                for px in range(9, 25):
                    face.set_pixel_sizes(0, px)
                    face.load_char(ch, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_AUTOHINT)
                    g = face.glyph
                    b = g.bitmap
                    # the letter's own rows, clear of its top and bottom edge: an accent's gap is not the S's
                    rows = [max(b.buffer[y * b.pitch:y * b.pitch + b.width]) for y in range(b.rows)
                            if 1 <= g.bitmap_top - y - 0.5 <= cap * px / 1000 - 1]
                    with self.subTest(file=os.path.basename(path), ch=ch, px=px):
                        self.assertGreaterEqual(min(rows), 128, 'a pale or blank row through the letter')


def ranges(cmap):
    """A Unicode range bit is claimed from six characters up (a lone arrow or ornament is no support for its block);
    a code page only when every printable character of it is there (soft hyphen is a format control)."""
    from fontTools.ttLib.tables.O_S_2f_2 import OS2_UNICODE_RANGES

    unicode_bits = {bit for bit, blocks in enumerate(OS2_UNICODE_RANGES) if sum(lo <= c <= hi for _, (lo, hi) in blocks for c in cmap) >= 6}
    pages = set()
    for page, bit in CODE_PAGES.items():
        text = bytes([*range(0x20, 0x7F), *range(0x80, 0x100)]).decode(f'cp{page}', 'ignore')
        if all(ord(c) in cmap for c in text if unicodedata.category(c) not in ('Cc', 'Cf')):
            pages.add(bit)
    return unicode_bits, pages


@unittest.skipUnless(FILES, 'run src/build.py first')
class Os2Ranges(unittest.TestCase):
    def test_match_the_cmap_in_every_file(self):
        for path in FILES:
            font = TTFont(path)
            os2 = font['OS/2']
            with self.subTest(file=os.path.basename(path)):
                unicode_bits, pages = ranges(set(font.getBestCmap()))
                self.assertEqual(os2.getUnicodeRanges(), unicode_bits)
                self.assertEqual({i for i in range(32) if os2.ulCodePageRange1 >> i & 1}, pages)
                self.assertEqual(os2.ulCodePageRange2, 0)

    def test_full_fonts_claim_their_signs_and_code_pages(self):
        for path in (f for f in FILES if f.endswith('[opsz,wght].ttf')):
            os2 = TTFont(path)['OS/2']
            with self.subTest(file=os.path.basename(path)):
                # punctuation, currency, arrows, maths; box drawing and blocks in Mono
                signs = {31, 33, 37, 38} | ({43, 44} if NAME == 'mono' else set())
                self.assertLessEqual(signs, os2.getUnicodeRanges())
                for bit in CODE_PAGES.values():
                    self.assertTrue(os2.ulCodePageRange1 >> bit & 1, f'code page bit {bit}')


if __name__ == '__main__':
    unittest.main()
