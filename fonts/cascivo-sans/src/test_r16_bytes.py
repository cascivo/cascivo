"""Round 16: the static Regular leaves out kerning that is 0 throughout at its weight and size, and still sets text as the variable font does."""
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, '..', 'fonts')
STATIC, VF = (os.path.join(DIST, n) for n in ('CascivoSans-Regular.woff2', 'CascivoSans[opsz,wght].ttf'))
TEXT = ('AVATAR To Ty LY fV fW díl bílý šířit Уї Гї “Quoted” (f) 1/2 71.4 Привет, Ελλάδα Μαΐου Łódź l’été rồi ếh', 'fX fY ľk łk ưn У. Г, ’s “A” ÄÖ')


@unittest.skipUnless(os.path.exists(STATIC) and os.path.exists(VF), 'run src/build.py first')
class StaticRegular(unittest.TestCase):
    def test_sets_text_as_the_variable_font(self):
        try:
            import uharfbuzz as hb
        except ImportError:
            self.skipTest('pip install uharfbuzz')
        from fontTools.ttLib import TTFont
        import io

        def line(path, text, variations):
            font = TTFont(path)
            font.flavor = None
            raw = io.BytesIO()
            font.save(raw)
            shaper = hb.Font(hb.Face(raw.getvalue()))
            shaper.set_variations(variations)
            buf = hb.Buffer()
            buf.add_str(text)
            buf.guess_segment_properties()
            hb.shape(shaper, buf)
            return [(i.cluster, p.x_advance, p.x_offset, p.y_offset) for i, p in zip(buf.glyph_infos, buf.glyph_positions)]

        for text in TEXT:
            with self.subTest(text=text):
                self.assertEqual(line(STATIC, text, {}), line(VF, text, {'wght': 400, 'opsz': 14}))

    def test_carries_no_idle_kerning(self):
        from fontTools.ttLib import TTFont

        gpos = TTFont(STATIC)['GPOS'].table
        used = {i for r in gpos.FeatureList.FeatureRecord if r.FeatureTag == 'kern' for i in r.Feature.LookupListIndex}
        self.assertTrue(used)
        for i in used:
            values = []
            for st in gpos.LookupList.Lookup[i].SubTable:
                st = getattr(st, 'ExtSubTable', st)
                records = [r for ps in st.PairSet for r in ps.PairValueRecord] if st.Format == 1 else [r for c in st.Class1Record for r in c.Class2Record]
                values += [v for r in records for value in (r.Value1, r.Value2) if value for v in vars(value).values()]
            self.assertTrue(any(values), f'kerning lookup {i} is 0 throughout')


if __name__ == '__main__':
    unittest.main()
