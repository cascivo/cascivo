//! Renders agent-written `.cv` text into one deterministic, self-contained cascivo HTML file.
//!
//! The library has no dependencies and does no file I/O: pass images and brand files through
//! [`Options`]. The `cascivo-html` CLI (crate `cascivo-html-cli`) wires files for you.
//!
//! ```
//! use cascivo_html::{render, Options};
//!
//! let html = render("@title \"Hi\"\ncard \"Hello\"\n", &Options::default()).unwrap();
//! assert!(html.starts_with("<!doctype html>") || html.contains("<html"));
//! assert!(html.contains("Hello"));
//! ```
//!
//! [`GUIDE`] and [`guide_for`] return the agent cheat sheet. Full guide:
//! <https://cascivo.com/docs/guides/using-cascivo-html>.

pub mod asset;
pub mod ast;
pub mod blitz;
pub mod brand;
pub mod catalog;
mod catalog_gen;
/// Markup contract consts (`cv-<unit>-<local>` classes, `data-*` values), generated from
/// `packages/css/contract.json`.
#[path = "contract_gen.rs"]
#[allow(missing_docs)] // generated one const per class; the module doc says what they are
#[rustfmt::skip]
pub mod contract;
mod css_gen;
pub mod diag;
pub mod emit;
pub mod guide;
#[allow(missing_docs)]
mod guide_gen;
mod highlight;
pub mod html;
mod lex;
mod parse;
pub mod path;
mod qr;
pub mod render;

pub use ast::{BrandItem, Directive, Doc, Node, Value};
pub use blitz::{Target, lint, lower_css, lower_svg, needs_lowering};
pub use brand::{Brand, parse_brand_file};
pub use catalog::{
    ArgKind, ArgSpec, Children, ClientJs, CompSpec, PropKind, PropSpec, lookup, suggest,
};
pub use diag::Diagnostic;
pub use guide::{GUIDE, guide_for};
pub use parse::parse;
pub use render::{
    AssetResolver, BrandResolver, Cx, Fragment, Options, render, render_fragment, render_parts,
    script, script_bundle, script_names, style_rules, stylesheet, theme_css, theme_names,
    tokens_css,
};

/// Parse-only validation: every diagnostic in `src`, empty when it is valid.
/// Brand files need a resolver, so they are checked by `render` instead.
pub fn check(src: &str) -> Vec<Diagnostic> {
    parse(src).err().unwrap_or_default()
}
