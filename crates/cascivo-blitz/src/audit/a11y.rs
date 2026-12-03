//! A native subset of axe-core's WCAG rules: accessible names, labels and the document's
//! language and title. axe-core needs a JavaScript DOM, which Blitz does not run; the rules
//! it has that are not here are reported in [`Report::skipped`](super::Report::skipped).
//!
//! Each rule keeps axe's id (as `a11y/<id>`), help text and impact from `spec.json`.

use blitz_dom::{BaseDocument, NodeId};

use super::Level;
use super::measure::{attr, clean, descendants, labels_of, rendered, root, selector_of, tag};
use super::rules::RawFinding;
use super::spec::spec;

fn finding(id: &str, selector: &str) -> RawFinding {
    let (level, help, fix) = match spec().a11y.native.get(id) {
        Some(r) => (
            if r.impact == "critical" || r.impact == "serious" {
                Level::Error
            } else {
                Level::Warn
            },
            r.help.clone(),
            r.fix.clone(),
        ),
        None => (Level::Error, id.to_owned(), id.to_owned()),
    };
    RawFinding::new(&format!("a11y/{id}"), level, help, fix).at(selector)
}

fn non_empty(v: Option<String>) -> bool {
    v.is_some_and(|s| !s.trim().is_empty())
}

/// Hidden from assistive technology: not rendered, or inside `aria-hidden="true"`.
fn hidden(doc: &BaseDocument, el: NodeId) -> bool {
    if !rendered(doc, el) {
        return true;
    }
    doc.node_chain(el)
        .into_iter()
        .any(|n| attr(doc, n, "aria-hidden").is_some_and(|v| v.trim() == "true"))
}

fn presentational(doc: &BaseDocument, el: NodeId) -> bool {
    attr(doc, el, "role").is_some_and(|r| {
        r.split_whitespace()
            .next()
            .is_some_and(|r| r == "none" || r == "presentation")
    })
}

/// `aria-label`, `aria-labelledby` (resolved) or `title`.
fn explicit_name(doc: &BaseDocument, el: NodeId) -> bool {
    if non_empty(attr(doc, el, "aria-label")) || non_empty(attr(doc, el, "title")) {
        return true;
    }
    attr(doc, el, "aria-labelledby").is_some_and(|ids| {
        ids.split_whitespace().any(|id| {
            doc.query_selector_all("[id]")
                .map(|v| v.to_vec())
                .unwrap_or_default()
                .into_iter()
                .filter(|n| attr(doc, *n, "id").as_deref() == Some(id))
                .any(|n| {
                    doc.get_node(n)
                        .is_some_and(|n| !n.text_content().trim().is_empty())
                })
        })
    })
}

/// Name from content: text, plus `alt` of images, skipping hidden subtrees.
fn content_name(doc: &BaseDocument, el: NodeId) -> String {
    let mut out = String::new();
    let Some(node) = doc.get_node(el) else {
        return out;
    };
    for &c in &node.children {
        let Some(child) = doc.get_node(c) else {
            continue;
        };
        if let Some(t) = child.text_data() {
            out.push_str(&t.content);
            out.push(' ');
        } else if child.is_element() {
            if hidden(doc, c) {
                continue;
            }
            if let Some(label) = attr(doc, c, "aria-label").filter(|s| !s.trim().is_empty()) {
                out.push_str(&label);
            } else if tag(doc, c).as_deref() == Some("img") {
                out.push_str(&attr(doc, c, "alt").unwrap_or_default());
            } else {
                out.push_str(&content_name(doc, c));
            }
            out.push(' ');
        }
    }
    clean(&out)
}

fn named(doc: &BaseDocument, el: NodeId) -> bool {
    explicit_name(doc, el) || !content_name(doc, el).is_empty()
}

fn labelled(doc: &BaseDocument, el: NodeId) -> bool {
    explicit_name(doc, el)
        || labels_of(doc, el)
            .into_iter()
            .any(|l| !content_name(doc, l).is_empty())
}

