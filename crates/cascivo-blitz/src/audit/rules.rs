//! Port of `packages/design/src/check/rules.ts` and `score.ts`: pure functions over what
//! `measure` read. Ids, categories and every threshold come from `spec.json`.

use std::collections::{BTreeSet, HashMap};

use super::color::{
    Rgb8, contrast_ratio, ensure_contrast, hex8, linear_to_oklch, oklch_to_display, rgb_to_hex,
    srgb8_to_linear,
};
use super::measure::{BLOCK_TEXT, ElementSample, HeadingSample, OverflowSample, TargetSample};
use super::spec::{category, spec};
use super::tokens::{
    ColorToken, Scales, nearest_color, nearest_length, on_four_px_grid, on_length_scale,
};
use super::{Categories, Category, Finding, FindingValue, Level, Score};

/// One occurrence, before like findings are merged.
#[derive(Clone, Debug)]
pub(crate) struct RawFinding {
    pub rule: String,
    pub category: Category,
    pub level: Level,
    pub message: String,
    pub fix: String,
    pub selector: Option<String>,
    pub value: Option<String>,
    pub share: Option<f64>,
}

impl RawFinding {
    pub fn new(rule: &str, level: Level, message: String, fix: String) -> Self {
        RawFinding {
            rule: rule.to_owned(),
            category: category(rule),
            level,
            message,
            fix,
            selector: None,
            value: None,
            share: None,
        }
    }

    pub fn at(mut self, selector: &str) -> Self {
        self.selector = Some(selector.to_owned());
        self
    }

    fn valued(mut self, value: String) -> Self {
        self.value = Some(value);
        self
    }
}

/// `String(Math.round(n * 100) / 100)`.
pub(crate) fn fmt(n: f64) -> String {
    let r = (n * 100.0).round() / 100.0;
    if r == 0.0 { "0".into() } else { format!("{r}") }
}

// ── mobile ──────────────────────────────────────────────────────────────────

pub(crate) fn overflow_rule(measures: &[OverflowSample]) -> Vec<RawFinding> {
    let failing: Vec<&OverflowSample> = measures
        .iter()
        .filter(|m| m.scroll_width > f64::from(m.width))
        .collect();
    let Some(first) = failing.first() else {
        return Vec::new();
    };
    let widths = failing
        .iter()
        .map(|m| m.width.to_string())
        .collect::<Vec<_>>()
        .join("/");
    let over = |m: &OverflowSample| m.scroll_width - f64::from(m.width);
    let worst = failing
        .iter()
        .skip(1)
        .fold(*first, |a, b| if over(b) > over(a) { b } else { a });
    let mut offenders: Vec<&String> = Vec::new();
    for o in failing.iter().flat_map(|m| &m.offenders) {
        if !offenders.contains(&o) {
            offenders.push(o);
        }
    }
    let base = RawFinding::new(
        "overflow",
        Level::Error,
        format!(
            "scrolls sideways at {widths}px ({}px too wide at {}px)",
            fmt(over(worst)),
            worst.width
        ),
        "let it shrink or wrap: min-inline-size: 0, max-inline-size: 100%, flex-wrap: wrap".into(),
    );
    if offenders.is_empty() {
        vec![base]
    } else {
        offenders.into_iter().map(|s| base.clone().at(s)).collect()
    }
}

