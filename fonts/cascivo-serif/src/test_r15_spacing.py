"""Round 15 spacing and mark gates on the Serif (the checks are the Sans's, src/test_r15_space.py), and the italic's v w y before u."""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

import test_r15_space as space  # noqa: E402  as a module, so the Sans class is not run again here

FONTS = os.path.join(HERE, '..', 'fonts')
UPRIGHT, ITALIC = (os.path.join(FONTS, f'CascivoSerif{s}[opsz,wght].ttf') for s in ('', '-Italic'))


class Spacing(space.Spacing):
    PATHS = (UPRIGHT, ITALIC)
    F_PATHS = PATHS

    def test_italic_diagonals_clear_u_when_heavy(self):
        # yu vu wu at -1 to -6 at opsz 48
        self.clear(('yu', 'vu', 'wu'), 4, (14, 48), (700, 900))


if __name__ == '__main__':
    unittest.main()
