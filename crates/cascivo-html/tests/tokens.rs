//! Theme names and token CSS output.

use cascivo_html::{Target, theme_names, tokens_css};

#[test]
fn base_tokens_are_plain_root_css() {
    let css = tokens_css(None, Target::Browser).unwrap();
    assert!(css.starts_with(":root{--cascivo-"), "{}", &css[..60]);
    assert!(!css.contains("@layer"));
    assert!(!css.contains("@keyframes"));
    assert!(!css.contains("[data-theme=dark]{color-scheme"));
}

#[test]
fn theme_adds_its_block() {
    let css = tokens_css(Some("dark"), Target::Browser).unwrap();
    assert!(css.contains("[data-theme=dark]{color-scheme:dark"));
    assert!(!css.contains("@layer"));
    for t in theme_names() {
        assert!(tokens_css(Some(t), Target::Browser).is_ok(), "{t}");
    }
}

#[test]
fn unknown_theme_lists_valid_names() {
    let e = tokens_css(Some("nope"), Target::Browser).unwrap_err();
    assert!(e.contains("'nope'") && e.contains("dark"), "{e}");
}

#[test]
fn blitz_target_is_lowered() {
    let b = tokens_css(Some("dark"), Target::Blitz).unwrap();
    assert!(!b.contains("@container") && !b.contains(":focus-visible"));
    assert!(!cascivo_html::needs_lowering(&b));
}
