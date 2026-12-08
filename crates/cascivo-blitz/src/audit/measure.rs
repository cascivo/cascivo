//! The Blitz side of `packages/design/src/shared/inpage.ts`: everything the rules need, read
//! from Stylo computed styles and Taffy's final layout. Measurement only; no judgement.
//!
//! Where the browser version resolves a token with a hidden probe element, so does this one:
//! probes are appended to `<body>`, the document is resolved once, read, and the probes are
//! removed again before anything else is measured.

use std::collections::HashSet;

use blitz_dom::{Attribute, BaseDocument, CopyStyleGetters, LocalName, NodeId, QualName, ns};
use style::Atom;
use style::color::{AbsoluteColor, ColorSpace};
use style::properties::ComputedValues;
use style::servo_arc::Arc as ServoArc;
use style::values::generics::image::GenericImage;
use style_traits::ToCss;

use super::color::{Rgb8, srgb8_to_linear};
use super::declared::Declared;
use super::tokens::{ColorToken, LengthToken, ScaleNames, Scales};

const WHITE: Rgb8 = [255, 255, 255];
const PROBE_STYLE: &str = "position:absolute;visibility:hidden;pointer-events:none;height:0";
pub(crate) const BLOCK_TEXT: [&str; 4] = ["p", "li", "dd", "blockquote"];
const SKIP: [&str; 7] = [
    "script", "style", "noscript", "template", "br", "wbr", "head",
];

/// A viewport-relative box, CSS px.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Rect {
    pub x: f64,
    pub w: f64,
    pub h: f64,
}

pub(crate) struct OverflowSample {
    pub width: u32,
    pub scroll_width: f64,
    pub offenders: Vec<String>,
}

pub(crate) struct TargetSample {
    pub selector: String,
    pub width: f64,
    pub height: f64,
    pub inline: bool,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum SpacingKind {
    Padding,
    Margin,
    Gap,
}

impl SpacingKind {
    pub fn as_str(self) -> &'static str {
        match self {
            SpacingKind::Padding => "padding",
            SpacingKind::Margin => "margin",
            SpacingKind::Gap => "gap",
        }
    }
}

pub(crate) struct ElementSample {
    pub selector: String,
    pub tag: String,
    pub text: usize,
    pub font_size: f64,
    pub fluid_font: bool,
    pub bold: bool,
    pub color: Option<Rgb8>,
    pub solid_color: bool,
    pub bg: Option<Rgb8>,
    pub own_bg: Option<Rgb8>,
    pub spacing: Vec<(SpacingKind, f64)>,
    pub radius: f64,
    pub line_ch: f64,
    pub lines: f64,
    pub uppercase: bool,
}

pub(crate) struct HeadingSample {
    pub level: i64,
    pub selector: String,
}

// ── small helpers ───────────────────────────────────────────────────────────

fn qn(name: &str) -> QualName {
    QualName::new(None, ns!(), LocalName::from(name))
}

/// `Number.parseFloat`: the leading number of `s`, if any.
pub(crate) fn parse_float(s: &str) -> Option<f64> {
    let s = s.trim_start();
    let b = s.as_bytes();
    let mut i = 0;
    if i < b.len() && (b[i] == b'+' || b[i] == b'-') {
        i += 1;
    }
    let digits = |i: &mut usize| {
        let start = *i;
        while *i < b.len() && b[*i].is_ascii_digit() {
            *i += 1;
        }
        *i > start
    };
    let mut any = digits(&mut i);
    if i < b.len() && b[i] == b'.' {
        let mut j = i + 1;
        if digits(&mut j) {
            any = true;
            i = j;
        }
    }
    if !any {
        return None;
    }
    if i < b.len() && (b[i] == b'e' || b[i] == b'E') {
        let mut j = i + 1;
        if j < b.len() && (b[j] == b'+' || b[j] == b'-') {
            j += 1;
        }
        if digits(&mut j) {
            i = j;
        }
    }
    s[..i].parse().ok()
}

fn px(s: &str) -> f64 {
    parse_float(s).filter(|n| n.is_finite()).unwrap_or(0.0)
}

fn round2(n: f64) -> f64 {
    (n * 100.0).round() / 100.0
}

