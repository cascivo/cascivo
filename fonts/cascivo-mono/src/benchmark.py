"""Reproducible, reference-based measurements for Cascivo Mono.

Run from the repository root after installing fonts/cascivo-sans/requirements.txt:

    python3 fonts/cascivo-mono/src/benchmark.py --refs /tmp/refs

The reference directory is intentionally external to the repository. Every input file is hashed in
benchmark.json. Scores are pairwise win rates: a win is 1, a tie is 1/2, and a loss is 0. Category
scores are unweighted means of their metrics; the equal-category score is an unweighted mean of
category scores. Missing measurements lose to present measurements. No timing or human preference
is used.
"""

import argparse
import hashlib
import io
import json
import math
import re
from collections import OrderedDict
from pathlib import Path
import sys

import freetype
import numpy as np
import uharfbuzz as hb
from fontTools import subset
from fontTools.misc.timeTools import timestampSinceEpoch
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[3]
MONO = ROOT / 'fonts' / 'cascivo-mono'
CASCIVO = MONO / 'fonts' / 'CascivoMono[opsz,wght].ttf'
CASCIVO_ITALIC = MONO / 'fonts' / 'CascivoMono-Italic[opsz,wght].ttf'
FONT_COMMIT = '023e9658d6ee408567809536f856933db1acf1b6'
BENCHMARK_VERSION = 1
NORMALIZED_TIMESTAMP = timestampSinceEpoch(1791331200)
PROVENANCE = (
    '[JetBrains Mono v2.304](https://github.com/JetBrains/JetBrainsMono/releases/tag/v2.304)',
    '[Fira Code 6.2](https://github.com/tonsky/FiraCode/releases/tag/6.2)',
    '[Cascadia Code v2407.24](https://github.com/microsoft/cascadia-code/releases/tag/v2407.24)',
    '[Nerd Fonts v3.3.0](https://github.com/ryanoasis/nerd-fonts/releases/tag/v3.3.0)',
    '[Google Fonts pinned commit d50d12f](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317) for Geist Mono and IBM Plex Mono',
)
ASCII = tuple(chr(c) for c in range(0x20, 0x7F))
ALNUM = tuple(c for c in ASCII if c.isalnum())
TERMINAL_RANGES = (
    (0x0020, 0x007E),
    (0x00A0, 0x00FF),
    (0x0100, 0x017F),
    (0x0370, 0x03FF),
    (0x0400, 0x052F),
    (0x2000, 0x206F),
    (0x20A0, 0x20CF),
    (0x2190, 0x21FF),
    (0x2200, 0x22FF),
    (0x2500, 0x259F),
    (0xE0A0, 0xE0A3),
    (0xE0B0, 0xE0B3),
)
TERMINAL_CHARSET = frozenset(cp for lo, hi in TERMINAL_RANGES for cp in range(lo, hi + 1))
WEB_RANGES = TERMINAL_RANGES[:-2]
WEB_CHARSET = frozenset(cp for lo, hi in WEB_RANGES for cp in range(lo, hi + 1))
OPERATOR_SEQUENCES = tuple(dict.fromkeys((
    '->', '=>', '<-', '<->', '<=>', '<=', '>=', '!=', '!==', '==', '===', '//', '::', '||', '|>', '<|',
    '<<', '>>', '<<<', '>>>', '<>', '..', '...', '??', '?.', '++', '**', '/*', '*/', '///', '+=', '-=',
    '*=', '/=', ':::', ':=', '|||', '->>', '-->', '--', '---', '+++', '***', '==>', '..<', '?:', '::=',
    '<!--', 'www', '%%', '<~~', '~>', '<~', '||=', '&&=', '&&', '<!---', '<!---', '=>', '==>', '<==',
    '<~~>', '<~>', '~~>', '<!--', '-->', '%%%', '&&&', '||||', '....', '::::', '====', '----',
)))
CONFUSABLE_PAIRS = (('l', 'I'), ('1', 'l'), ('1', 'I'), ('0', 'O'), ('rn', 'm'), ('cl', 'd'), ('5', 'S'), ('8', 'B'))
COUNTER_CHARS = tuple('ABDOPQRabdegopq04689')
BOX_HORIZONTAL = tuple('─━═')
RELEVANT_FEATURES = frozenset(('calt', 'liga', 'dlig', 'rlig', 'ss01', 'ss02', 'ss03', 'ss04', 'zero', 'cv01', 'cv02', 'cv03', 'cv04', 'cv05'))
METRICS = OrderedDict((
    ('coverage', (
        ('terminal_charset_recall', 'higher', 'Terminal charset recall'),
        ('nerd_font_icons', 'higher', 'Nerd Fonts PUA mappings'),
    )),
    ('features', (
        ('default_advance_safe_operator_sequences', 'higher', 'Default-feature advance-safe operator sequences'),
        ('advance_safe_operator_sequences', 'higher', 'All-features advance-safe operator sequences'),
        ('relevant_feature_count', 'higher', 'Relevant OpenType features'),
        ('variable_axis_count', 'higher', 'Variable axes'),
        ('italic_available', 'higher', 'Italic available'),
    )),
    ('grid', (
        ('ascii_advance_cv', 'lower', 'ASCII advance CV'),
        ('ascii_cell_overflow', 'lower', 'ASCII cell overflow / em'),
        ('box_horizontal_seam_error', 'lower', 'Box horizontal gap error / em'),
    )),
    ('legibility', (
        ('confusable_difference', 'higher', 'Confusable-pair pixel difference'),
        ('small_size_ink_retention', 'higher', '12 px ink retention'),
        ('x_height_ratio', 'higher', 'x-height / em'),
    )),
    ('shape', (
        ('counter_openness_regular', 'higher', 'Regular counter openness'),
        ('counter_openness_bold', 'higher', 'Bold counter openness'),
        ('regular_ink_density_delta', 'lower', 'Regular ink-density distance from median'),
        ('bold_ink_density_delta', 'lower', 'Bold ink-density distance from median'),
    )),
    ('efficiency', (
        ('shared_regular_woff2_bytes', 'lower', 'Shared-charset regular WOFF2 bytes'),
    )),
))
DIRECTIONS = {key: direction for metrics in METRICS.values() for key, direction, _ in metrics}
AUXILIARY = (
    ('cmap_characters', 'Mapped characters'),
    ('glyphs', 'Glyphs'),
    ('layout_active_operator_sequences', 'Layout-active operator sequences (all probes enabled)'),
    ('default_layout_active_operator_sequences', 'Default-feature active operator sequences'),
    ('one_glyph_per_character_sequences', 'One-output-glyph-per-input-character sequences'),
    ('box_horizontal_overshoot', 'Box horizontal overshoot / em (unscored)'),
    ('regular_ink_density', 'Regular ink density (unscored)'),
    ('bold_ink_density', 'Bold ink density (unscored)'),
    ('full_regular_woff2_bytes', 'Full Regular WOFF2 bytes (unscored)'),
    ('shared_charset_size', 'Shared subset characters'),
)


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def portable_path(path, face=None):
    path = Path(path)
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        pass
    if face is not None and face.refs is not None:
        try:
            return str(Path('refs') / path.relative_to(face.refs))
        except ValueError:
            pass
    return path.name