/// `targetRule`. `coarse` holds targets to 44px (warn below, error under 24); otherwise to the
/// WCAG 2.5.8 floor of 24px only, since a desktop pointer is fine.
pub(crate) fn target_rule(targets: &[TargetSample], coarse: bool) -> Vec<RawFinding> {
    let m = &spec().mobile;
    let min = if coarse {
        m.min_target_px
    } else {
        m.min_target_aa_px
    };
    let fix = if coarse {
        "min-block-size + min-inline-size: var(--cascivo-target-min-coarse, 2.75rem) in @media (pointer: coarse)"
    } else {
        "min-block-size + min-inline-size: 24px (WCAG 2.5.8)"
    };
    let mut out = Vec::new();
    for t in targets {
        if t.inline {
            continue;
        }
        let side = t.width.min(t.height);
        if side >= min - 0.5 {
            continue;
        }
        let level = if side < m.min_target_aa_px {
            Level::Error
        } else {
            Level::Warn
        };
        out.push(
            RawFinding::new(
                "touch-target",
                level,
                format!(
                    "{}×{}px touch target, needs {}×{}",
                    fmt(t.width),
                    fmt(t.height),
                    fmt(min),
                    fmt(min)
                ),
                fix.into(),
            )
            .at(&t.selector),
        );
    }
    out
}

// ── contrast ────────────────────────────────────────────────────────────────

fn is_large_text(el: &ElementSample) -> bool {
    el.font_size >= 24.0 || (el.bold && el.font_size >= 18.66)
}

fn semantic_first(palette: &[ColorToken]) -> Vec<ColorToken> {
    let mut out = palette.to_vec();
    out.sort_by_key(|t| !t.name.starts_with("--cascivo-color-"));
    out
}

pub(crate) fn contrast_rule(elements: &[ElementSample], palette: &[ColorToken]) -> Vec<RawFinding> {
    let c = &spec().contrast;
    let ordered = semantic_first(palette);
    let mut out = Vec::new();
    for el in elements {
        let (Some(color), Some(bg8)) = (el.color, el.bg) else {
            continue;
        };
        if el.text == 0 {
            continue;
        }
        let fg = srgb8_to_linear(color);
        let bg = srgb8_to_linear(bg8);
        let min = if is_large_text(el) {
            c.aa_large_text
        } else {
            c.aa_text
        };
        let ratio = contrast_ratio(fg, bg);
        if ratio >= min {
            continue;
        }
        let readable: Vec<ColorToken> = ordered
            .iter()
            .filter(|t| contrast_ratio(t.rgb, bg) >= min)
            .cloned()
            .collect();
        let fix = match nearest_color(fg, &readable) {
            Some((t, _)) => format!("color: var({})", t.name),
            None => format!(
                "color: {} or stronger",
                rgb_to_hex(oklch_to_display(ensure_contrast(
                    linear_to_oklch(fg),
                    bg,
                    min
                )))
            ),
        };
        out.push(
            RawFinding::new(
                "contrast",
                Level::Error,
                format!(
                    "{ratio:.2}:1, needs {}:1 ({} on {})",
                    fmt(min),
                    hex8(color),
                    hex8(bg8)
                ),
                fix,
            )
            .at(&el.selector),
        );
    }
    out
}

// ── tokens ──────────────────────────────────────────────────────────────────

pub(crate) fn uses_cascivo(scales: &Scales) -> bool {
    scales.space.len() >= 3
}