/// `s.replace(/\s+/g, ' ').trim()`.
pub(crate) fn clean(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// JavaScript string length (UTF-16 code units), so counts match the browser's.
pub(crate) fn js_len(s: &str) -> usize {
    s.encode_utf16().count()
}

pub(crate) fn tag(doc: &BaseDocument, id: NodeId) -> Option<String> {
    Some(doc.get_node(id)?.element_data()?.name.local.to_string())
}

pub(crate) fn attr(doc: &BaseDocument, id: NodeId, name: &str) -> Option<String> {
    doc.get_node(id)?
        .attr(LocalName::from(name))
        .map(str::to_owned)
}

pub(crate) fn styles(doc: &BaseDocument, id: NodeId) -> Option<ServoArc<ComputedValues>> {
    doc.get_node(id)?.primary_styles().map(|s| s.clone())
}

fn parent_element(doc: &BaseDocument, id: NodeId) -> Option<NodeId> {
    let p = doc.get_node(id)?.parent?;
    doc.get_node(p)?.is_element().then_some(p)
}

/// Element descendants of `root` in document order (`root.querySelectorAll('*')`).
pub(crate) fn descendants(doc: &BaseDocument, root: NodeId) -> Vec<NodeId> {
    let mut out = Vec::new();
    let mut stack: Vec<NodeId> = doc
        .get_node(root)
        .map(|n| n.children.iter().rev().copied().collect())
        .unwrap_or_default();
    while let Some(id) = stack.pop() {
        let Some(node) = doc.get_node(id) else {
            continue;
        };
        if !node.is_element() {
            continue;
        }
        out.push(id);
        stack.extend(node.children.iter().rev().copied());
    }
    out
}

pub(crate) fn body(doc: &BaseDocument) -> Option<NodeId> {
    doc.find_body_node().map(|n| n.id)
}

pub(crate) fn root(doc: &BaseDocument) -> Option<NodeId> {
    doc.try_root_element().map(|n| n.id)
}

pub(crate) fn rect(doc: &BaseDocument, id: NodeId) -> Option<Rect> {
    let r = doc.get_client_bounding_rect(id)?;
    Some(Rect {
        x: r.x,
        w: r.width,
        h: r.height,
    })
}

/// Styles say it paints: displayed and visible.
pub(crate) fn rendered(doc: &BaseDocument, id: NodeId) -> bool {
    styles(doc, id).is_some_and(|s| {
        !s.clone_display().is_none()
            && s.get_inherited_box().visibility == style::computed_values::visibility::T::Visible
    })
}

/// `visibleRect`: a box with area that is displayed and visible.
pub(crate) fn visible_rect(doc: &BaseDocument, id: NodeId) -> Option<Rect> {
    let r = rect(doc, id)?;
    (r.w > 0.0 && r.h > 0.0 && rendered(doc, id)).then_some(r)
}

/// `CSS.escape`, for ids and class names in a selector.
fn css_escape(s: &str) -> String {
    let mut out = String::new();
    let chars: Vec<char> = s.chars().collect();
    for (i, &c) in chars.iter().enumerate() {
        let code = c as u32;
        if c == '\0' {
            out.push('\u{fffd}');
        } else if (1..=0x1f).contains(&code)
            || code == 0x7f
            || (i == 0 && c.is_ascii_digit())
            || (i == 1 && c.is_ascii_digit() && chars[0] == '-')
        {
            out.push_str(&format!("\\{code:x} "));
        } else if i == 0 && c == '-' && chars.len() == 1 {
            out.push_str("\\-");
        } else if code >= 0x80 || c == '-' || c == '_' || c.is_ascii_alphanumeric() {
            out.push(c);
        } else {
            out.push('\\');
            out.push(c);
        }
    }
    out
}

/// Port of `selectorOf`: id, else tag plus first class or `:nth-of-type`, three levels deep.
pub(crate) fn selector_of(doc: &BaseDocument, el: NodeId) -> String {
    let (body, root) = (body(doc), root(doc));
    let mut parts: Vec<String> = Vec::new();
    let mut cur = Some(el);
    while let Some(c) = cur {
        if Some(c) == body || Some(c) == root || parts.len() >= 3 {
            break;
        }
        let Some(name) = tag(doc, c) else { break };
        if let Some(id) = attr(doc, c, "id").filter(|s| !s.is_empty()) {
            parts.insert(0, format!("#{}", css_escape(&id)));
            break;
        }
        let mut part = name.clone();
        let parent = parent_element(doc, c);
        let class =
            attr(doc, c, "class").and_then(|s| s.split_whitespace().next().map(str::to_owned));
        if let Some(cls) = class {
            part.push('.');
            part.push_str(&css_escape(&cls));
        } else if let Some(p) = parent {
            let same: Vec<NodeId> = doc
                .get_node(p)
                .map(|n| n.children.to_vec())
                .unwrap_or_default()
                .into_iter()
                .filter(|s| tag(doc, *s).as_deref() == Some(name.as_str()))
                .collect();
            if same.len() > 1
                && let Some(i) = same.iter().position(|s| *s == c)
            {
                part.push_str(&format!(":nth-of-type({})", i + 1));
            }
        }
        parts.insert(0, part);
        cur = parent;
    }
    if parts.is_empty() {
        tag(doc, el).unwrap_or_default()
    } else {
        parts.join(" > ")
    }
}

// ── colour ──────────────────────────────────────────────────────────────────

/// What a canvas would paint for `c`: 8-bit sRGB plus alpha, out-of-gamut channels clipped.
fn rgba(c: &AbsoluteColor) -> [f64; 4] {
    let s = c.to_color_space(ColorSpace::Srgb);
    let comps = s.raw_components();
    let ch = |v: f32| {
        let v = f64::from(v);
        if v.is_nan() { 0.0 } else { v.clamp(0.0, 1.0) }
    };
    [
        (ch(comps[0]) * 255.0).round(),
        (ch(comps[1]) * 255.0).round(),
        (ch(comps[2]) * 255.0).round(),
        (ch(comps[3]) * 255.0).round() / 255.0,
    ]
}

fn opaque(c: [f64; 4]) -> Rgb8 {
    [c[0] as u8, c[1] as u8, c[2] as u8]
}

fn over(top: [f64; 4], under: Rgb8) -> Rgb8 {
    let mix = |i: usize| (top[i] * top[3] + f64::from(under[i]) * (1.0 - top[3])).round() as u8;
    [mix(0), mix(1), mix(2)]
}

fn background_color(s: &ComputedValues) -> [f64; 4] {
    rgba(
        &s.get_background()
            .background_color
            .resolve_to_absolute(&s.clone_color()),
    )
}

fn has_background_image(s: &ComputedValues) -> bool {
    s.get_background()
        .background_image
        .0
        .iter()
        .any(|i| !matches!(i, GenericImage::None))
}

/// `backgroundOf`: the colour behind `el`'s text; `None` when an image is in the way.
fn background_of(doc: &BaseDocument, el: NodeId) -> Option<Rgb8> {
    let mut layers = Vec::new();
    let mut cur = Some(el);
    while let Some(id) = cur {
        if let Some(s) = styles(doc, id) {
            if has_background_image(&s) {
                return None;
            }
            let c = background_color(&s);
            if c[3] > 0.0 {
                layers.push(c);
                if c[3] >= 1.0 {
                    break;
                }
            }
        }
        cur = parent_element(doc, id);
    }
    let mut result = WHITE;
    for layer in layers.iter().rev() {
        result = over(*layer, result);
    }
    Some(result)
}

// ── custom properties ───────────────────────────────────────────────────────

/// Computed text of custom property `name` (`--x`) on `id`, `""` when unset.
pub(crate) fn custom_property(doc: &BaseDocument, id: NodeId, name: &str) -> String {
    let Some(s) = styles(doc, id) else {
        return String::new();
    };
    let atom = Atom::from(name.trim_start_matches("--"));
    s.custom_properties()
        .get_for_cssom(&atom)
        .map(|v| v.to_css_string())
        .unwrap_or_default()
        .trim()
        .to_owned()
}

// ── probes ──────────────────────────────────────────────────────────────────

fn add_probe(doc: &mut BaseDocument, parent: NodeId, style: &str, text: Option<&str>) -> NodeId {
    let mut m = doc.mutate();
    let node = m.create_element(
        qn(if text.is_some() { "span" } else { "div" }),
        vec![Attribute {
            name: qn("style"),
            value: style.to_owned(),
        }],
    );
    m.append_children(parent, &[node]);
    if let Some(t) = text {
        let t = m.create_text_node(t);
        m.append_children(node, &[t]);
    }
    node
}

fn drop_probes(doc: &mut BaseDocument, probes: &[NodeId]) {
    {
        let mut m = doc.mutate();
        for p in probes {
            m.remove_and_drop_node(*p);
        }
    }
    doc.resolve(0.0);
}

/// One length or colour a probe resolves.
enum Probe {
    Length(String),
    Color(String),
}

/// Set each value on its own probe (only after the engine accepts it as one declaration, so
/// an untrusted value cannot smuggle in more CSS), resolve once, read every probe back.
fn resolve_probes(doc: &mut BaseDocument, values: &[Probe]) -> Vec<Option<[f64; 4]>> {
    let Some(body) = body(doc) else {
        return values.iter().map(|_| None).collect();
    };
    let mut probes = Vec::new();
    for v in values {
        let (prop, value) = match v {
            Probe::Length(s) => ("width", s),
            Probe::Color(s) => ("color", s),
        };
        let p = add_probe(doc, body, PROBE_STYLE, None);
        if doc.css_declaration_is_valid(prop, value) {
            doc.set_style_property(p, prop, value);
        }
        probes.push(p);
    }
    doc.resolve(0.0);
    let out = values
        .iter()
        .zip(&probes)
        .map(|(v, p)| match v {
            Probe::Length(_) => {
                let n = parse_float(&doc.resolved_style_value(*p, "width"))?;
                n.is_finite().then_some([round2(n), 0.0, 0.0, 0.0])
            }
            Probe::Color(_) => styles(doc, *p).map(|s| rgba(&s.clone_color())),
        })
        .collect();
    drop_probes(doc, &probes);
    out
}

/// `result.scales`: the cascivo tokens the page defines, resolved in its own cascade.
pub(crate) fn resolve_scales(doc: &mut BaseDocument, names: &ScaleNames) -> Scales {
    let Some(root) = root(doc) else {
        return Scales::default();
    };
    let defined = |list: &[String]| -> Vec<String> {
        list.iter()
            .filter(|n| !custom_property(doc, root, n).is_empty())
            .cloned()
            .collect()
    };
    let (space, text, radius, color) = (
        defined(&names.space),
        defined(&names.text),
        defined(&names.radius),
        defined(&names.color),
    );
    let mut probes: Vec<Probe> = Vec::new();
    for n in space.iter().chain(&text).chain(&radius) {
        probes.push(Probe::Length(format!("var({n})")));
    }
    for n in &color {
        probes.push(Probe::Color(format!("var({n})")));
    }
    let mut got = resolve_probes(doc, &probes).into_iter();
    let mut lengths = |list: &[String]| -> Vec<LengthToken> {
        list.iter()
            .filter_map(|name| {
                let px = got.next()??[0];
                Some(LengthToken {
                    name: name.clone(),
                    px,
                })
            })
            .collect()
    };
    let mut out = Scales {
        space: lengths(&space),
        text: lengths(&text),
        radius: lengths(&radius),
        color: Vec::new(),
    };
    for name in color {
        if let Some(Some(c)) = got.next()
            && c[3] >= 1.0
        {
            out.color.push(ColorToken {
                name,
                rgb: srgb8_to_linear(opaque(c)),
            });
        }
    }
    out
}

/// Custom properties declared on `:root`/`html` rules or the root's `style`, not `--cascivo-*`.
fn own_root_properties(doc: &BaseDocument) -> Vec<String> {
    fn on_root(selector: &str) -> bool {
        selector.split(',').any(|part| {
            let p = part.trim();
            [":root", "html"].iter().any(|head| {
                p.strip_prefix(head).is_some_and(|rest| {
                    !rest
                        .chars()
                        .next()
                        .is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '-')
                })
            })
        })
    }
    fn walk(doc: &BaseDocument, owner: NodeId, path: &mut Vec<usize>, own: &mut Vec<String>) {
        let Some(count) = doc.stylesheet_rule_count(owner, path) else {
            return;
        };
        for i in 0..count {
            path.push(i);
            if let Some(info) = doc.stylesheet_rule_info(owner, path) {
                if info.interface == "CSSStyleRule"
                    && info
                        .attributes
                        .iter()
                        .any(|(k, v)| *k == "selectorText" && on_root(v))
                {
                    for name in doc
                        .stylesheet_rule_style_property_names(owner, path)
                        .unwrap_or_default()
                    {
                        if name.starts_with("--")
                            && !name.starts_with("--cascivo-")
                            && !own.contains(&name)
                        {
                            own.push(name);
                        }
                    }
                }
                if info.has_child_rules {
                    walk(doc, owner, path, own);
                }
            }
            path.pop();
        }
    }
    let mut own = Vec::new();
    let owners: Vec<NodeId> = doc.stylesheet_owner_nodes().collect();
    for owner in owners {
        walk(doc, owner, &mut Vec::new(), &mut own);
    }
    if let Some(root) = root(doc)
        && let Some(style) = attr(doc, root, "style")
    {
        for decl in style.split(';') {
            if let Some((name, _)) = decl.split_once(':') {
                let name = name.trim().to_owned();
                if name.starts_with("--") && !name.starts_with("--cascivo-") && !own.contains(&name)
                {
                    own.push(name);
                }
            }
        }
    }
    own
}