def close(a, b):
    return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-12)


def pairwise_scores(values, direction):
    """Return one transparent pairwise win rate per font for one metric."""
    if direction not in ('higher', 'lower'):
        raise ValueError(direction)
    names = list(values)
    out = {}
    for name in names:
        a = values[name]
        comparisons = []
        for other in names:
            if other == name:
                continue
            b = values[other]
            if a is None and b is None:
                comparisons.append(0.5)
            elif a is None:
                comparisons.append(0.0)
            elif b is None:
                comparisons.append(1.0)
            elif close(a, b):
                comparisons.append(0.5)
            else:
                won = a > b if direction == 'higher' else a < b
                comparisons.append(1.0 if won else 0.0)
        out[name] = sum(comparisons) / len(comparisons) if comparisons else 0.5
    return out


def score_results(results):
    """Score raw metric values without changing their units or choosing weights from the outcome."""
    names = list(results)
    metric_scores = {
        key: pairwise_scores({name: results[name]['metrics'].get(key) for name in names}, direction)
        for key, direction in DIRECTIONS.items()
    }
    category_scores = {
        name: {
            category: sum(metric_scores[key][name] for key, _, _ in metrics) / len(metrics)
            for category, metrics in METRICS.items()
        }
        for name in names
    }
    equal = {name: sum(category_scores[name].values()) / len(METRICS) for name in names}
    sensitivity = {}
    for dropped in METRICS:
        remaining = [category for category in METRICS if category != dropped]
        values = {name: sum(category_scores[name][category] for category in remaining) / len(remaining) for name in names}
        sensitivity[dropped] = {'scores': values, 'winner': winner(values)}
    return {
        'metric_scores': metric_scores,
        'category_scores': category_scores,
        'equal_category_scores': equal,
        'equal_category_winner': winner(equal),
        'leave_one_category_out': sensitivity,
    }