pub(crate) fn token_rule(
    elements: &[ElementSample],
    scales: &Scales,
    cascivo: bool,
    declared: &Scales,
) -> Vec<RawFinding> {
    let tol = spec().tolerance.color;
    let limits = &spec().limits;
    let mut out: Vec<RawFinding> = Vec::new();
    let mut measured: HashMap<&'static str, usize> = HashMap::new();
    let mut seen = |rule: &'static str| *measured.entry(rule).or_default() += 1;
    let palette = semantic_first(&scales.color);
    let mut colors: BTreeSet<String> = BTreeSet::new();
    let own_color =
        |c: Rgb8| nearest_color(srgb8_to_linear(c), &declared.color).is_some_and(|(_, d)| d <= tol);

    for el in elements {
        for &(kind, px) in &el.spacing {
            if px <= limits.hairline_px {
                continue;
            }
            seen(if cascivo {
                "token/spacing"
            } else {
                "scale/spacing"
            });
            if on_length_scale(px, &declared.space) {
                continue;
            }
            let value = format!("{} {}px", kind.as_str(), fmt(px));
            if cascivo {
                if on_length_scale(px, &scales.space) {
                    continue;
                }
                let fix = nearest_length(px, &scales.space).map_or_else(
                    || "use a --cascivo-space-* step".to_owned(),
                    |n| format!("var({}) ({}px)", n.name, fmt(n.px)),
                );
                out.push(
                    RawFinding::new(
                        "token/spacing",
                        Level::Warn,
                        format!("{value} is off the spacing scale"),
                        fix,
                    )
                    .at(&el.selector)
                    .valued(value),
                );
            } else if !on_four_px_grid(px) {
                let down = (px / 4.0).floor() * 4.0;
                out.push(
                    RawFinding::new(
                        "scale/spacing",
                        Level::Warn,
                        format!("{value} is off the 4px grid"),
                        format!("use {}px or {}px", fmt(down), fmt(down + 4.0)),
                    )
                    .at(&el.selector)
                    .valued(value),
                );
            }
        }

        // A fluid size is one token by design; it resolves to a different px at every width.
        let sized = cascivo && el.text > 0 && !scales.text.is_empty() && !el.fluid_font;
        if sized {
            seen("token/font-size");
        }
        if sized
            && !on_length_scale(el.font_size, &scales.text)
            && !on_length_scale(el.font_size, &declared.text)
        {
            let fix = nearest_length(el.font_size, &scales.text).map_or_else(
                || "use a --cascivo-text-* step".to_owned(),
                |n| format!("var({}) ({}px)", n.name, fmt(n.px)),
            );
            let value = format!("font-size {}px", fmt(el.font_size));
            out.push(
                RawFinding::new(
                    "token/font-size",
                    Level::Warn,
                    format!("{value} is off the type scale"),
                    fix,
                )
                .at(&el.selector)
                .valued(value),
            );
        }

        let rounded = cascivo && el.radius > 0.0 && !scales.radius.is_empty();
        if rounded {
            seen("token/radius");
        }
        if rounded
            && !on_length_scale(el.radius, &scales.radius)
            && !on_length_scale(el.radius, &declared.radius)
        {
            let fix = nearest_length(el.radius, &scales.radius).map_or_else(
                || "use a --cascivo-radius-* token".to_owned(),
                |n| format!("var({}) ({}px)", n.name, fmt(n.px)),
            );
            let value = format!("border-radius {}px", fmt(el.radius));
            out.push(
                RawFinding::new(
                    "token/radius",
                    Level::Warn,
                    format!("{value} is off the radius scale"),
                    fix,
                )
                .at(&el.selector)
                .valued(value),
            );
        }

        let mut painted: Vec<Rgb8> = Vec::new();
        if let Some(c) = el.color.filter(|_| el.solid_color) {
            painted.push(c);
        }
        if let Some(c) = el.own_bg {
            painted.push(c);
        }
        for c in painted {
            if cascivo && !palette.is_empty() {
                seen("token/color");
            }
            if own_color(c) {
                continue;
            }
            colors.insert(hex8(c));
            if !cascivo || palette.is_empty() {
                continue;
            }
            let Some((token, distance)) = nearest_color(srgb8_to_linear(c), &palette) else {
                continue;
            };
            if distance <= tol {
                continue;
            }
            out.push(
                RawFinding::new(
                    "token/color",
                    Level::Warn,
                    format!("{} is not a theme colour", hex8(c)),
                    format!("var({})", token.name),
                )
                .at(&el.selector)
                .valued(hex8(c)),
            );
        }
    }

    let budget = limits.colors;
    let n = colors.len() as f64;
    if !cascivo && n > budget {
        let mut f = RawFinding::new(
            "scale/colors",
            Level::Warn,
            format!("{} distinct colours", colors.len()),
            format!(
                "keep to {}: one neutral ramp, one accent, status colours",
                fmt(budget)
            ),
        );
        f.share = Some((n - budget) / n);
        out.push(f);
    }
    let mut off: HashMap<String, usize> = HashMap::new();
    for f in &out {
        if f.value.is_some() {
            *off.entry(f.rule.clone()).or_default() += 1;
        }
    }
    for f in &mut out {
        if f.value.is_some()
            && let Some(total) = measured.get(f.rule.as_str()).filter(|t| **t > 0)
        {
            f.share = Some(off.get(&f.rule).copied().unwrap_or(0) as f64 / *total as f64);
        }
    }
    out
}

