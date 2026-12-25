"""Round 15 gates on the Condensed: the Sans's spacing and mark checks (src/test_r15_space.py) on its font."""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'cascivo-sans', 'src'))

import test_r15_space as space  # noqa: E402  as a module, so the Sans class is not run again here

PATH = os.path.join(HERE, '..', 'fonts', 'CascivoCondensed[opsz,wght].ttf')


class Spacing(space.Spacing):
    PATHS = (PATH,)
    F_PATHS = PATHS


if __name__ == '__main__':
    unittest.main()