def winner(values):
    best = max(values.values())
    return sorted(name for name, value in values.items() if close(value, best))


def _ranges(font):
    return {a.axisTag: (a.minValue, a.defaultValue, a.maxValue) for a in font['fvar'].axes} if 'fvar' in font else {}


def _features(font):
    return sorted({r.FeatureTag for tag in ('GSUB', 'GPOS') if tag in font for r in font[tag].table.FeatureList.FeatureRecord})


class Face:
    def __init__(self, name, path, italic=None, bold=None, bold_italic=None):
        self.name = name
        self.path = Path(path)
        self.italic_path = Path(italic) if italic else None
        self.bold_path = Path(bold) if bold else None
        self.bold_italic_path = Path(bold_italic) if bold_italic else None
        self.font = TTFont(self.path)
        self.cmap = self.font.getBestCmap()
        self.upm = self.font['head'].unitsPerEm
        self.axes = _ranges(self.font)
        self.features = _features(self.font)
        self.version = self.font['name'].getDebugName(5) or ''
        self._instances = {}
        self._data = {}
        self._ft = {}
        self.refs = None

    def source_paths(self):
        return [p for p in (self.path, self.italic_path, self.bold_path, self.bold_italic_path) if p and p.exists()]

    def instance(self, weight=400, italic=False):
        key = (weight, italic)
        if key in self._instances:
            return self._instances[key]
        path = self.path
        if italic and self.italic_path:
            path = self.italic_path
        if weight >= 600 and self.bold_path:
            path = self.bold_italic_path if italic and self.bold_italic_path else self.bold_path
        font = TTFont(path)
        axes = _ranges(font)
        location = {}
        if 'wght' in axes:
            lo, _, hi = axes['wght']
            location['wght'] = min(max(weight, lo), hi)
        if 'opsz' in axes:
            lo, default, hi = axes['opsz']
            location['opsz'] = min(max(14, lo), hi)
        if location:
            font = instantiateVariableFont(font, location, inplace=False)
        self._instances[key] = font
        return font

    def data(self, weight=400, italic=False):
        key = (weight, italic)
        if key not in self._data:
            buf = io.BytesIO()
            font = self.instance(weight, italic)
            font.recalcTimestamp = False
            font['head'].created = NORMALIZED_TIMESTAMP
            font['head'].modified = NORMALIZED_TIMESTAMP
            font.save(buf)
            self._data[key] = buf.getvalue()
        return self._data[key]

    def bounds(self, ch, weight=400):
        font = self.instance(weight)
        gs = font.getGlyphSet()
        name = font.getBestCmap().get(ord(ch))
        if not name:
            return None
        pen = BoundsPen(gs)
        gs[name].draw(pen)
        return pen.bounds

    def advance(self, ch, weight=400):
        font = self.instance(weight)
        name = font.getBestCmap().get(ord(ch))
        return font['hmtx'].metrics[name][0] if name else None

    def shape(self, text, enabled=True):
        data = self.data()
        face = hb.Face(data)
        font = hb.Font(face)
        font.scale = (self.upm, self.upm)
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        features = {} if enabled is None else {'calt': enabled, 'liga': enabled, 'dlig': enabled, 'rlig': enabled, 'ss03': enabled, 'ss04': enabled}
        hb.shape(font, buf, features)
        return [(i.codepoint, p.x_advance, p.x_offset) for i, p in zip(buf.glyph_infos, buf.glyph_positions)]

    def bitmap(self, text, px, weight=400):
        ft_key = (id(self.data(weight)), px, weight)
        if ft_key not in self._ft:
            self._ft[ft_key] = freetype.Face(io.BytesIO(self.data(weight)))
        face = self._ft[ft_key]
        face.set_pixel_sizes(0, px)
        width, height = max(4 * px, len(text) * px * 2), 4 * px
        image = np.zeros((height, width), dtype=np.float64)
        pen_x = float(px)
        baseline = 3 * px
        for ch in text:
            face.load_char(ch, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
            glyph = face.glyph
            bitmap = glyph.bitmap
            if bitmap.width and bitmap.rows:
                rows = np.asarray(bitmap.buffer, dtype=np.float64).reshape(bitmap.rows, bitmap.pitch)[:, :bitmap.width] / 255.0
                x = int(round(pen_x)) + glyph.bitmap_left
                y = baseline - glyph.bitmap_top
                x0, y0 = max(0, x), max(0, y)
                x1, y1 = min(width, x + bitmap.width), min(height, y + bitmap.rows)
                if x1 > x0 and y1 > y0:
                    image[y0:y1, x0:x1] = np.maximum(image[y0:y1, x0:x1], rows[y0 - y:y1 - y, x0 - x:x1 - x])
            pen_x += glyph.advance.x / 64.0
        return image


def measure_coverage(face, nerd_cmap):
    terminal = len(TERMINAL_CHARSET & set(face.cmap)) / len(TERMINAL_CHARSET)
    icons = sum(1 for cp in face.cmap if 0xE000 <= cp <= 0xF8FF and cp in nerd_cmap)
    ranges = {
        f'U+{lo:04X}-{hi:04X}': len(set(range(lo, hi + 1)) & set(face.cmap)) / (hi - lo + 1)
        for lo, hi in TERMINAL_RANGES
    }
    return {'terminal_charset_recall': terminal, 'nerd_font_icons': icons, 'terminal_range_recall': ranges}


def measure_features(face):
    safe = active = default_safe = default_active = one_per_character = 0
    for seq in OPERATOR_SEQUENCES:
        if any(ord(ch) not in face.cmap for ch in seq):
            continue
        plain = face.shape(seq, False)
        default = face.shape(seq, None)
        shaped = face.shape(seq, True)
        plain_advance = sum(item[1] for item in plain)
        if default != plain:
            default_active += 1
            if close(plain_advance, sum(item[1] for item in default)):
                default_safe += 1
        if plain == shaped:
            continue
        active += 1
        if close(plain_advance, sum(item[1] for item in shaped)):
            safe += 1
        if len(plain) == len(seq) and len(shaped) == len(seq) and all(close(a[1], b[1]) for a, b in zip(plain, shaped)):
            one_per_character += 1
    return {
        'advance_safe_operator_sequences': safe,
        'layout_active_operator_sequences': active,
        'default_advance_safe_operator_sequences': default_safe,
        'default_layout_active_operator_sequences': default_active,
        'one_glyph_per_character_sequences': one_per_character,
        'relevant_feature_count': len(RELEVANT_FEATURES & set(face.features)),
        'variable_axis_count': len(face.axes),
        'italic_available': int(face.italic_path is not None and face.italic_path.exists()),
    }


def measure_grid(face):
    advances = [face.advance(ch) for ch in ASCII]
    advances = [a for a in advances if a is not None]
    mean = float(np.mean(advances))
    cv = float(np.std(advances) / mean) if mean else None
    overflows = []
    for weight in (400, 700):
        font = face.instance(weight)
        gs = font.getGlyphSet()
        cmap = font.getBestCmap()
        for ch in ASCII:
            name = cmap.get(ord(ch))
            if not name:
                continue
            pen = BoundsPen(gs)
            gs[name].draw(pen)
            if not pen.bounds:
                continue
            advance = font['hmtx'].metrics[name][0]
            overflows.append(max(0, -pen.bounds[0], pen.bounds[2] - advance) / face.upm)
    seams = []
    overshoots = []
    for ch in BOX_HORIZONTAL:
        bounds = face.bounds(ch)
        advance = face.advance(ch)
        if bounds and advance:
            seams.append((max(0, bounds[0]) + max(0, advance - bounds[2])) / face.upm)
            overshoots.append((max(0, -bounds[0]) + max(0, bounds[2] - advance)) / face.upm)
    return {
        'ascii_advance_cv': cv,
        'ascii_cell_overflow': max(overflows) if overflows else None,
        'box_horizontal_seam_error': float(np.mean(seams)) if seams else None,
        'box_horizontal_overshoot': float(np.mean(overshoots)) if overshoots else None,
    }


def measure_legibility(face):
    differences = []
    for px in (12, 13):
        for a, b in CONFUSABLE_PAIRS:
            ma, mb = face.bitmap(a, px), face.bitmap(b, px)
            denominator = ma.sum() + mb.sum()
            differences.append(float(np.abs(ma - mb).sum() / denominator) if denominator else 0.0)
    small = sum(face.bitmap(ch, 12).sum() for ch in ALNUM)
    large = sum(face.bitmap(ch, 48).sum() for ch in ALNUM)
    retention = float(small / (large * (12 / 48) ** 2)) if large else None
    bounds = face.bounds('x')
    x_height = (bounds[3] - bounds[1]) / face.upm if bounds else None
    return {
        'confusable_difference': float(np.mean(differences)),
        'small_size_ink_retention': retention,
        'x_height_ratio': x_height,
    }


def _counter_openness(face, weight):
    values = []
    for ch in COUNTER_CHARS:
        if ord(ch) not in face.cmap:
            continue
        image = face.bitmap(ch, 160, weight) > 0.5
        ink = int(image.sum())
        if not ink:
            continue
        labels, count = ndimage.label(~image)
        edge = set(np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1]))))
        enclosed = sum(int((labels == i).sum()) for i in range(1, count + 1) if i not in edge)
        if enclosed:
            values.append(enclosed / ink)
    return float(np.mean(values)) if values else None