/// `result.declared`: DESIGN.md values plus the page's own `:root` custom properties.
pub(crate) fn resolve_declared(doc: &mut BaseDocument, declared: &Declared) -> Scales {
    let mut out = Scales::default();
    let length_ok =
        |doc: &BaseDocument, v: &str| !v.contains('%') && doc.css_declaration_is_valid("width", v);

    enum Slot {
        Color(String),
        Length(usize, String),
        Own(String),
    }
    let mut slots = Vec::new();
    let mut probes = Vec::new();
    for d in &declared.color {
        if doc.css_declaration_is_valid("color", &d.value) {
            slots.push(Slot::Color(d.name.clone()));
            probes.push(Probe::Color(d.value.clone()));
        }
    }
    for (scale, list) in [&declared.space, &declared.text, &declared.radius]
        .into_iter()
        .enumerate()
    {
        for d in list {
            if length_ok(doc, &d.value) {
                slots.push(Slot::Length(scale, d.name.clone()));
                probes.push(Probe::Length(d.value.clone()));
            }
        }
    }
    if let Some(root) = root(doc) {
        for name in own_root_properties(doc).into_iter().take(400) {
            let value = custom_property(doc, root, &name);
            if value.is_empty() {
                continue;
            }
            if doc.css_declaration_is_valid("color", &value) {
                slots.push(Slot::Color(name));
                probes.push(Probe::Color(value));
            } else if length_ok(doc, &value) {
                slots.push(Slot::Own(name));
                probes.push(Probe::Length(value));
            }
        }
    }
    let got = resolve_probes(doc, &probes);
    for (slot, v) in slots.into_iter().zip(got) {
        let Some(v) = v else { continue };
        match slot {
            Slot::Color(name) => {
                if v[3] >= 1.0 {
                    out.color.push(ColorToken {
                        name,
                        rgb: srgb8_to_linear(opaque(v)),
                    });
                }
            }
            Slot::Length(scale, name) => {
                let step = LengthToken { name, px: v[0] };
                match scale {
                    0 => out.space.push(step),
                    1 => out.text.push(step),
                    _ => out.radius.push(step),
                }
            }
            Slot::Own(name) => {
                let step = LengthToken { name, px: v[0] };
                out.space.push(step.clone());
                out.text.push(step.clone());
                out.radius.push(step);
            }
        }
    }
    out
}

