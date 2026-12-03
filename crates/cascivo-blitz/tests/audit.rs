//! The native audit against the TypeScript `cascivo design check`.

use std::collections::BTreeSet;

use cascivo_blitz::audit::{AuditOptions, Category, Report, audit_html};
use cascivo_blitz::{App, Options, audit_cv};
use serde_json::Value;

const FIXTURE: &str = include_str!("audit/fixture.html");
const TS_REPORT: &str = include_str!("audit/fixture.check.json");

fn ids(report: &Report) -> BTreeSet<(String, String)> {
    report
        .findings
        .iter()
        .map(|f| {
            let c = serde_json::to_value(f.category).unwrap();
            (f.rule.clone(), c.as_str().unwrap().to_owned())
        })
        .collect()
}

#[test]
fn matches_the_typescript_check_on_the_fixture() {
    let report = audit_html(FIXTURE, &AuditOptions::mobile());
    let ts: Value = serde_json::from_str(TS_REPORT).unwrap();
    let mut expected = BTreeSet::new();
    let mut skipped_hits = Vec::new();
    for f in ts["findings"].as_array().unwrap() {
        let rule = f["rule"].as_str().unwrap();
        let category = f["category"].as_str().unwrap().to_owned();
        match rule.strip_prefix("axe/") {
            // axe rules Blitz cannot run must be listed as skipped, not silently lost.
            Some(id) if report.skipped.iter().any(|s| s == id) => skipped_hits.push(id.to_owned()),
            Some(id) => {
                expected.insert((format!("a11y/{id}"), category));
            }
            None => {
                expected.insert((rule.to_owned(), category));
            }
        }
    }
    assert_eq!(ids(&report), expected, "{}", report.to_json());
    assert_eq!(skipped_hits, ["target-size"]);
    assert_eq!(report.cascivo, ts["cascivo"].as_bool().unwrap());
}

#[test]
fn levels_and_counts_match_where_the_engines_agree() {
    let report = audit_html(FIXTURE, &AuditOptions::mobile());
    let ts: Value = serde_json::from_str(TS_REPORT).unwrap();
    for rule in [
        "overflow",
        "contrast",
        "scale/spacing",
        "hierarchy/h1",
        "hierarchy/body-text",
        "hierarchy/heading-order",
        "hierarchy/font-sizes",
    ] {
        let want = ts["findings"]
            .as_array()
            .unwrap()
            .iter()
            .find(|f| f["rule"] == rule)
            .unwrap();
        let got = report.findings.iter().find(|f| f.rule == rule).unwrap();
        let got = serde_json::to_value(got).unwrap();
        assert_eq!(got["level"], want["level"], "{rule}");
        assert_eq!(got["count"], want["count"], "{rule}");
        assert_eq!(got["selector"], want["selector"], "{rule}");
    }
}

#[test]
fn report_serialises_to_the_check_json_shape() {
    let report = audit_html(FIXTURE, &AuditOptions::mobile());
    let v: Value = serde_json::from_str(&report.to_json()).unwrap();
    let cats = v["score"]["categories"].as_object().unwrap();
    let keys: BTreeSet<&str> = cats.keys().map(String::as_str).collect();
    assert_eq!(
        keys,
        BTreeSet::from(["a11y", "contrast", "hierarchy", "mobile", "tokens"])
    );
    let f = &v["findings"][0];
    for k in [
        "rule",
        "category",
        "level",
        "message",
        "fix",
        "count",
        "selectors",
    ] {
        assert!(f.get(k).is_some(), "{k}");
    }
    let spacing = v["findings"]
        .as_array()
        .unwrap()
        .iter()
        .find(|f| f["rule"] == "scale/spacing")
        .unwrap();
    assert_eq!(spacing["values"][0]["value"], "padding 13px");
    assert_eq!(spacing["share"], 1.0);
    assert!(
        v["skipped"]
            .as_array()
            .unwrap()
            .iter()
            .any(|s| s == "aria-roles")
    );
}

