import unittest

from fontTools.ttLib import TTFont

import benchmark as B


class BenchmarkScores(unittest.TestCase):
    def test_pairwise_win_rate_and_ties(self):
        values = {'a': 3, 'b': 2, 'c': 2}
        self.assertEqual(B.pairwise_scores(values, 'higher'), {'a': 1.0, 'b': 0.25, 'c': 0.25})
        self.assertEqual(B.pairwise_scores(values, 'lower'), {'a': 0.0, 'b': 0.75, 'c': 0.75})

    def test_missing_loses_to_present(self):
        scores = B.pairwise_scores({'a': None, 'b': 4}, 'higher')
        self.assertEqual(scores, {'a': 0.0, 'b': 1.0})
        scores = B.pairwise_scores({'a': None, 'b': 4}, 'lower')
        self.assertEqual(scores, {'a': 0.0, 'b': 1.0})

    def test_equal_category_score_is_unweighted(self):
        results = {
            name: {'metrics': {key: ((1 if name == 'a' else 0) if B.DIRECTIONS[key] == 'higher' else (0 if name == 'a' else 1)) for key in B.DIRECTIONS}}
            for name in ('a', 'b')
        }
        scores = B.score_results(results)
        self.assertEqual(scores['equal_category_scores'], {'a': 1.0, 'b': 0.0})
        self.assertEqual(scores['equal_category_winner'], ['a'])

    def test_leave_one_category_out_recomputes_winner(self):
        results = {
            name: {'metrics': {key: ((1 if name == ('a' if key != 'nerd_font_icons' else 'b') else 0) if B.DIRECTIONS[key] == 'higher' else (0 if name == ('a' if key != 'nerd_font_icons' else 'b') else 1)) for key in B.DIRECTIONS}}
            for name in ('a', 'b')
        }
        scores = B.score_results(results)
        self.assertEqual(scores['leave_one_category_out']['coverage']['winner'], ['a'])
        self.assertEqual(scores['leave_one_category_out']['features']['winner'], ['a'])

    def test_generated_formats_match_repository_style(self):
        text = B.format_json({'short': [1, 2, 3], 'long': [1, 2, 3, 4]})
        self.assertIn('"short": [1, 2, 3]', text)
        self.assertIn('"long": [\n', text)
        self.assertEqual(B.markdown_table(('A', 'Long'), [('x', '1')]), [
            '| A   | Long |',
            '| --- | ---- |',
            '| x   | 1    |',
        ])

    def test_woff2_normalization_is_byte_repeatable(self):
        unicodes = set(range(0x20, 0x7F))
        first = B._woff2_bytes(TTFont(B.CASCIVO), unicodes)
        second = B._woff2_bytes(TTFont(B.CASCIVO), unicodes)
        self.assertEqual(first, second)

    def test_report_contains_raw_metrics_and_sensitivity(self):
        data = {
            'font_commit': 'abc123',
            'benchmark_version': 1,
            'results': {
                name: {'metrics': {key: 1 for key in B.DIRECTIONS}, 'sources': [], 'version': 'test'}
                for name in ('Cascivo Mono', 'Reference')
            },
            'scores': B.score_results({
                name: {'metrics': {key: 1 for key in B.DIRECTIONS}, 'sources': [], 'version': 'test'}
                for name in ('Cascivo Mono', 'Reference')
            }),
        }
        report = B.render_report(data)
        self.assertIn('Raw measurements', report)
        self.assertIn('Leave-one-category-out sensitivity', report)
        self.assertIn('abc123', report)


if __name__ == '__main__':
    unittest.main()