def _ink_density(face, weight):
    values = []
    font = face.instance(weight)
    for ch in ALNUM:
        advance = face.advance(ch, weight)
        if not advance:
            continue
        advance_px = advance / face.upm * 160
        values.append(float(face.bitmap(ch, 160, weight).sum() / (advance_px * 160)))
    return float(np.mean(values)) if values else None


def measure_shape(face):
    return {
        'counter_openness_regular': _counter_openness(face, 400),
        'counter_openness_bold': _counter_openness(face, 700),
        'regular_ink_density': _ink_density(face, 400),
        'bold_ink_density': _ink_density(face, 700),
    }


def _woff2_bytes(font, unicodes=None):
    font.recalcTimestamp = False
    font['head'].created = NORMALIZED_TIMESTAMP
    font['head'].modified = NORMALIZED_TIMESTAMP
    if unicodes is not None:
        options = subset.Options()
        options.layout_features = ['*']
        options.name_IDs = ['*']
        options.name_legacy = True
        options.name_languages = ['*']
        options.notdef_outline = True
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=sorted(unicodes))
        subsetter.subset(font)
    font.flavor = 'woff2'
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def _woff2(font, unicodes=None):
    return len(_woff2_bytes(font, unicodes))


def measure_efficiency(face, shared):
    regular = face.instance(400)
    shared_size = _woff2(TTFont(io.BytesIO(face.data(400))), shared)
    full_size = _woff2(TTFont(io.BytesIO(face.data(400))))
    return {'shared_regular_woff2_bytes': shared_size, 'full_regular_woff2_bytes': full_size, 'shared_charset_size': len(shared & set(regular.getBestCmap()))}


