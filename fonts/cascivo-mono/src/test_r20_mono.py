"""Round 20 gates, Mono: the caron of ď ť stands clear of its letter, { } € $ % § hold their weight beside bold figures with their counters open."""
import os
import unittest

import numpy as np
from scipy import ndimage as ndi

import test_r13  # noqa: F401  (puts the engine's src on the path)
from test_r13 import CMAP, FONT, HERE

FILES = [os.path.join(HERE, '..', 'fonts', f'CascivoMono{s}[opsz,wght].ttf') for s in ('', '-Italic')]
SIZES = (8, 14, 48)
EVERY = [(f, w, o) for f in FILES for w in (100, 250, 400, 550, 700, 800, 900) for o in SIZES]
HEAVY = [(f, w, o) for f in FILES for w in (700, 900) for o in SIZES]
# least ink of a sign beside the 5's (before: { 0.72 / 0.68, € 0.91 / 0.82, $ 1.09 / 1.04, % 0.86 / 0.78, § 0.84 at 400);
# § at 700 and 900 is as heavy as its hooks allow: at the 5's weight they close in the cell
SHARE = {400: {'§': 0.98}, 700: {'{': 0.78, '}': 0.78, '€': 0.99, '$': 1.12, '%': 0.92, '§': 0.88}, 900: {'{': 0.77, '}': 0.77, '€': 0.92, '$': 1.08, '%': 0.84, '§': 0.82}}
EIGHT = np.ones((3, 3))


def mask(font, ch, wght, opsz):
    import quality

    return np.asarray(quality.raster(font, CMAP[ord(ch)], wght, opsz))


def parts(m):
    """The connected parts of the ink, largest first."""
    lab, n = ndi.label(m, EIGHT)
    return sorted((lab == i for i in range(1, n + 1)), key=lambda q: -q.sum())


def holes(m):
    lab, _ = ndi.label(~np.pad(m, 1))
    return sorted(int(n) for n in np.bincount(lab.ravel())[2:] if n > 60)  # without specks of a pixel or two


def white(parts):
    """Least distance between two parts."""
    return min(ndi.distance_transform_edt(~a)[b].min() for i, a in enumerate(parts) for b in parts[i + 1:])


def share(font, ch, wght, opsz):
    """Ink of a sign beside the figure 5's."""
    return mask(font, ch, wght, opsz).sum() / mask(font, '5', wght, opsz).sum()


class Round20(unittest.TestCase):
    def test_caron_clear_of_its_letter(self):
        # one shape instead of two at every weight and size: a d and a t with a flag
        for font, wght, opsz in EVERY:
            for ch in 'ďť':
                with self.subTest(ch=ch, wght=wght, opsz=opsz, font=os.path.basename(font)):
                    p = parts(mask(font, ch, wght, opsz))
                    self.assertEqual(len(p), 2)
                    self.assertGreaterEqual(white(p), 20)
                    self.assertGreater(np.argwhere(p[1])[:, 1].mean(), np.argwhere(p[0])[:, 1].mean())  # at the right

    def test_caron_letters_keep_cell_and_counter(self):
        for ch in 'ďť':
            self.assertEqual(FONT['hmtx'][CMAP[ord(ch)]][0], 600)
        for font, wght, opsz in EVERY:
            with self.subTest(wght=wght, opsz=opsz, font=os.path.basename(font)):
                self.assertLessEqual(np.ptp(np.flatnonzero(mask(FILES[0], 'ď', wght, opsz).any(0))) + 1, 552)
                counter = holes(mask(font, 'ď', wght, opsz))
                self.assertEqual(len(counter), 1)
                self.assertGreaterEqual(counter[0], 0.4 * holes(mask(font, 'd', wght, opsz))[0])

    def test_signs_weigh_as_the_figures(self):
        # of JetBrains Mono's at 700 / 900: { } were 0.86 / 0.80, € 0.85 / 0.78, % 0.82 / 0.80, $ 0.90 / 0.89
        for font in FILES:
            for wght, signs in SHARE.items():
                for ch, least in signs.items():
                    with self.subTest(ch=ch, wght=wght, font=os.path.basename(font)):
                        self.assertGreaterEqual(share(font, ch, wght, 14), least)

    def test_braces_no_darker_than_brackets(self):
        # round 8's fault, 1.4-1.55x: it came back at once when the pen reached the hooks' stretch (_delims)
        for font, wght, opsz in HEAVY:
            for a, b in ('{[', '}]'):
                with self.subTest(ch=a, wght=wght, opsz=opsz, font=os.path.basename(font)):
                    self.assertLessEqual(share(font, a, wght, opsz), share(font, b, wght, opsz))

    def test_signs_stay_open(self):
        for font, wght, opsz in HEAVY:
            with self.subTest(wght=wght, opsz=opsz, font=os.path.basename(font)):
                self.assertEqual(holes(mask(font, '€', wght, opsz)), [])  # the C's lower end meets the bar
                self.assertEqual(len(holes(mask(font, '$', wght, opsz))), 2)
                self.assertGreaterEqual(holes(mask(font, '$', wght, opsz))[0], 2500)
                p = parts(mask(font, '%', wght, opsz))
                self.assertEqual(len(p), 3)
                self.assertGreaterEqual(white(p), 22)
                self.assertGreaterEqual(holes(mask(font, '%', wght, opsz))[0], 6000)

if __name__ == '__main__':
    unittest.main()