// ── touch emulation ─────────────────────────────────────────────────────────

/// Font metrics for the emulated touch device. Blitz's own provider is private to it; the
/// defaults only change `ex`/`ch`-sized boxes, and only during the target pass.
#[derive(Debug)]
struct DefaultMetrics;

impl style::device::servo::FontMetricsProvider for DefaultMetrics {
    fn query_font_metrics(
        &self,
        _vertical: bool,
        _font: &style::properties::style_structs::Font,
        _base_size: style::values::computed::CSSPixelLength,
        _flags: style::values::computed::font::QueryFontMetricsFlags,
    ) -> style::font_metrics::FontMetrics {
        style::font_metrics::FontMetrics::default()
    }

    fn base_size_for_generic(
        &self,
        generic: style::values::computed::font::GenericFontFamily,
    ) -> style::values::computed::Length {
        let mono = generic == style::values::computed::font::GenericFontFamily::Monospace;
        style::values::computed::Length::new(if mono { 13.0 } else { 16.0 })
    }
}

/// Make `@media (pointer: coarse)` and `(hover: none)` match, like a phone. Undone by the
/// next viewport change, which rebuilds Blitz's own device.
pub(crate) fn emulate_touch(doc: &mut BaseDocument) {
    use style::servo::media_features::PointerCapabilities;
    doc.resolve(0.0);
    let vp = doc.viewport().clone();
    let (w, h) = vp.logical_size();
    let scale = vp.scale();
    let scheme = match vp.color_scheme {
        blitz_traits::shell::ColorScheme::Dark => style::queries::values::PrefersColorScheme::Dark,
        _ => style::queries::values::PrefersColorScheme::Light,
    };
    let device = style::device::Device::new(
        ComputedValues::initial_values_with_font_override(
            style::properties::style_structs::Font::initial_values(),
        ),
        Box::new(DefaultMetrics),
        "Submit Query".into(),
        style::device::servo::MediaData {
            media_type: doc.media_type().clone(),
            viewport_size: euclid::Size2D::new(w, h),
            device_size: euclid::Size2D::new(w * scale, h * scale),
            device_pixel_ratio: euclid::Scale::new(scale),
            quirks_mode: style::context::QuirksMode::NoQuirks,
            prefers_color_scheme: scheme,
            primary_pointer_capabilities: PointerCapabilities::COARSE,
            all_pointer_capabilities: PointerCapabilities::COARSE,
        },
    );
    doc.set_stylist_device(device);
    doc.resolve(0.0);
}