def load_faces(refs):
    refs = Path(refs)
    faces = OrderedDict((
        ('Cascivo Mono', Face('Cascivo Mono', CASCIVO, CASCIVO_ITALIC)),
        ('JetBrains Mono', Face('JetBrains Mono', refs / 'jetbrains/fonts/variable/JetBrainsMono[wght].ttf', refs / 'jetbrains/fonts/variable/JetBrainsMono-Italic[wght].ttf')),
        ('Fira Code', Face('Fira Code', refs / 'fira/variable_ttf/FiraCode-VF.ttf')),
        ('Geist Mono', Face('Geist Mono', refs / 'GeistMono-VF.ttf', refs / 'GeistMono-Italic-VF.ttf')),
        ('IBM Plex Mono', Face('IBM Plex Mono', refs / 'IBMPlexMono-Regular.ttf', refs / 'IBMPlexMono-Italic.ttf', refs / 'IBMPlexMono-Bold.ttf', refs / 'IBMPlexMono-BoldItalic.ttf')),
        ('Cascadia Code', Face('Cascadia Code', refs / 'cascadia/ttf/CascadiaCode.ttf', refs / 'cascadia/ttf/CascadiaCodeItalic.ttf')),
    ))
    for face in faces.values():
        face.refs = refs
    return faces


