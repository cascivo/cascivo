//! Parsed `.cv` document. Every node is already validated against the catalog.

use crate::catalog::CompSpec;

#[derive(Debug, Clone, PartialEq, Default)]
/// A whole `.cv` file: leading `@` directives plus the top-level nodes.
pub struct Doc {
    /// `@brand`/`@title`/`@lang` directives in source order.
    pub directives: Vec<Directive>,
    /// Top-level component nodes in source order.
    pub nodes: Vec<Node>,
}

#[derive(Debug, Clone, PartialEq)]
/// A document-level `@` directive.
pub enum Directive {
    /// Inline `@brand` items (hex accent and `key=value` pairs).
    Brand(Vec<BrandItem>),
    /// `@brand file`: path (or name) resolved by the host's brand resolver.
    BrandFile(String),
    /// `@title`: the page `<title>`.
    Title(String),
    /// `@lang`: the `lang` attribute on `<html>`.
    Lang(String),
}

/// `#5b5bd6` → key `#5b5bd6`, no value; `font=Inter` → key `font`, value `Inter`.
#[derive(Debug, Clone, PartialEq)]
pub struct BrandItem {
    /// Raw first token (a hex colour or a key such as `font`).
    pub key: String,
    /// Text after `=`; `None` for a bare token.
    pub value: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
/// One parsed component occurrence, already checked against its catalog spec.
pub struct Node {
    /// Catalog entry this node was resolved to (aliases already normalised).
    pub spec: &'static CompSpec,
    /// Positional args in `spec.args` order; trailing optional args may be absent.
    pub args: Vec<Value>,
    /// Sorted by `spec.props` order so output never depends on how the author ordered them.
    pub props: Vec<(&'static str, Value)>,
    /// Raw text child; escaping is the emitter's job.
    pub text: Option<String>,
    /// Child nodes, only for specs whose `children` is `Nodes`.
    pub children: Vec<Node>,
    /// 1-based source line of the node, for diagnostics.
    pub line: u32,
    /// 1-based source column (in chars) of the node, for diagnostics.
    pub col: u32,
}

#[derive(Debug, Clone, PartialEq)]
/// A parsed argument or prop value; the variant matches the catalog `ArgKind`/`PropKind`.
pub enum Value {
    /// Text.
    Str(String),
    /// Number (units are the component's own; no suffix is kept).
    Num(f64),
    /// Boolean flag.
    Bool(bool),
    /// `label=number` pairs, e.g. chart data points.
    Pairs(Vec<(String, f64)>),
    /// Bare list of numbers, e.g. a sparkline series.
    Nums(Vec<f64>),
    /// Table rows; each row is a list of cell strings.
    Rows(Vec<Vec<String>>),
}
