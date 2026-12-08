//! Native design audit: `cascivo design check` on a Blitz document, with no browser.
//!
//! Styles come from Stylo, boxes from Taffy's final layout. The rules, their ids, thresholds,
//! weights and the scoring are those of `@cascivo/design` (`packages/design/src/check`); the
//! numbers are read from the same `spec.json`, so the two cannot drift apart.
//!
//! Differences from the TypeScript check, by design or by what Blitz can do:
//! - axe-core cannot run. A native subset of its WCAG rules runs as `a11y/<id>`;
//!   [`Report::skipped`] lists the axe rules that did not.
//! - Touch targets: with phone widths in [`AuditOptions::widths`] the page is measured at
//!   390px with `@media (pointer: coarse)` matching and held to 44px, like the TS check;
//!   without them, at the desktop width and only to the WCAG 2.5.8 floor (24px).
//! - Fonts are the system fonts Blitz finds, so line lengths in `ch` can differ slightly.
//!
//! ```
//! # fn main() -> Result<(), cascivo_blitz::Error> {
//! use cascivo_blitz::audit::{AuditOptions, audit_cv};
//! let report = audit_cv("h1 \"Hello\"\n", &cascivo_blitz::Options::default(), &AuditOptions::default())?;
//! assert!(report.score.total <= 100);
//! # Ok(()) }
//! ```

mod a11y;
mod color;
mod declared;
mod format;
mod measure;
mod rules;
mod spec;
mod tokens;

use blitz_dom::{BaseDocument, DocumentConfig};
use blitz_html::HtmlDocument;
use blitz_traits::shell::Viewport;
use serde::{Deserialize, Serialize};

use crate::{Error, InteractiveDocument, Options, document_from_cv, enable_prefs};
pub use format::{DEFAULT_MAX, format_finding};
use rules::RawFinding;
use spec::spec;

/// How serious a finding is. Any `error` fails `cascivo design check`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    /// Must be fixed; fails the check.
    Error,
    /// Worth fixing but does not fail the check.
    Warn,
}

/// What a finding is about; each category is scored separately.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Category {
    /// Touch targets and layout at phone widths.
    Mobile,
    /// Accessible names, roles and structure.
    A11y,
    /// Text and UI colour contrast.
    Contrast,
    /// Spacing, type, radius and colour values off the token scale.
    Tokens,
    /// Heading order, body text and typographic hierarchy.
    Hierarchy,
}

/// One off-scale value of a token rule, with how many elements carry it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FindingValue {
    /// The off-scale value as authored.
    pub value: String,
    /// The nearest on-scale replacement.
    pub fix: String,
    /// How many elements carry the value.
    pub count: usize,
}

/// One problem, merged over every element it was found on (the TS `Finding`).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Finding {
    /// Stable rule id, e.g. `contrast`, `token/spacing`, `a11y/button-name`.
    pub rule: String,
    /// Rule category.
    pub category: Category,
    /// How serious the finding is.
    pub level: Level,
    /// What is wrong, in one sentence.
    pub message: String,
    /// How to fix it.
    pub fix: String,
    /// Selector of the first offending element, when there is one.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub selector: Option<String>,
    /// How many elements the finding covers.
    pub count: usize,
    /// Selectors of the offending elements, capped for display.
    pub selectors: Vec<String>,
    /// Token rules: every distinct off-scale value, most frequent first.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub values: Option<Vec<FindingValue>>,
    /// Token rules: share (0-1) of measured values that are off-scale.
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub share: Option<f64>,
}

/// 0-100 per category.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Categories {
    /// Mobile score.
    pub mobile: u32,
    /// Accessibility score.
    pub a11y: u32,
    /// Contrast score.
    pub contrast: u32,
    /// Token score.
    pub tokens: u32,
    /// Hierarchy score.
    pub hierarchy: u32,
}

impl Default for Categories {
    fn default() -> Self {
        Categories {
            mobile: 100,
            a11y: 100,
            contrast: 100,
            tokens: 100,
            hierarchy: 100,
        }
    }
}

impl Categories {
    /// The score of category `c`.
    pub fn get(&self, c: Category) -> u32 {
        match c {
            Category::Mobile => self.mobile,
            Category::A11y => self.a11y,
            Category::Contrast => self.contrast,
            Category::Tokens => self.tokens,
            Category::Hierarchy => self.hierarchy,
        }
    }

    fn set(&mut self, c: Category, v: u32) {
        match c {
            Category::Mobile => self.mobile = v,
            Category::A11y => self.a11y = v,
            Category::Contrast => self.contrast = v,
            Category::Tokens => self.tokens = v,
            Category::Hierarchy => self.hierarchy = v,
        }
    }
}

/// A page's score: 100 is nothing to fix.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Score {
    /// Weighted mean of the categories.
    pub total: u32,
    /// Score of each category.
    pub categories: Categories,
}