// ── hierarchy ───────────────────────────────────────────────────────────────

pub(crate) fn hierarchy_rule(
    headings: &[HeadingSample],
    elements: &[ElementSample],
) -> Vec<RawFinding> {
    let limits = &spec().limits;
    let mut out = Vec::new();
    let h1: Vec<&HeadingSample> = headings.iter().filter(|h| h.level == 1).collect();
    if h1.is_empty() {
        out.push(RawFinding::new(
            "hierarchy/h1",
            Level::Error,
            "no <h1>".into(),
            "give the page exactly one <h1> naming it".into(),
        ));
    }
    for extra in h1.iter().skip(1) {
        out.push(
            RawFinding::new(
                "hierarchy/h1",
                Level::Warn,
                format!("{} <h1> elements", h1.len()),
                "keep one <h1>; demote the others to <h2>".into(),
            )
            .at(&extra.selector),
        );
    }
    let mut previous = 0;
    for h in headings {
        if previous > 0 && h.level > previous + 1 {
            out.push(
                RawFinding::new(
                    "hierarchy/heading-order",
                    Level::Warn,
                    format!("h{} follows h{previous}", h.level),
                    format!(
                        "use <h{}>: heading levels go down one step at a time",
                        previous + 1
                    ),
                )
                .at(&h.selector),
            );
        }
        previous = h.level;
    }

    let mut sizes: Vec<f64> = Vec::new();
    for el in elements {
        if el.text == 0 {
            continue;
        }
        let size = (el.font_size * 2.0).round() / 2.0;
        if !sizes.contains(&size) {
            sizes.push(size);
        }
        if !BLOCK_TEXT.contains(&el.tag.as_str()) {
            continue;
        }
        if !el.uppercase
            && el.text as f64 >= limits.body_text_chars
            && el.font_size < limits.body_text_px - 0.01
        {
            out.push(
                RawFinding::new(
                    "hierarchy/body-text",
                    Level::Warn,
                    format!(
                        "{}px running text, needs {}px",
                        fmt(el.font_size),
                        fmt(limits.body_text_px)
                    ),
                    "font-size: var(--cascivo-text-base, 1rem)".into(),
                )
                .at(&el.selector),
            );
        }
        if el.lines >= 2.0 && el.line_ch > limits.line_ch {
            out.push(
                RawFinding::new(
                    "hierarchy/line-length",
                    Level::Warn,
                    format!(
                        "lines run {}ch, comfortable is {}ch",
                        fmt(el.line_ch),
                        fmt(limits.line_ch)
                    ),
                    "max-inline-size: 65ch".into(),
                )
                .at(&el.selector),
            );
        }
    }
    if sizes.len() as f64 > limits.font_sizes {
        sizes.sort_by(f64::total_cmp);
        let list = sizes.iter().map(|s| fmt(*s)).collect::<Vec<_>>().join(", ");
        out.push(RawFinding::new(
            "hierarchy/font-sizes",
            Level::Warn,
            format!("{} font sizes ({list}px)", sizes.len()),
            format!(
                "keep to {}: use the --cascivo-text-* scale",
                fmt(limits.font_sizes)
            ),
        ));
    }
    out
}

// ── merge and score ─────────────────────────────────────────────────────────

fn category_index(c: Category) -> usize {
    spec()
        .categories
        .iter()
        .position(|x| *x == c)
        .unwrap_or(usize::MAX)
}