// ── overflow and targets ────────────────────────────────────────────────────

/// `root.scrollWidth` and the outermost boxes that reach past `limit`.
pub(crate) fn overflow(doc: &BaseDocument, width: u32) -> OverflowSample {
    let limit = f64::from(width);
    let Some(body) = body(doc) else {
        return OverflowSample {
            width,
            scroll_width: limit,
            offenders: Vec::new(),
        };
    };
    let all = descendants(doc, body);
    // Content inside a clipping or scrolling box, or a fixed one, does not widen the page.
    let mut clipped: HashSet<NodeId> = HashSet::new();
    let mut right = limit;
    for &id in &all {
        if parent_element(doc, id).is_some_and(|p| clipped.contains(&p)) {
            clipped.insert(id);
            continue;
        }
        let Some(s) = styles(doc, id) else { continue };
        if s.clone_display().is_none() {
            clipped.insert(id);
            continue;
        }
        let fixed = s.clone_position() == style::values::generics::box_::PositionProperty::Fixed;
        if fixed {
            clipped.insert(id);
            continue;
        }
        if let Some(r) = rect(doc, id)
            && r.w > 0.0
        {
            right = right.max(r.x + r.w);
        }
        if s.clone_overflow_x() != style::computed_values::overflow_x::T::Visible {
            clipped.insert(id);
        }
    }
    let scroll_width = right.round();
    let mut offenders = Vec::new();
    if scroll_width > limit {
        let wide: HashSet<NodeId> = all
            .iter()
            .copied()
            .filter(|id| rect(doc, *id).is_some_and(|r| r.w > 0.0 && r.x + r.w > limit + 0.5))
            .collect();
        for &id in &all {
            if !wide.contains(&id) || parent_element(doc, id).is_some_and(|p| wide.contains(&p)) {
                continue;
            }
            offenders.push(selector_of(doc, id));
            if offenders.len() >= 3 {
                break;
            }
        }
    }
    OverflowSample {
        width,
        scroll_width,
        offenders,
    }
}

const LABELABLE: [&str; 7] = [
    "input", "select", "textarea", "button", "meter", "output", "progress",
];
const DISABLEABLE: [&str; 7] = [
    "button", "input", "select", "textarea", "optgroup", "option", "fieldset",
];

/// The `<label>` elements whose labelled control is `el` (`el.labels`).
pub(crate) fn labels_of(doc: &BaseDocument, el: NodeId) -> Vec<NodeId> {
    let Some(name) = tag(doc, el) else {
        return Vec::new();
    };
    if !LABELABLE.contains(&name.as_str()) {
        return Vec::new();
    }
    let id = attr(doc, el, "id").filter(|s| !s.is_empty());
    let labels = doc
        .query_selector_all("label")
        .map(|v| v.to_vec())
        .unwrap_or_default();
    labels
        .into_iter()
        .filter(|&label| match attr(doc, label, "for") {
            Some(f) => id.as_deref() == Some(f.as_str()),
            None => {
                descendants(doc, label).into_iter().find(|d| {
                    tag(doc, *d).is_some_and(|t| LABELABLE.contains(&t.as_str()))
                        && !(tag(doc, *d).as_deref() == Some("input")
                            && attr(doc, *d, "type")
                                .is_some_and(|t| t.eq_ignore_ascii_case("hidden")))
                }) == Some(el)
            }
        })
        .collect()
}