def run(refs, nerd_font, commit=None):
    faces = load_faces(refs)
    nerd_path = Path(nerd_font)
    nerd = TTFont(nerd_path)
    nerd_cmap = nerd.getBestCmap()
    nerd_info = {
        'path': str(Path('nerdfont') / nerd_path.name),
        'sha256': sha256(nerd_path),
        'version': nerd['name'].getDebugName(5) or '',
        'cmap_characters': len(nerd_cmap),
    }
    results = OrderedDict()
    for name, face in faces.items():
        metrics = {}
        metrics.update(measure_coverage(face, nerd_cmap))
        metrics.update(measure_features(face))
        metrics.update(measure_grid(face))
        metrics.update(measure_legibility(face))
        metrics.update(measure_shape(face))
        results[name] = {
            'version': face.version,
            'units_per_em': face.upm,
            'cmap_characters': len(face.cmap),
            'glyphs': len(face.font.getGlyphOrder()),
            'axes': face.axes,
            'features': face.features,
            'sources': [{'path': portable_path(p, face), 'sha256': sha256(p)} for p in face.source_paths()],
            'metrics': metrics,
        }
        print(f'measured {name}', file=sys.stderr)
    shared = set.intersection(*(set(face.cmap) & WEB_CHARSET for face in faces.values()))
    for name, face in faces.items():
        results[name]['metrics'].update(measure_efficiency(face, shared))
        print(f'compressed {name}', file=sys.stderr)
    densities = {name: results[name]['metrics'].get('regular_ink_density') for name in results}
    bold_densities = {name: results[name]['metrics'].get('bold_ink_density') for name in results}
    regular_median = float(np.median([v for v in densities.values() if v is not None]))
    bold_median = float(np.median([v for v in bold_densities.values() if v is not None]))
    for name in results:
        metrics = results[name]['metrics']
        metrics['regular_ink_density_median'] = regular_median
        metrics['bold_ink_density_median'] = bold_median
        metrics['regular_ink_density_delta'] = abs(metrics['regular_ink_density'] - regular_median) if metrics.get('regular_ink_density') is not None else None
        metrics['bold_ink_density_delta'] = abs(metrics['bold_ink_density'] - bold_median) if metrics.get('bold_ink_density') is not None else None
    scores = score_results({name: result for name, result in results.items()})
    return {
        'benchmark_version': BENCHMARK_VERSION,
        'font_commit': commit or FONT_COMMIT,
        'nerd_font': nerd_info,
        'method': {
            'provenance': list(PROVENANCE),
            'categories': {category: [{'metric': key, 'direction': direction, 'label': label} for key, direction, label in metrics] for category, metrics in METRICS.items()},
            'terminal_charset_characters': len(TERMINAL_CHARSET),
            'shared_web_charset_characters': len(shared),
            'operator_sequences': list(OPERATOR_SEQUENCES),
            'confusable_pairs': CONFUSABLE_PAIRS,
            'rendering': 'FreeType coverage, no hinting; regular 400 and bold 700; confusables at 12 and 13 px',
            'operator_features': 'default and all-features (calt, liga, dlig, rlig, ss03, ss04) advance safety are scored; default activity and one-glyph-per-character counts are context',
            'scoring': 'pairwise win=1, tie=0.5, loss=0; unweighted metric means within categories; unweighted category mean',
        },
        'results': results,
        'scores': scores,
    }


def fmt(value, key):
    if value is None:
        return '—'
    if key in ('terminal_charset_recall', 'confusable_difference', 'small_size_ink_retention', 'x_height_ratio', 'counter_openness_regular', 'counter_openness_bold', 'regular_ink_density', 'bold_ink_density', 'regular_ink_density_delta', 'bold_ink_density_delta', 'ascii_advance_cv', 'ascii_cell_overflow', 'box_horizontal_seam_error', 'box_horizontal_overshoot'):
        return f'{value:.4f}'
    if isinstance(value, float):
        return f'{value:.3f}'
    return str(value)


def markdown_table(headers, rows):
    headers = [str(value) for value in headers]
    rows = [[str(value) for value in row] for row in rows]
    widths = [max(3, len(header), *(len(row[index]) for row in rows)) for index, header in enumerate(headers)]
    def line(row):
        return '| ' + ' | '.join(value.ljust(widths[index]) for index, value in enumerate(row)) + ' |'
    separator = '| ' + ' | '.join('-' * width for width in widths) + ' |'
    return [line(headers), separator, *(line(row) for row in rows)]