fn input_type(doc: &BaseDocument, el: NodeId) -> String {
    attr(doc, el, "type")
        .map(|t| t.trim().to_ascii_lowercase())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "text".into())
}

/// A primary language subtag: 2-3 or 5-8 letters (`en`, `en-GB`).
fn valid_lang(lang: &str) -> bool {
    let primary = lang.trim().split('-').next().unwrap_or("");
    let n = primary.len();
    ((2..=3).contains(&n) || (5..=8).contains(&n))
        && primary.bytes().all(|b| b.is_ascii_alphabetic())
}

/// Every native rule, in document order per rule.
pub(crate) fn a11y_rules(doc: &BaseDocument) -> Vec<RawFinding> {
    let mut out = Vec::new();
    let Some(html) = root(doc) else {
        return out;
    };

    match attr(doc, html, "lang").filter(|l| !l.trim().is_empty()) {
        None => out.push(finding("html-has-lang", "html")),
        Some(lang) if !valid_lang(&lang) => out.push(finding("html-lang-valid", "html")),
        Some(_) => {}
    }
    let titled = doc
        .find_title_node()
        .is_some_and(|t| !t.text_content().trim().is_empty());
    if !titled {
        out.push(finding("document-title", "html"));
    }

    let all = descendants(doc, html);
    let mut by_rule: Vec<(&str, NodeId)> = Vec::new();
    for &el in &all {
        let Some(name) = tag(doc, el) else { continue };
        let rule = match name.as_str() {
            "img" if !hidden(doc, el) => {
                let ok = attr(doc, el, "alt").is_some()
                    || explicit_name(doc, el)
                    || presentational(doc, el);
                (!ok).then_some("image-alt")
            }
            "button" if !hidden(doc, el) && !presentational(doc, el) => {
                (!named(doc, el)).then_some("button-name")
            }
            "a" if attr(doc, el, "href").is_some() && !hidden(doc, el) => {
                (!named(doc, el)).then_some("link-name")
            }
            "select" if !hidden(doc, el) => (!labelled(doc, el)).then_some("select-name"),
            "textarea" if !hidden(doc, el) => {
                let ok = labelled(doc, el) || non_empty(attr(doc, el, "placeholder"));
                (!ok).then_some("label")
            }
            "input" if !hidden(doc, el) => match input_type(doc, el).as_str() {
                "hidden" => None,
                "image" => {
                    let ok = non_empty(attr(doc, el, "alt")) || explicit_name(doc, el);
                    (!ok).then_some("input-image-alt")
                }
                t @ ("button" | "submit" | "reset") => {
                    // Submit and reset have a default label; a value replaces it.
                    let ok = match attr(doc, el, "value") {
                        Some(v) => !v.trim().is_empty(),
                        None => t != "button",
                    } || explicit_name(doc, el);
                    (!ok).then_some("input-button-name")
                }
                _ => {
                    let ok = labelled(doc, el)
                        || non_empty(attr(doc, el, "placeholder"))
                        || presentational(doc, el);
                    (!ok).then_some("label")
                }
            },
            _ => None,
        };
        if let Some(r) = rule {
            by_rule.push((r, el));
        }
    }
    for (rule, el) in by_rule {
        out.push(finding(rule, &selector_of(doc, el)));
    }
    out
}

/// axe rules the TypeScript check runs that this audit does not.
pub(crate) fn skipped() -> Vec<String> {
    let a = &spec().a11y;
    a.axe_rules
        .iter()
        .filter(|id| !a.native.contains_key(*id) && !a.covered.contains_key(*id))
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lang_tags() {
        assert!(valid_lang("en") && valid_lang("en-GB") && valid_lang("zh-Hant"));
        assert!(!valid_lang("e") && !valid_lang("en_GB") && !valid_lang("12"));
    }

    #[test]
    fn skipped_excludes_native_and_covered() {
        let s = skipped();
        assert!(
            !s.iter()
                .any(|r| r == "button-name" || r == "color-contrast")
        );
        assert!(s.iter().any(|r| r == "aria-roles"));
    }
}
