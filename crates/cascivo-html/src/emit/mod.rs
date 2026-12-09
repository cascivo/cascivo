//! Component emitters. `emit` dispatches on the catalog name to a group module.

use crate::ast::{Node, Value};
use crate::render::Cx;

#[rustfmt::skip]
mod auto_gen;
pub mod chart;
mod display;
mod e1_a;
mod e1_b;
mod e1_c;
mod e1_d;
mod embed;
mod extra;
mod feedback;
mod form;
mod form_ai;
mod form_pick;
mod form_text;
mod layout;
mod nav;
mod overlay;

pub use chart::emit_chart;

/// Writes the HTML for `node` and records the CSS and scripts it needs.
pub fn emit(node: &Node, cx: &mut Cx, out: &mut String) {
    for unit in node.spec.css {
        cx.used.insert(unit);
    }
    if auto_gen::emit(node, cx, out) {
        return;
    }
    match node.spec.name {
        "flex" | "grid" | "columns" | "auto-grid" | "center" | "section" | "page-header"
        | "dashboard-layout" | "separator" | "spacer" => layout::emit(node, cx, out),
        "heading" | "text" | "prose" | "card" | "stat" | "kpi" | "badge" | "tag" | "avatar"
        | "avatar-group" | "image" | "svg" | "list" | "data-list" | "structured-list"
        | "timeline" | "empty-state" | "blockquote" | "code" | "kbd" | "link" => {
            display::emit(node, cx, out);
        }
        "indicator" | "input-group" | "inline-citation" | "relative-time" | "qr-code"
        | "code-snippet" => extra::emit(node, cx, out),
        "chat-bubble" | "shimmer-text" | "stack" | "aspect-ratio" | "skip-nav"
        | "typing-indicator" | "ai-disclaimer" => e1_a::emit(node, cx, out),
        "header" | "large-title-header" | "app-shell" | "dock" | "scroll-area" | "toc" => {
            e1_d::emit(node, cx, out)
        }
        "label" | "status" | "user" | "item" | "inline-loading" => e1_b::emit(node, cx, out),
        "alert" | "notification" | "progress-bar" | "progress-circle" | "meter" | "skeleton"
        | "spinner" => feedback::emit(node, cx, out),
        "icon-button" | "context-meter" | "progress" | "progress-indicator" | "radial-progress"
        | "switcher" => e1_c::emit(node, cx, out),
        "breadcrumb" | "steps" | "accordion" | "collapsible" | "tabs" | "table" => {
            nav::emit(node, cx, out);
        }
        "dialog" | "dialog-trigger" | "toaster" | "toast" => overlay::emit(node, cx, out),
        "field" | "input" | "textarea" | "select" | "checkbox" => form::emit(node, cx, out),
        "checkbox-card" | "radio" | "radio-card" | "rating-group" | "slider" | "native-select" => {
            form_pick::emit(node, cx, out);
        }
        "number-input" | "password-input" | "search" | "contained-list" => {
            form_text::emit(node, cx, out);
        }
        "ai-badge" | "ai-status" | "chain-of-thought" | "reasoning" | "sources" | "tool-call"
        | "prompt-suggestions" => form_ai::emit(node, cx, out),
        "bar" | "line" | "area" | "pie" | "scatter" | "spark" | "gauge" => {
            emit_chart(node, cx, out);
        }
        _ => {}
    }
}

/// Emits every child node in order.
pub fn emit_children(node: &Node, cx: &mut Cx, out: &mut String) {
    for child in &node.children {
        emit(child, cx, out);
    }
}

/// Accessors that hide the `Value` plumbing from emitters.
pub trait NodeExt {
    /// Positional arg `i` as a string (numbers are formatted).
    fn arg_str(&self, i: usize) -> Option<String>;
    /// Positional arg `i` as a number.
    fn arg_num(&self, i: usize) -> Option<f64>;
    /// Positional arg `i` as table rows.
    fn arg_rows(&self, i: usize) -> Option<&[Vec<String>]>;
    /// Explicit prop value, else the catalog default, as a string.
    fn prop_str(&self, name: &str) -> Option<String>;
    /// Explicit prop value, else the catalog default, as a number.
    fn prop_num(&self, name: &str) -> Option<f64>;
    /// Explicit bool prop, else the catalog default (`"true"`), else false.
    fn prop_bool(&self, name: &str) -> bool;
    /// True only if the author set the prop (catalog defaults ignored).
    fn prop_set(&self, name: &str) -> bool;
}

#[allow(dead_code)]
fn fmt_value(v: &Value) -> Option<String> {
    match v {
        Value::Str(s) => Some(s.clone()),
        Value::Num(n) => Some(crate::html::num(*n)),
        Value::Bool(b) => Some(b.to_string()),
        _ => None,
    }
}

impl NodeExt for Node {
    fn arg_str(&self, i: usize) -> Option<String> {
        self.args.get(i).and_then(fmt_value)
    }
    fn arg_num(&self, i: usize) -> Option<f64> {
        match self.args.get(i)? {
            Value::Num(n) => Some(*n),
            Value::Str(s) => s.parse().ok(),
            _ => None,
        }
    }
    fn arg_rows(&self, i: usize) -> Option<&[Vec<String>]> {
        match self.args.get(i)? {
            Value::Rows(r) => Some(r),
            _ => None,
        }
    }
    fn prop_str(&self, name: &str) -> Option<String> {
        if let Some((_, v)) = self.props.iter().find(|(k, _)| *k == name) {
            return fmt_value(v);
        }
        self.spec
            .props
            .iter()
            .find(|p| p.name == name)
            .and_then(|p| p.default)
            .map(str::to_string)
    }
    fn prop_num(&self, name: &str) -> Option<f64> {
        self.prop_str(name).and_then(|s| s.parse().ok())
    }
    fn prop_bool(&self, name: &str) -> bool {
        self.prop_str(name).is_some_and(|s| s == "true")
    }
    fn prop_set(&self, name: &str) -> bool {
        self.props.iter().any(|(k, _)| *k == name)
    }
}
