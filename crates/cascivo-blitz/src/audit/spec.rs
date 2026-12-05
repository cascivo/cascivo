//! `packages/design/src/check/spec.json`, the one table of numbers and rule ids the TypeScript
//! check and this audit share. Read at compile time, parsed once.

use std::collections::{BTreeMap, HashMap};
use std::sync::OnceLock;

use serde::Deserialize;

use super::{Category, Level};

const SPEC_JSON: &str = include_str!("../../../../packages/design/src/check/spec.json");

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Spec {
    pub categories: Vec<Category>,
    pub weights: HashMap<Category, f64>,
    pub penalty: Penalty,
    pub rule_cap: f64,
    pub limits: Limits,
    pub mobile: Mobile,
    pub desktop: Desktop,
    pub max_elements: usize,
    pub tolerance: Tolerance,
    pub contrast: Contrast,
    pub rules: HashMap<String, Category>,
    pub a11y: A11ySpec,
}

#[derive(Deserialize)]
pub(crate) struct Penalty {
    pub error: f64,
    pub warn: f64,
}

impl Penalty {
    pub fn of(&self, level: Level) -> f64 {
        match level {
            Level::Error => self.error,
            Level::Warn => self.warn,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Limits {
    pub body_text_px: f64,
    pub body_text_chars: f64,
    pub line_ch: f64,
    pub font_sizes: f64,
    pub colors: f64,
    pub hairline_px: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Mobile {
    pub widths: Vec<u32>,
    pub height: u32,
    pub target_width: u32,
    pub min_target_px: f64,
    pub min_target_aa_px: f64,
    pub interactive_selector: String,
}

#[derive(Deserialize)]
pub(crate) struct Desktop {
    pub width: u32,
    pub height: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Tolerance {
    pub length_px: f64,
    pub color: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Contrast {
    pub aa_text: f64,
    pub aa_large_text: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct A11ySpec {
    pub covered: BTreeMap<String, Category>,
    pub native: BTreeMap<String, NativeRule>,
    pub axe_rules: Vec<String>,
}

#[derive(Deserialize)]
pub(crate) struct NativeRule {
    pub impact: String,
    pub help: String,
    pub fix: String,
}

/// The parsed spec. It is this crate's own file, checked by `spec_parses` below.
pub(crate) fn spec() -> &'static Spec {
    static SPEC: OnceLock<Spec> = OnceLock::new();
    SPEC.get_or_init(|| serde_json::from_str(SPEC_JSON).expect("spec.json matches Spec"))
}

/// The category a non-a11y rule id belongs to.
pub(crate) fn category(rule: &str) -> Category {
    if rule.starts_with("a11y/") {
        return Category::A11y;
    }
    // Every id the rules emit is in the catalogue (`every_emitted_rule_is_catalogued`).
    spec()
        .rules
        .get(rule)
        .copied()
        .unwrap_or(Category::Hierarchy)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spec_parses_and_orders_categories() {
        let s = spec();
        assert_eq!(
            s.categories,
            [
                Category::Mobile,
                Category::A11y,
                Category::Contrast,
                Category::Tokens,
                Category::Hierarchy
            ]
        );
        for c in &s.categories {
            assert!(s.weights.contains_key(c));
        }
        for id in s.a11y.native.keys() {
            assert!(s.a11y.axe_rules.contains(id), "{id}");
        }
    }
}
