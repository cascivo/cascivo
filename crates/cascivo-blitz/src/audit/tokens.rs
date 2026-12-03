//! Port of `packages/design/src/shared/tokens.ts`: which cascivo tokens a page is asked to
//! resolve, and the matchers that put a measured value on (or off) a scale.

use std::sync::OnceLock;

use serde_json::Value;

use super::color::{Rgb, oklab_distance};
use super::spec::spec;

const TOKENS_JSON: &str = include_str!("../../../../packages/tokens/tokens.json");

#[derive(Clone, Debug)]
pub(crate) struct LengthToken {
    pub name: String,
    pub px: f64,
}

#[derive(Clone, Debug)]
pub(crate) struct ColorToken {
    pub name: String,
    pub rgb: Rgb,
}

#[derive(Clone, Debug, Default)]
pub(crate) struct Scales {
    pub space: Vec<LengthToken>,
    pub text: Vec<LengthToken>,
    pub radius: Vec<LengthToken>,
    pub color: Vec<ColorToken>,
}

/// Token names per scale.
#[derive(Default)]
pub(crate) struct ScaleNames {
    pub space: Vec<String>,
    pub text: Vec<String>,
    pub radius: Vec<String>,
    pub color: Vec<String>,
}

fn valid_name(name: &str) -> bool {
    name.strip_prefix("--cascivo-").is_some_and(|rest| {
        !rest.is_empty()
            && rest
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    })
}

/// Narrow the manifest like `parseTokens`: entries of the wrong shape are dropped.
fn parse_names(json: &str) -> ScaleNames {
    let mut names = ScaleNames::default();
    let Ok(Value::Array(entries)) = serde_json::from_str::<Value>(json) else {
        return names;
    };
    for entry in entries {
        let field = |k: &str| entry.get(k).and_then(Value::as_str);
        let (Some(name), Some(category), Some(role), Some(_)) = (
            field("name"),
            field("category"),
            field("role"),
            field("value"),
        ) else {
            continue;
        };
        if !valid_name(name) {
            continue;
        }
        let scale = match category {
            "space" => &mut names.space,
            "radius" => &mut names.radius,
            "color" => &mut names.color,
            "typography" if role.starts_with("text-") => &mut names.text,
            _ => continue,
        };
        scale.push(name.to_owned());
    }
    names
}

pub(crate) fn scale_names() -> &'static ScaleNames {
    static NAMES: OnceLock<ScaleNames> = OnceLock::new();
    NAMES.get_or_init(|| parse_names(TOKENS_JSON))
}

pub(crate) fn nearest_length(px: f64, scale: &[LengthToken]) -> Option<&LengthToken> {
    let mut best: Option<&LengthToken> = None;
    for step in scale {
        let d = (step.px - px).abs();
        let bd = best.map_or(f64::INFINITY, |b| (b.px - px).abs());
        if d < bd || (d == bd && best.is_some_and(|b| step.px < b.px)) {
            best = Some(step);
        }
    }
    best
}

pub(crate) fn on_length_scale(px: f64, scale: &[LengthToken]) -> bool {
    nearest_length(px, scale).is_some_and(|n| (n.px - px).abs() <= spec().tolerance.length_px)
}

pub(crate) fn nearest_color(rgb: Rgb, palette: &[ColorToken]) -> Option<(&ColorToken, f64)> {
    let mut best: Option<(&ColorToken, f64)> = None;
    for token in palette {
        let d = oklab_distance(rgb, token.rgb);
        if best.is_none_or(|(_, bd)| d < bd) {
            best = Some((token, d));
        }
    }
    best
}

pub(crate) fn on_four_px_grid(px: f64) -> bool {
    let r = px.abs() % 4.0;
    r.min(4.0 - r) <= spec().tolerance.length_px
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manifest_has_every_scale() {
        let n = scale_names();
        assert!(n.space.len() >= 3);
        assert!(!n.text.is_empty() && !n.radius.is_empty() && !n.color.is_empty());
        assert!(n.space.iter().all(|s| valid_name(s)));
    }

    #[test]
    fn grid_and_nearest() {
        assert!(on_four_px_grid(16.0) && on_four_px_grid(15.6) && !on_four_px_grid(13.0));
        let s = [
            LengthToken {
                name: "a".into(),
                px: 8.0,
            },
            LengthToken {
                name: "b".into(),
                px: 12.0,
            },
        ];
        assert_eq!(nearest_length(10.0, &s).map(|t| t.name.as_str()), Some("a"));
        assert!(!valid_name("--cascivo-X") && !valid_name("--other"));
    }
}