#[test]
fn desktop_default_holds_targets_to_24px_only() {
    let report = audit_html(FIXTURE, &AuditOptions::default());
    // At 1280 the 600px box fits.
    assert!(!report.findings.iter().any(|f| f.rule == "overflow"));
    let t = report
        .findings
        .iter()
        .find(|f| f.rule == "touch-target")
        .unwrap();
    // The two 18px buttons; the 30px link passes 24px.
    assert_eq!(t.count, 2);
    assert!(t.message.ends_with("needs 24×24"), "{}", t.message);
}

#[test]
fn a_cascivo_page_is_matched_against_its_tokens() {
    let src = "h1 \"Pricing\"\np \"Plans for teams of every size, billed monthly or yearly.\"\nbutton \"Start\" primary\n";
    let report = audit_cv(src, &Options::default(), &AuditOptions::default()).unwrap();
    assert!(report.cascivo, "{}", report.to_json());
    let rules: Vec<&str> = report.findings.iter().map(|f| f.rule.as_str()).collect();
    assert!(!rules.contains(&"hierarchy/h1"), "{rules:?}");
    assert!(!rules.contains(&"a11y/html-has-lang"), "{rules:?}");
    assert!(!rules.iter().any(|r| r.starts_with("scale/")), "{rules:?}");
    assert!(report.score.total > 50, "{}", report.to_json());
}

#[test]
fn design_md_tokens_count_as_on_scale() {
    let html = "<!doctype html><html lang=\"en\"><head><title>t</title><style>\
                *{margin:0;padding:0}div{padding:13px;background:#123456}\
                </style></head><body><h1>T</h1><div>x</div></body></html>";
    let off = audit_html(html, &AuditOptions::default());
    assert!(off.findings.iter().any(|f| f.rule == "scale/spacing"));
    let design = "---\nspacing:\n  odd: 13px\n---\n".to_owned();
    let on = audit_html(
        html,
        &AuditOptions {
            design: Some(design),
            ..AuditOptions::default()
        },
    );
    assert!(!on.findings.iter().any(|f| f.rule == "scale/spacing"));
    // A value that is more than one declaration is dropped, not applied.
    let hostile = "---\nspacing:\n  x: '13px; color: red'\n---\n".to_owned();
    let still = audit_html(
        html,
        &AuditOptions {
            design: Some(hostile),
            ..AuditOptions::default()
        },
    );
    assert!(still.findings.iter().any(|f| f.rule == "scale/spacing"));
}

#[test]
fn root_custom_properties_are_the_pages_own_scale() {
    let html = "<!doctype html><html lang=\"en\"><head><title>t</title><style>\
                :root{--gap:13px}*{margin:0;padding:0}div{padding:var(--gap)}\
                </style></head><body><h1>T</h1><div>x</div></body></html>";
    let r = audit_html(html, &AuditOptions::default());
    assert!(
        !r.findings.iter().any(|f| f.rule == "scale/spacing"),
        "{}",
        r.to_json()
    );
}

#[test]
fn interactive_document_audits_its_current_state() {
    let mut doc = App::from_cv("h1 \"Hi\"\nbutton \"Go\"\n", Options::default())
        .build()
        .unwrap();
    let before = doc.viewport().clone();
    let report = doc.audit(&AuditOptions::default()).unwrap();
    assert!(report.score.total <= 100);
    assert_eq!(doc.viewport().window_size, before.window_size);
    assert!(
        report
            .findings
            .iter()
            .all(|f| f.category != Category::A11y || f.rule.starts_with("a11y/"))
    );
}

#[test]
fn phone_widths_emulate_a_coarse_pointer() {
    // cascivo buttons grow to 44px only under `@media (pointer: coarse)`.
    let src = "h1 \"Hi\"\nbutton \"Start\" primary\n";
    let phone = audit_cv(src, &Options::default(), &AuditOptions::mobile()).unwrap();
    assert!(
        !phone.findings.iter().any(|f| f.rule == "touch-target"),
        "{}",
        phone.to_json()
    );
}