def render_report(data):
    results = data['results']
    scores = data['scores']
    names = list(results)
    lines = [
        '# Cascivo Mono objective benchmark',
        '',
        f"Font commit: `{data['font_commit']}`. Benchmark format: v{data['benchmark_version']}.",
        '',
        'This is a measurement report, not a claim that every font is better at everything. All six categories have equal weight. '
        'Each metric is converted to a pairwise win rate (win 1, tie 0.5, loss 0); category and overall scores are unweighted means. '
        'Raw values remain below so the composite cannot conceal a loss. Missing values lose to present values.',
        '',
        '## Reproduce',
        '',
        '```sh',
        'python3 -m pip install -r fonts/cascivo-sans/requirements.txt',
        'python3 fonts/cascivo-mono/src/benchmark.py --refs /tmp/refs --nerd-font /tmp/nerdfont/JetBrainsMonoNerdFont-Regular.ttf',
        'python3 -m unittest discover -s fonts/cascivo-mono/src -p "test_benchmark.py"',
        '```',
        '',
        'The external reference files and their SHA256 hashes are recorded below and in `benchmark.json`. The shared web-efficiency subset is the intersection of the six cmaps within the declared web ranges; every font is instanced at Regular before identical WOFF2 compression with timestamps normalized to the repository’s fixed `SOURCE_DATE_EPOCH`. Box seam error measures gaps only; intentional overshoot is reported separately and is not penalized. The operator probe scores both default-feature safety and safety with `calt`, `liga`, `dlig`, `rlig`, `ss03` and `ss04` enabled for every font; default activity and one-glyph-per-character counts are unscored context.',
        '',
        '## Sources',
        '',
    ]
    source_rows = []
    for name, result in results.items():
        for source in result['sources']:
            source_rows.append((name, result['version'], f"`{source['path']}`", f"`{source['sha256']}`"))
    if data.get('nerd_font'):
        nerd = data['nerd_font']
        source_rows.append(('Nerd Fonts verification', nerd['version'], f"`{nerd['path']}`", f"`{nerd['sha256']}`"))
    lines.extend(markdown_table(('Font', 'Version', 'Source file', 'SHA256'), source_rows))
    lines.extend(('', '### Provenance', '', *['- ' + item for item in PROVENANCE]))
    lines.extend((
        '',
        '## Raw measurements',
        '',
    ))
    for category, metrics in METRICS.items():
        lines.extend((f'### {category.title()}', ''))
        rows = [
            (label, direction, *(fmt(results[name]['metrics'].get(key), key) for name in names))
            for key, direction, label in metrics
        ]
        lines.extend(markdown_table(('Metric', 'Direction', *names), rows))
        if category == 'coverage' and all('terminal_range_recall' in results[name]['metrics'] for name in names):
            lines.extend(('', '#### Terminal range recall (unscored detail)', ''))
            rows = []
            for lo, hi in TERMINAL_RANGES:
                key = f'U+{lo:04X}-{hi:04X}'
                rows.append((key, *(fmt(results[name]['metrics']['terminal_range_recall'][key], 'terminal_charset_recall') for name in names)))
            lines.extend(markdown_table(('Range', *names), rows))
        lines.append('')
    lines.extend(('### Additional unscored context', ''))
    rows = []
    for key, label in AUXILIARY:
        values = [results[name].get(key, results[name]['metrics'].get(key)) for name in names]
        rows.append((label, *(fmt(value, key) for value in values)))
    lines.extend(markdown_table(('Measurement', *names), rows))
    lines.extend(('', '## Category winners and equal-category score', ''))
    rows = []
    for name in names:
        values = scores['category_scores'][name]
        rows.append((name, *(f'{values[c]:.3f}' for c in METRICS), f"**{scores['equal_category_scores'][name]:.3f}**"))
    lines.extend(markdown_table(('Font', *METRICS, 'Equal score'), rows))
    lines.extend(('', 'Category winners: ' + '; '.join(f"**{category}** — {', '.join(winner({name: scores['category_scores'][name][category] for name in names}))}" for category in METRICS) + '.', ''))
    lines.extend(('## Leave-one-category-out sensitivity', ''))
    rows = [
        (dropped, *(f"{row['scores'][name]:.3f}" for name in names), ', '.join(row['winner']))
        for dropped, row in scores['leave_one_category_out'].items()
    ]
    lines.extend(markdown_table(('Dropped category', *names, 'Winner'), rows))
    own = scores['equal_category_scores'].get('Cascivo Mono', 0)
    own_rank = 1 + sum(value > own and not close(value, own) for value in scores['equal_category_scores'].values())
    verdict = 'It leads the overall measurement, but the raw tables and sensitivity rows show where it does not lead.' if own_rank == 1 else 'It does not lead the overall measurement; the raw tables identify the categories that need work.'
    lines.extend(('', '## Verdict', '', f'Cascivo Mono ranks **{own_rank} of {len(names)}** on the equal-category score ({own:.3f}). {verdict}'))
    def metric(name, key):
        return results.get(name, {}).get('metrics', {}).get(key)
    coverage_winner = ', '.join(winner({name: scores['category_scores'][name]['coverage'] for name in names}))
    shape_winner = ', '.join(winner({name: scores['category_scores'][name]['shape'] for name in names}))
    lines.extend((
        '',
        '## Measured gaps and design response',
        '',
        f"- **Coverage:** {coverage_winner} leads this category. Cascivo's terminal recall is {fmt(metric('Cascivo Mono', 'terminal_charset_recall'), 'terminal_charset_recall')}; use the per-range table to prioritize Greek, Cyrillic, arrows, and math rather than treating the aggregate as a single defect.",
        f"- **Default operators:** Cascivo has {fmt(metric('Cascivo Mono', 'default_advance_safe_operator_sequences'), 'default_advance_safe_operator_sequences')} default advance-safe sequences versus {fmt(metric('Fira Code', 'default_advance_safe_operator_sequences'), 'default_advance_safe_operator_sequences')} for Fira Code and {fmt(metric('Cascadia Code', 'default_advance_safe_operator_sequences'), 'default_advance_safe_operator_sequences')} for Cascadia Code. Its all-features result is {fmt(metric('Cascivo Mono', 'advance_safe_operator_sequences'), 'advance_safe_operator_sequences')}; `ss04` remains opt-in because the merged font intentionally keeps small-size `:: |> <| != !== ||` apart by default.",
        f"- **Shape:** {shape_winner} leads this category. Cascivo's bold ink-density distance from the median is {fmt(metric('Cascivo Mono', 'bold_ink_density_delta'), 'bold_ink_density_delta')}; the existing Black lightening is an intentional counter-legibility trade-off, so this benchmark does not reverse it without a separate visual and regression pass.",
        '',
        'These are measured follow-up targets, not hidden adjustments to the score. No font outlines or feature defaults are changed by the benchmark runner.',
        '',
        '## Limits',
        '',
        '- This benchmarks the declared character, operator, raster, outline, and compression probes; it is not a human legibility study or a terminal latency test.',
        '- Nerd Fonts count measures standard PUA mappings present in both the candidate and the pinned Nerd Font, not icon aesthetic quality.',
        '- Ink density is judged by distance from the six-font median, not by assuming that darker or lighter is always better.',
        '- Reference versions and hashes are inputs, not living “latest” downloads; rerun with the same files for a comparable result.',
        '',
    ))
    return '\n'.join(lines)