/// `group`: merge findings that share a rule and fix (token rules: one per rule, listing
/// every value), then order errors first, by category, most widespread, by rule.
pub(crate) fn group(raw: Vec<RawFinding>) -> Vec<Finding> {
    let mut order: Vec<String> = Vec::new();
    let mut groups: HashMap<String, Finding> = HashMap::new();
    for f in raw {
        let key = if f.value.is_some() {
            f.rule.clone()
        } else {
            format!("{}\n{}", f.rule, f.fix)
        };
        if let Some(value) = f.value {
            let g = groups.entry(key.clone()).or_insert_with(|| {
                order.push(key.clone());
                Finding {
                    rule: f.rule.clone(),
                    category: f.category,
                    level: f.level,
                    message: String::new(),
                    fix: String::new(),
                    selector: None,
                    count: 0,
                    selectors: Vec::new(),
                    values: Some(Vec::new()),
                    share: f.share,
                }
            });
            g.count += 1;
            if let Some(s) = f.selector
                && !g.selectors.contains(&s)
            {
                g.selectors.push(s);
            }
            let values = g.values.get_or_insert_with(Vec::new);
            match values
                .iter_mut()
                .find(|v| v.value == value && v.fix == f.fix)
            {
                Some(v) => v.count += 1,
                None => values.push(FindingValue {
                    value,
                    fix: f.fix,
                    count: 1,
                }),
            }
        } else if let Some(hit) = groups.get_mut(&key) {
            hit.count += 1;
            if f.level == Level::Error {
                hit.level = Level::Error;
            }
            if let Some(s) = f.selector
                && !hit.selectors.contains(&s)
            {
                hit.selectors.push(s);
            }
        } else {
            order.push(key.clone());
            groups.insert(
                key,
                Finding {
                    rule: f.rule,
                    category: f.category,
                    level: f.level,
                    message: f.message,
                    fix: f.fix,
                    selectors: f.selector.iter().cloned().collect(),
                    selector: f.selector,
                    count: 1,
                    values: None,
                    share: f.share,
                },
            );
        }
    }
    let mut out: Vec<Finding> = order
        .into_iter()
        .filter_map(|k| groups.remove(&k))
        .collect();
    for g in &mut out {
        let Some(values) = g.values.as_mut() else {
            continue;
        };
        values.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.value.cmp(&b.value)));
        let pct = (g.share.unwrap_or(0.0) * 100.0).round();
        let n = values.len();
        g.message = format!(
            "{n} off-scale value{} on {} element{}, {pct}% of those measured",
            if n == 1 { "" } else { "s" },
            g.count,
            if g.count == 1 { "" } else { "s" },
        );
        g.fix = match values.as_slice() {
            [one] => one.fix.clone(),
            _ => "snap each value to its nearest step".into(),
        };
        if let Some(s) = g.selectors.first() {
            g.selector = Some(s.clone());
        }
    }
    // Stable, like Array.prototype.sort.
    out.sort_by(|a, b| {
        (b.level == Level::Error)
            .cmp(&(a.level == Level::Error))
            .then_with(|| category_index(a.category).cmp(&category_index(b.category)))
            .then_with(|| b.count.cmp(&a.count))
            .then_with(|| a.rule.cmp(&b.rule))
    });
    out
}