/// What [`audit`](InteractiveDocument::audit) found. Serialises to the JSON `cascivo design
/// check --json` writes (`cascivo`, `score`, `findings`), plus `skipped`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Report {
    /// True when the page resolves cascivo tokens, so values are matched against them.
    pub cascivo: bool,
    /// The overall and per-category scores.
    pub score: Score,
    /// Most serious first; like findings merged with a count.
    pub findings: Vec<Finding>,
    /// axe-core rule ids the TS check runs that this native audit cannot.
    pub skipped: Vec<String>,
}

impl Report {
    /// The report as JSON.
    pub fn to_json(&self) -> String {
        // Plain data with string keys: serialising it cannot fail.
        serde_json::to_string_pretty(self).unwrap_or_default()
    }
}

/// What to audit.
#[derive(Clone, Debug)]
pub struct AuditOptions {
    /// Widths the page must fit without scrolling sideways. Any phone width (at most the widest
    /// of 320/360/390/414) also holds touch targets to 44px. Default `[1280]`.
    pub widths: Vec<u32>,
    /// Width the accessibility, contrast, token and hierarchy rules measure at (default 1280).
    pub desktop_width: u32,
    /// Text of the project's `DESIGN.md`: its front-matter tokens count as on-scale. Untrusted:
    /// read as a narrow YAML subset, each value checked by the style engine before use.
    pub design: Option<String>,
}

impl Default for AuditOptions {
    fn default() -> Self {
        AuditOptions {
            widths: vec![spec().desktop.width],
            desktop_width: spec().desktop.width,
            design: None,
        }
    }
}

impl AuditOptions {
    /// The TypeScript check's sweep: 320/360/390/414 for overflow and 44px targets.
    pub fn mobile() -> Self {
        AuditOptions {
            widths: spec().mobile.widths.clone(),
            ..AuditOptions::default()
        }
    }
}

fn set_width(doc: &mut BaseDocument, width: u32, height: u32) {
    let scheme = doc.viewport().color_scheme;
    doc.set_viewport(Viewport::new(width, height, 1.0, scheme));
    doc.resolve(0.0);
}

/// Audit any Blitz document. The viewport is restored afterwards.
pub fn audit_document(doc: &mut BaseDocument, opts: &AuditOptions) -> Report {
    let s = spec();
    let saved = doc.viewport().clone();
    let declared_src = opts
        .design
        .as_deref()
        .map(declared::parse_design_md)
        .unwrap_or_default();

    let phone_max = s.mobile.widths.iter().copied().max().unwrap_or(0);
    let height = |w: u32| {
        if w <= phone_max {
            s.mobile.height
        } else {
            s.desktop.height
        }
    };
    let mut overflow = Vec::new();
    for &w in &opts.widths {
        set_width(doc, w, height(w));
        overflow.push(measure::overflow(doc, w));
    }
    let coarse = opts.widths.iter().any(|w| *w <= phone_max);
    let target_width = if coarse {
        s.mobile.target_width
    } else {
        opts.desktop_width
    };
    set_width(doc, target_width, height(target_width));
    if coarse {
        measure::emulate_touch(doc);
    }
    let targets = measure::targets(doc, &s.mobile.interactive_selector);

    set_width(doc, opts.desktop_width, s.desktop.height);
    let page = measure::resolve_scales(doc, tokens::scale_names());
    let declared = measure::resolve_declared(doc, &declared_src);
    let (elements, _truncated) = measure::elements(doc, s.max_elements);
    let headings = measure::headings(doc);
    let a11y = a11y::a11y_rules(doc);

    doc.set_viewport(saved);
    doc.resolve(0.0);

    let cascivo = rules::uses_cascivo(&page);
    // Off a cascivo page a token name is not a usable fix, so contrast suggests a literal.
    let palette = if cascivo {
        page.color.clone()
    } else {
        Vec::new()
    };
    let mut raw: Vec<RawFinding> = Vec::new();
    raw.extend(rules::overflow_rule(&overflow));
    raw.extend(rules::target_rule(&targets, coarse));
    raw.extend(a11y);
    raw.extend(rules::contrast_rule(&elements, &palette));
    raw.extend(rules::token_rule(&elements, &page, cascivo, &declared));
    raw.extend(rules::hierarchy_rule(&headings, &elements));
    let findings = rules::group(raw);
    Report {
        cascivo,
        score: rules::score(&findings),
        findings,
        skipped: a11y::skipped(),
    }
}

/// Parse `html` into a headless Blitz document and audit it.
pub fn audit_html(html: &str, opts: &AuditOptions) -> Report {
    enable_prefs();
    let mut doc = HtmlDocument::from_html(
        html,
        DocumentConfig {
            viewport: Some(Options::default().viewport),
            ..Default::default()
        },
    );
    audit_document(&mut doc, opts)
}

/// Render `.cv` text headless and audit it.
pub fn audit_cv(src: &str, options: &Options, opts: &AuditOptions) -> Result<Report, Error> {
    let mut doc = document_from_cv(src, options)?;
    Ok(audit_document(&mut doc, opts))
}

impl InteractiveDocument {
    /// Audit the document as it is now (handlers and bindings applied). See [`audit`](self).
    pub fn audit(&mut self, opts: &AuditOptions) -> Result<Report, Error> {
        self.flush();
        Ok(audit_document(self, opts))
    }
}