JSON_SHORT_ARRAY = re.compile(
    r'(?P<head>^[ ]*(?:"[^"]+": )?)\[\n'
    r'(?P<body>(?:[ ]+(?:"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null),?\n){1,3})'
    r'[ ]*\]',
    re.MULTILINE,
)


def format_json(data):
    def collapse(match):
        items = [line.strip().rstrip(',') for line in match.group('body').splitlines()]
        return match.group('head') + '[' + ', '.join(items) + ']'
    return JSON_SHORT_ARRAY.sub(collapse, json.dumps(data, indent=2, sort_keys=True)) + '\n'


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--refs', default='/tmp/refs')
    parser.add_argument('--nerd-font', default='/tmp/nerdfont/JetBrainsMonoNerdFont-Regular.ttf')
    parser.add_argument('--json', dest='json_path', default=str(MONO / 'benchmark.json'))
    parser.add_argument('--report', default=str(MONO / 'BENCHMARK.md'))
    parser.add_argument('--commit')
    args = parser.parse_args(argv)
    data = run(args.refs, args.nerd_font, args.commit)
    Path(args.json_path).write_text(format_json(data))
    Path(args.report).write_text(render_report(data))
    print(json.dumps({'equal_category_winner': data['scores']['equal_category_winner'], 'equal_category_scores': data['scores']['equal_category_scores']}, indent=2))


if __name__ == '__main__':
    main()