/// `score`: 0-100 per category and their weighted mean.
pub(crate) fn score(findings: &[Finding]) -> Score {
    let s = spec();
    let mut lost: Vec<((Category, String), f64)> = Vec::new();
    for f in findings {
        let key = (f.category, f.rule.clone());
        let prev = lost.iter().position(|(k, _)| *k == key);
        let points = match f.share {
            Some(share) => s.rule_cap * share.clamp(0.0, 1.0),
            None => {
                let before = prev.map_or(0.0, |i| lost[i].1);
                s.rule_cap
                    .min(before + s.penalty.of(f.level) * f.count as f64)
            }
        };
        match prev {
            Some(i) => lost[i].1 = points,
            None => lost.push((key, points)),
        }
    }
    let mut categories = Categories::default();
    for ((category, _), points) in lost {
        let cur = f64::from(categories.get(category));
        categories.set(category, (cur - points).round().max(0.0) as u32);
    }
    let (mut sum, mut weight) = (0.0, 0.0);
    for c in &s.categories {
        let w = s.weights.get(c).copied().unwrap_or(0.0);
        sum += f64::from(categories.get(*c)) * w;
        weight += w;
    }
    Score {
        total: (sum / weight).round() as u32,
        categories,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_emitted_rule_is_catalogued() {
        // The ids are the TS check's; spec.json maps each to its category.
        let source = include_str!("rules.rs");
        let mut emitted: Vec<&str> = source
            .split("RawFinding::new(")
            .skip(1)
            .filter_map(|rest| rest.trim_start().strip_prefix('"')?.split('"').next())
            .filter(|id| !id.contains(' '))
            .collect();
        emitted.sort_unstable();
        emitted.dedup();
        let mut catalogue: Vec<&str> = spec().rules.keys().map(String::as_str).collect();
        catalogue.sort_unstable();
        assert_eq!(emitted, catalogue);
    }

    fn el(tag: &str, text: usize, size: f64) -> ElementSample {
        ElementSample {
            selector: tag.into(),
            tag: tag.into(),
            text,
            font_size: size,
            fluid_font: false,
            bold: false,
            color: None,
            solid_color: true,
            bg: None,
            own_bg: None,
            spacing: Vec::new(),
            radius: 0.0,
            line_ch: 0.0,
            lines: 0.0,
            uppercase: false,
        }
    }

    #[test]
    fn score_caps_a_rule_and_weights_categories() {
        let raw: Vec<RawFinding> = (0..5)
            .map(|i| {
                RawFinding::new("contrast", Level::Error, "m".into(), "f".into())
                    .at(&format!("p{i}"))
            })
            .collect();
        let findings = group(raw);
        assert_eq!(findings.len(), 1);
        assert_eq!(findings[0].count, 5);
        let s = score(&findings);
        // 5 × 25 = 125, capped at 60 → contrast 40; total (25+25+8+15+15)·100 … weighted.
        assert_eq!(s.categories.contrast, 40);
        assert_eq!(s.total, 88);
    }

    #[test]
    fn token_findings_merge_into_one_with_values() {
        let mut a = el("div", 0, 16.0);
        a.spacing = vec![(super::super::measure::SpacingKind::Padding, 13.0)];
        let mut b = el("div", 0, 16.0);
        b.selector = "div.b".into();
        b.spacing = vec![
            (super::super::measure::SpacingKind::Padding, 13.0),
            (super::super::measure::SpacingKind::Margin, 16.0),
        ];
        let raw = token_rule(&[a, b], &Scales::default(), false, &Scales::default());
        let g = group(raw);
        assert_eq!(g.len(), 1);
        assert_eq!(g[0].rule, "scale/spacing");
        assert_eq!(g[0].count, 2);
        let share = g[0].share.unwrap_or_default();
        assert!((share - 2.0 / 3.0).abs() < 1e-9);
        assert_eq!(
            g[0].message,
            "1 off-scale value on 2 elements, 67% of those measured"
        );
        assert_eq!(g[0].fix, "use 12px or 16px");
    }

    #[test]
    fn hierarchy_counts_sizes_and_h1() {
        let els: Vec<ElementSample> = [12.0, 13.0, 15.0, 16.0, 17.0, 19.0, 21.0]
            .iter()
            .map(|s| el("span", 1, *s))
            .collect();
        let rules: Vec<String> = hierarchy_rule(&[], &els)
            .into_iter()
            .map(|f| f.rule)
            .collect();
        assert_eq!(rules, ["hierarchy/h1", "hierarchy/font-sizes"]);
    }
}