/// `measureTapTargets`: every visible, enabled interactive element and its hit area.
pub(crate) fn targets(doc: &BaseDocument, selector: &str) -> Vec<TargetSample> {
    let mut out = Vec::new();
    let nodes = doc
        .query_selector_all(selector)
        .map(|v| v.to_vec())
        .unwrap_or_default();
    for el in nodes {
        let Some(r) = visible_rect(doc, el) else {
            continue;
        };
        let name = tag(doc, el).unwrap_or_default();
        if DISABLEABLE.contains(&name.as_str()) && attr(doc, el, "disabled").is_some() {
            continue;
        }
        let text_of = |id: NodeId| {
            doc.get_node(id)
                .map(|n| n.text_content())
                .unwrap_or_default()
        };
        let parent_text = parent_element(doc, el)
            .map(|p| js_len(&clean(&text_of(p))))
            .unwrap_or(0);
        let own_text = js_len(&clean(&text_of(el)));
        let (mut width, mut height) = (r.w, r.h);
        for label in labels_of(doc, el) {
            if let Some(lr) = rect(doc, label) {
                width = width.max(lr.w);
                height = height.max(lr.h);
            }
        }
        out.push(TargetSample {
            selector: selector_of(doc, el),
            width: (width * 10.0).round() / 10.0,
            height: (height * 10.0).round() / 10.0,
            inline: doc.resolved_style_value(el, "display") == "inline" && parent_text > own_text,
        });
    }
    out
}

// ── fluid sizes ─────────────────────────────────────────────────────────────

const KIND_FONT: u8 = 1;
const KIND_PADDING: u8 = 2;
const KIND_MARGIN: u8 = 4;
const KIND_GAP: u8 = 8;

fn kind_of(prop: &str) -> u8 {
    if prop == "font-size" {
        KIND_FONT
    } else if prop.starts_with("padding") {
        KIND_PADDING
    } else if prop.starts_with("margin") {
        KIND_MARGIN
    } else if prop.ends_with("gap") {
        KIND_GAP
    } else {
        0
    }
}

fn word(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'_'
}

