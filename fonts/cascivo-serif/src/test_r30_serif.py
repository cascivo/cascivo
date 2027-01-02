"""Round 30 gates, Serif: quotes and apostrophes leave no holes, bold quotes are narrower, and the i's dot stands off its stem in text."""
import unittest

from test_r12 import FACES, runs
from test_r22_serif import cut

CLOSING = {p for q in '’”“' for low in ',.' for p in (low + q, q + low)}  # “ closes in German and Czech
LOW = {q + c for q in '‚„' for c in 'TVWY'}
FLOOR = 10  # units of white between a quote and its neighbour; ī beside one in Bold Italic headlines is the nearest


def kern(c, pair):
    return c.advances(pair)[0] - c.advances(pair[0])[0]


class Round30(unittest.TestCase):
    def test_quotes_take_less_room(self):
        # ’ before 284 / 315 / 324 (italic 299 / 315 / 319), Source Serif 4 225 / 248 / 257 (273 / 284 / 288); “ 473 / 588 / 622, 440 / 483 / 502
        most = {400: (250, 450), 700: (275, 510), 900: (285, 535)}
        for face, path in FACES:
            for wght, (one, two) in most.items():
                c = cut(path, wght, 14)
                for ch, top in (('’', one), ('‘', one), ('”', two), ('“', two), ('„', two)):
                    with self.subTest(face=face, wght=wght, ch=ch):
                        self.assertLessEqual(c.advances(ch)[0], top)

    def test_low_signs_go_under_the_quotes(self):
        # 0 before, Source Serif 4 -55 to -120 (italic ”, -60 and “, -40 at Black)
        for face, path in FACES:
            for wght in (100, 400, 700, 900):
                c = cut(path, wght, 14)
                for pair in sorted(CLOSING | LOW):
                    with self.subTest(face=face, wght=wght, pair=pair):
                        self.assertLessEqual(kern(c, pair), -50)

    def test_quotes_touch_nothing(self):
        beside = 'abcdefghijklmnopqrstuvwxyzàéîïīABDEHIJLMORSTVWY019'
        pairs = [q + ch for q in '’”“‘' for ch in beside] + [ch + q for q in '’”“‘' for ch in beside + '!?)'] + ['„' + ch for ch in beside if ch != 'j'] + sorted(CLOSING | LOW)
        for face, path in FACES:
            for wght in (100, 400, 700, 900):
                for opsz in (8, 14, 48):
                    c = cut(path, wght, opsz)
                    near = {p: int(w) for p in pairs if (w := c.white(*p)) < FLOOR}
                    with self.subTest(face=face, wght=wght, opsz=opsz):
                        self.assertEqual(near, {})

    def test_the_tittle_stands_off_in_text(self):
        # 62 / 58 units at Regular / Bold before, one blurred pixel at 13 px; Source Serif 4 101 / 71. Black's 57 is its own already
        for face, path in FACES:
            for wght, least in ((200, 80), (300, 80), (400, 80), (700, 62), (900, 52)):
                for opsz in (8, 11, 14):
                    for ch in 'ij':
                        (top, dot), (stem, _) = runs(cut(path, wght, opsz).rows(ch)[0].any(1))[:2]
                        with self.subTest(face=face, wght=wght, opsz=opsz, ch=ch):
                            self.assertGreaterEqual(stem - top - dot, least)


if __name__ == '__main__':
    unittest.main()