/// `var\(\s*(--[\w-]+)[^)]*\)` replaced by what `lookup` gives for the name.
fn replace_vars(value: &str, lookup: &dyn Fn(&str) -> String) -> String {
    let mut out = String::new();
    let mut rest = value;
    while let Some(i) = rest.find("var(") {
        out.push_str(&rest[..i]);
        let after = &rest[i + 4..];
        let trimmed = after.trim_start();
        let name_len = trimmed
            .strip_prefix("--")
            .map(|n| n.bytes().take_while(|b| word(*b) || *b == b'-').count())
            .unwrap_or(0);
        match trimmed[2.min(trimmed.len())..].find(')') {
            Some(close) if name_len > 0 && trimmed.starts_with("--") => {
                out.push_str(&lookup(&trimmed[..2 + name_len]));
                rest = &trimmed[2 + close + 1..];
            }
            _ => {
                out.push_str("var(");
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

const FLUID_UNITS: [&str; 12] = [
    "vmin", "vmax", "cqmin", "cqmax", "vw", "vh", "vi", "vb", "cqw", "cqh", "cqi", "cqb",
];

/// `/\b(?:clamp|min|max|calc)\(/` and `/\d(?:s|l|d)?(?:vw|…|cqmax)\b/` both match.
pub(crate) fn fluid_text(v: &str) -> bool {
    let b = v.as_bytes();
    let fn_hit = ["clamp(", "min(", "max(", "calc("]
        .iter()
        .any(|f| v.match_indices(f).any(|(i, _)| i == 0 || !word(b[i - 1])));
    if !fn_hit {
        return false;
    }
    (0..b.len()).any(|i| {
        if !b[i].is_ascii_digit() {
            return false;
        }
        let tail = &v[i + 1..];
        let unit_at = |t: &str| {
            FLUID_UNITS
                .iter()
                .any(|u| t.starts_with(u) && !t.as_bytes().get(u.len()).is_some_and(|c| word(*c)))
        };
        unit_at(tail) || (tail.starts_with(['s', 'l', 'd']) && unit_at(&tail[1..]))
    })
}

struct FluidRule {
    nodes: HashSet<NodeId>,
    kinds: u8,
}

fn fluid_rules(doc: &BaseDocument) -> Vec<FluidRule> {
    let root = root(doc);
    let lookup = |name: &str| {
        root.map(|r| custom_property(doc, r, name))
            .unwrap_or_default()
    };
    let is_fluid = |value: &str| {
        let mut v = value.to_owned();
        for _ in 0..3 {
            v = replace_vars(&v, &lookup);
        }
        fluid_text(&v)
    };
    fn walk(
        doc: &BaseDocument,
        owner: NodeId,
        path: &mut Vec<usize>,
        parent: &str,
        is_fluid: &dyn Fn(&str) -> bool,
        out: &mut Vec<FluidRule>,
    ) {
        let Some(count) = doc.stylesheet_rule_count(owner, path) else {
            return;
        };
        for i in 0..count {
            path.push(i);
            if let Some(info) = doc.stylesheet_rule_info(owner, path) {
                let mut next = parent.to_owned();
                if info.interface == "CSSStyleRule" {
                    let own = info
                        .attributes
                        .iter()
                        .find(|(k, _)| *k == "selectorText")
                        .map(|(_, v)| v.clone())
                        .unwrap_or_default();
                    next = if parent.is_empty() {
                        own
                    } else {
                        own.split(',')
                            .map(|part| {
                                if part.contains('&') {
                                    part.replace('&', &format!(":is({parent})"))
                                } else {
                                    format!(":is({parent}) {}", part.trim())
                                }
                            })
                            .collect::<Vec<_>>()
                            .join(",")
                    };
                    let mut kinds = 0;
                    for prop in doc
                        .stylesheet_rule_style_property_names(owner, path)
                        .unwrap_or_default()
                    {
                        let kind = kind_of(&prop);
                        if kind != 0
                            && let Some((value, _)) =
                                doc.stylesheet_rule_style_get_property(owner, path, &prop)
                            && is_fluid(&value)
                        {
                            kinds |= kind;
                        }
                    }
                    if kinds != 0 {
                        let nodes = doc
                            .query_selector_all(&next)
                            .map(|v| v.into_iter().collect())
                            .unwrap_or_default();
                        out.push(FluidRule { nodes, kinds });
                    }
                }
                if info.has_child_rules {
                    walk(doc, owner, path, &next, is_fluid, out);
                }
            }
            path.pop();
        }
    }
    let mut out = Vec::new();
    let owners: Vec<NodeId> = doc.stylesheet_owner_nodes().collect();
    for owner in owners {
        walk(doc, owner, &mut Vec::new(), "", &is_fluid, &mut out);
    }
    // The element's own `style` attribute.
    let inline: Vec<(NodeId, u8)> = body(doc)
        .map(|b| descendants(doc, b))
        .unwrap_or_default()
        .into_iter()
        .filter_map(|id| {
            let style = attr(doc, id, "style")?;
            let kinds = INLINE_PROPS.iter().fold(0, |k, prop| {
                if is_fluid(&doc.style_attr_get_property(&style, prop)) {
                    k | kind_of(prop)
                } else {
                    k
                }
            });
            (kinds != 0).then_some((id, kinds))
        })
        .collect();
    for (id, kinds) in inline {
        out.push(FluidRule {
            nodes: HashSet::from([id]),
            kinds,
        });
    }
    out
}

const INLINE_PROPS: [&str; 19] = [
    "font-size",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "padding-block-start",
    "padding-block-end",
    "padding-inline-start",
    "padding-inline-end",
    "margin-top",
    "margin-right",
    "margin-bottom",
    "margin-left",
    "margin-block-start",
    "margin-block-end",
    "margin-inline-start",
    "margin-inline-end",
    "row-gap",
    "column-gap",
];

// ── elements ────────────────────────────────────────────────────────────────

/// `result.elements`: every visible element under `<body>`, up to `max`, plus whether the
/// page had more. Line metrics need a `0` measured in each text block's font; that is a
/// second, probe-based pass.
pub(crate) fn elements(doc: &mut BaseDocument, max: usize) -> (Vec<ElementSample>, bool) {
    let Some(body) = body(doc) else {
        return (Vec::new(), false);
    };
    let fluid = fluid_rules(doc);
    let mut out: Vec<ElementSample> = Vec::new();
    let mut truncated = false;
    // (index into out, node, column width, inner height, line height)
    let mut blocks: Vec<(usize, NodeId, f64, f64, f64)> = Vec::new();

    for el in descendants(doc, body) {
        let Some(node) = doc.get_node(el) else {
            continue;
        };
        let Some(data) = node.element_data() else {
            continue;
        };
        let name = data.name.local.to_string();
        if SKIP.contains(&name.as_str()) || (data.name.ns == ns!(svg) && name != "svg") {
            continue;
        }
        let Some(r) = visible_rect(doc, el) else {
            continue;
        };
        if out.len() >= max {
            truncated = true;
            break;
        }
        let Some(s) = styles(doc, el) else { continue };
        let cs = |p: &str| doc.resolved_style_value(el, p);

        let own_text: Vec<String> = node
            .children
            .iter()
            .filter_map(|c| doc.get_node(*c)?.text_data().map(|t| t.content.clone()))
            .collect();
        let text = js_len(&clean(&own_text.join(" ")));
        let font_size = px(&cs("font-size"));

        let kinds = fluid
            .iter()
            .filter(|r| r.nodes.contains(&el))
            .fold(0, |k, r| k | r.kinds);
        let mut spacing: Vec<(SpacingKind, f64)> = Vec::new();
        let mut add = |kind: SpacingKind, flag: u8, value: String, auto: bool| {
            if auto || kinds & flag != 0 {
                return;
            }
            let v = round2(px(&value));
            if v > 0.0 && !spacing.iter().any(|(k, p)| *k == kind && *p == v) {
                spacing.push((kind, v));
            }
        };
        for p in [
            "padding-top",
            "padding-right",
            "padding-bottom",
            "padding-left",
        ] {
            add(SpacingKind::Padding, KIND_PADDING, cs(p), false);
        }
        let m = s.get_margin();
        add(
            SpacingKind::Margin,
            KIND_MARGIN,
            cs("margin-top"),
            m.margin_top.is_auto(),
        );
        add(
            SpacingKind::Margin,
            KIND_MARGIN,
            cs("margin-bottom"),
            m.margin_bottom.is_auto(),
        );
        add(
            SpacingKind::Margin,
            KIND_MARGIN,
            cs("margin-left"),
            m.margin_left.is_auto(),
        );
        add(
            SpacingKind::Margin,
            KIND_MARGIN,
            cs("margin-right"),
            m.margin_right.is_auto(),
        );
        let display = cs("display");
        if display.contains("flex") || display.contains("grid") {
            add(SpacingKind::Gap, KIND_GAP, cs("row-gap"), false);
            add(SpacingKind::Gap, KIND_GAP, cs("column-gap"), false);
        }

        let corners = [
            cs("border-top-left-radius"),
            cs("border-top-right-radius"),
            cs("border-bottom-right-radius"),
            cs("border-bottom-left-radius"),
        ];
        let mut radius = if corners.iter().any(|c| c.contains('%')) {
            0.0
        } else {
            corners
                .iter()
                .map(|c| px(c))
                .fold(f64::NEG_INFINITY, f64::max)
        };
        if radius >= r.w.min(r.h) / 2.0 - 0.5 {
            radius = 0.0; // a pill or a circle
        }

        let own = background_color(&s);
        let (mut color, mut solid_color, mut bg) = (None, false, None);
        if text > 0 {
            bg = background_of(doc, el);
            let c = rgba(&s.clone_color());
            solid_color = c[3] >= 1.0;
            color = Some(over(c, bg.unwrap_or(WHITE)));
        }

        if text > 0 && BLOCK_TEXT.contains(&name.as_str()) {
            let (pl, pr, pt, pb) = (
                px(&cs("padding-left")),
                px(&cs("padding-right")),
                px(&cs("padding-top")),
                px(&cs("padding-bottom")),
            );
            let lh = cs("line-height");
            let line_height = if lh.ends_with("px") {
                px(&lh)
            } else {
                parse_float(&lh).map_or(0.0, |n| n * font_size)
            };
            let line_height = if line_height > 0.0 {
                line_height
            } else {
                font_size * 1.2
            };
            blocks.push((out.len(), el, r.w - pl - pr, r.h - pt - pb, line_height));
        }

        out.push(ElementSample {
            selector: selector_of(doc, el),
            tag: name,
            text,
            font_size: round2(font_size),
            fluid_font: kinds & KIND_FONT != 0,
            bold: parse_float(&cs("font-weight")).is_some_and(|w| w.trunc() >= 700.0),
            color,
            solid_color,
            bg,
            own_bg: (own[3] >= 1.0).then(|| opaque(own)),
            spacing,
            radius: round2(radius),
            line_ch: 0.0,
            lines: 0.0,
            uppercase: cs("text-transform") == "uppercase",
        });
    }

    // `ctx.measureText('0')` in the element's font: ten zeros in an inline probe.
    const ZEROS: usize = 10;
    let style = "position:absolute;visibility:hidden;white-space:pre;letter-spacing:normal;\
                 word-spacing:normal;text-transform:none;padding:0;border:0;margin:0";
    let probes: Vec<NodeId> = blocks
        .iter()
        .map(|b| add_probe(doc, b.1, style, Some(&"0".repeat(ZEROS))))
        .collect();
    doc.resolve(0.0);
    for (b, probe) in blocks.iter().zip(&probes) {
        let ch = rect(doc, *probe).map_or(0.0, |r| r.w / ZEROS as f64);
        if let Some(e) = out.get_mut(b.0) {
            if ch > 0.0 {
                e.line_ch = (b.2 / ch).round();
            }
            e.lines = (b.3 / b.4).round();
        }
    }
    drop_probes(doc, &probes);
    (out, truncated)
}

pub(crate) fn headings(doc: &BaseDocument) -> Vec<HeadingSample> {
    let nodes = doc
        .query_selector_all("h1,h2,h3,h4,h5,h6,[role=\"heading\"]")
        .map(|v| v.to_vec())
        .unwrap_or_default();
    let mut out = Vec::new();
    for el in nodes {
        if visible_rect(doc, el).is_none() {
            continue;
        }
        let name = tag(doc, el).unwrap_or_default();
        let native = match name.as_bytes() {
            [b'h', d @ b'1'..=b'6'] => i64::from(d - b'0'),
            _ => 2,
        };
        let aria = attr(doc, el, "aria-level")
            .and_then(|a| parse_float(&a))
            .filter(|n| n.is_finite())
            .map(|n| n.trunc() as i64);
        out.push(HeadingSample {
            level: aria.unwrap_or(native),
            selector: selector_of(doc, el),
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_float_matches_js() {
        assert_eq!(parse_float("13px"), Some(13.0));
        assert_eq!(parse_float(" -1.5e2rem"), Some(-150.0));
        assert_eq!(parse_float(".5"), Some(0.5));
        assert_eq!(parse_float("normal"), None);
    }

    #[test]
    fn fluid_detection() {
        assert!(fluid_text("clamp(1.25rem, 1rem + 1.25vw, 1.5rem)"));
        assert!(fluid_text("calc(1rem + 2dvw)"));
        assert!(!fluid_text("calc(1rem + 2px)"));
        assert!(!fluid_text("1vw"));
        assert!(!fluid_text("clamp(1rem, 2vwx, 3rem)"));
    }

    #[test]
    fn vars_are_replaced() {
        let lookup = |n: &str| {
            if n == "--a" {
                "clamp(1px, 2vw, 3px)".into()
            } else {
                String::new()
            }
        };
        assert_eq!(
            replace_vars("x var(--a, 1px) y", &lookup),
            "x clamp(1px, 2vw, 3px) y"
        );
        assert_eq!(replace_vars("var(nope)", &lookup), "var(nope)");
    }

    #[test]
    fn escapes_like_css_escape() {
        assert_eq!(css_escape("1a"), "\\31 a");
        assert_eq!(css_escape("a.b"), "a\\.b");
        assert_eq!(css_escape("-"), "\\-");
    }
}
