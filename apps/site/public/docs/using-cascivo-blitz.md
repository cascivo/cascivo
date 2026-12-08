<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/using-cascivo-blitz.md
  registry v1.13.0 · generated 2026-12-06
-->

# Native windows with cascivo-blitz

`cascivo-blitz` shows a `.cv` file in a native window. It uses the Blitz engine (Stylo, Taffy,
Vello). It needs no browser and no Dioxus. The `.cv` format is the same as in
[USING-CASCIVO-HTML.md](/docs/using-cascivo-html.md).

## When to use it

| You want                   | Use                                                                |
| -------------------------- | ------------------------------------------------------------------ |
| A static HTML file         | `cascivo-html`                                                     |
| A native window from `.cv` | `cascivo-blitz`                                                    |
| A terminal UI              | `cascivo-tui` ([USING-CASCIVO-TUI.md](/docs/using-cascivo-tui.md)) |

## Install

Not on crates.io yet. It ships once Blitz 0.3 is stable. Until then, use a git dependency:

```sh
cargo add cascivo-blitz --git https://github.com/cascivo/cascivo                          # window + GPU renderer
cargo add cascivo-blitz --git https://github.com/cascivo/cascivo --no-default-features    # headless
```

Rust 1.91 or newer. Blitz is pinned to a beta (`=0.3.0-beta.6`); see the crate README for which release targets which Blitz.

## Open a window

```rust
use cascivo_blitz::{launch_cv, Options};

fn main() -> Result<(), cascivo_blitz::Error> {
    launch_cv("h1 \"Hello\"\nbutton \"Go\" primary\n", Options::default())
}
```

`Options`: `theme` (`None` follows the file; `Some("dark")` forces a theme), `color_scheme`
(`@media (prefers-color-scheme)`, `light-dark()`), `viewport` (headless size), `html`
(`cascivo_html::Options`, for assets and brand files; `target` defaults to `Target::Blitz`), `lint`
(collect compatibility warnings).

## Test computed styles

```rust
let mut doc = cascivo_blitz::document_from_cv(src, &Options::default())?;
doc.resolve(0.0);
let button = doc.query_selector("button").unwrap().unwrap();
let bg = doc.resolved_style_value(button, "background-color");
```

This runs with no window and no GPU.

## Make it interactive

`App` adds Rust event handlers, signal bindings and native behaviours. There is no Dioxus and no
virtual DOM: a handler changes the DOM through Blitz's `DocumentMutator`.

```rust
use cascivo_blitz::{App, Event, Options, Signal};

fn main() -> Result<(), cascivo_blitz::Error> {
    let count = Signal::new(0);
    let (inc, shown) = (count.clone(), count.clone());
    App::from_cv("text \"0\"\nbutton \"+\" primary\n", Options::default())
        .on("button", Event::Click, move |_| inc.update(|n| *n += 1))
        .bind_text("p", move || shown.get().to_string())
        .launch()
}
```

Run `cargo run -p cascivo-blitz --example interactive` for a longer one.

### Handlers

`on(selector, event, handler)` runs `handler` when the event reaches a node that matches the
selector, on the node or a descendant. Events bubble. Events: `Click`, `DoubleClick`, `Input`,
`KeyDown`, `KeyUp`, `Focus`, `Blur`.

`.cv` has no `id` prop. Select by tag, by `[data-…]`, or by the component class that cascivo-html
writes (`.cv-card-card`, `.cv-data-table-table`). For your own markup use `App::from_html`.

The handler gets a `Ctx`:

| Call                                              | Does                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------- |
| `set_text(sel, text)`, `text(sel)`                | replace or read text                                                |
| `set_attr`, `remove_attr`, `attr`                 | attributes                                                          |
| `set_class(sel, class, on)`, `toggle_class`       | classes                                                             |
| `select_value(sel)`                               | chosen value of a `<select>`                                        |
| `open_dialog(sel)`, `close_dialog(sel)`           | dialogs                                                             |
| `target()`, `current()`, `key()`, `input_value()` | the event                                                           |
| `prevent_default()`, `stop_propagation()`         | control the event                                                   |
| `dom()`                                           | node-level `Dom`: `query`, `closest`, `attr`, `set_attr`, `text`, … |

### Signals and bindings

`Signal<T>` holds a value. `computed(|| …)` derives one. `effect(|| …)` re-runs when a signal it
read changes. `batch(|| …)` groups writes so effects run once. They are single-thread and have no
macro.

`bind_text(sel, f)`, `bind_attr(sel, name, f)` and `bind_class(sel, class, f)` keep the DOM equal
to `f()`. `f` reads signals, and the DOM follows when they change. The DOM is patched after each
event.

### Native behaviours

Blitz runs no scripts and has no `<select>` or `<dialog>`. cascivo-blitz replaces them. They run
before your handlers, so a handler on a table sees it already sorted. All are on by default.

| Behaviour  | Acts on                                                                                                                                                                    | Keyboard                                |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| table sort | `table[data-sortable] th[aria-sort]` (`table … sort`). Numbers sort as numbers. Sets `aria-sort`, `data-parity`                                                            | Enter or Space on the header button     |
| tabs       | radio tabs from `tabs` (Blitz already switches them on click). ARIA tabs: `[role=tab]` with `aria-controls`, `[role=tabpanel]`; sets `aria-selected`, `tabindex`, `hidden` | Arrows, Home, End                       |
| details    | `details[name]` closes the others in its group; `data-state` and `aria-expanded` follow `open`                                                                             | Enter, Space                            |
| dialog     | `<dialog>` shows with `open`. `[data-dialog-open=id]`, `[data-dialog-toggle=id]`, `[data-dialog-close]`. Focus moves in, and returns to the opener                         | Escape closes; Tab stays inside         |
| select     | `<select>` is hidden and a combobox button plus listbox take its place. The `<select>` keeps the value (`selected` on its `option`)                                        | Arrows, Home, End, Enter, Space, Escape |

Blitz turns no key press into a click. cascivo-blitz sends a click for Enter or Space on a focused
button, summary, `role=button|tab`, checkbox or radio. Blitz also drops focus after a click on a
plain button; cascivo-blitz gives it back.

Turn one off: `.behaviors(Behaviors { select: false, ..Behaviors::all() })`.

### Compatibility warnings

`Options` renders with `Target::Blitz`, which rewrites CSS and SVG for the engine. With
`Options::lint` (default on), `App::launch` prints the `cascivo_html::lint` warnings for the `.cv`
(`InteractiveDocument::warnings` returns them). Warnings that the crate already fixes are dropped:
table sort and `:has()`.

### Test without a window

```rust
let mut doc = App::from_cv(src, Options::default()).on(…).build()?;
doc.click("button");                       // synthetic click
doc.focus("th button");
doc.press(cascivo_blitz::Key::Named(cascivo_blitz::NamedKey::Enter));
assert_eq!(doc.text("p").as_deref(), Some("1"));
```

`click`, `pointer_click` (real pointer events through hit testing), `press`, `focus` and `input`
all run the handlers and behaviours. `doc.resolve(0.0)` and `resolved_style_value` check styles.

## Screenshot

`screenshot` (on by default; `--no-default-features --features screenshot` works without a window)
renders a document to PNG bytes with Blitz's own painter on the CPU: no window, no GPU, no browser.

```rust
use cascivo_blitz::{Options, ShotOptions, screenshot_cv};

let png = screenshot_cv(src, &Options::default(), &ShotOptions::default())?;
std::fs::write("out.png", png)?;
```

`ShotOptions`: `width` (CSS px, 1280), `height` (800), `full_page` (render the full scroll
height; `height` is then the minimum) and `scale` (1.0; the PNG is `width * scale` by
`height * scale` pixels, at most 65535 on a side). `InteractiveDocument::screenshot(&mut self,
&ShotOptions)` does the same for a document you built with `App`. `Options.theme` and
`Options.color_scheme` apply; the viewport size comes from `ShotOptions`.

Output is deterministic for one machine. Text uses the system fonts, so glyph shapes, and the
bytes, differ across machines with different fonts installed; compare screenshots from one
environment (pin its fonts in CI). Try it: `cargo run -p cascivo-blitz --example screenshot [file.cv] [out.png]`.

## Audit a page without a browser

`cascivo design check` drives Chromium. The `audit` module runs the same rules on a Blitz document:
Stylo computed styles and Taffy layout, no browser, no Node.

```rust
use cascivo_blitz::{AuditOptions, Options, audit_cv};

let report = audit_cv(src, &Options::default(), &AuditOptions::default())?;
println!("{}", report.to_json()); // the JSON `cascivo design check --json` writes, plus `skipped`
let phone = audit_cv(src, &Options::default(), &AuditOptions::mobile())?; // 320/360/390/414
```

`InteractiveDocument::audit(&opts)` audits an app in its current state; `audit::audit_html` audits
any HTML. `AuditOptions { widths, desktop_width, design }`: `widths` (default `[1280]`) must fit
without sideways scroll. A phone width (at most 414) also measures targets at 390px with
`@media (pointer: coarse)` matching, held to 44px; otherwise targets are held to 24px (WCAG 2.5.8).
`design` is the text of a `DESIGN.md`: its front-matter tokens count as on-scale, as in the TS check.

Rule ids, thresholds, weights and scoring are those of `@cascivo/design`. Both read
`packages/design/src/check/spec.json`; change numbers there. `tests/audit.rs` holds the native
audit to the TS report on `tests/audit/fixture.html` (`tests/audit/generate.ts` rewrites it).

Gaps against the TS check:

- axe-core needs a JavaScript DOM. A native subset runs as `a11y/<id>` with axe's ids and help
  text: `button-name`, `link-name`, `image-alt`, `input-image-alt`, `input-button-name`, `label`,
  `select-name`, `html-has-lang`, `html-lang-valid`, `document-title`. Every other axe WCAG rule is
  listed in `Report::skipped` (ARIA validity, `target-size`, lists, tables, frames, media). Heading
  order is `hierarchy/heading-order`, as in the TS check; axe's `heading-order` is not a WCAG rule.
- Fonts are the system fonts Blitz finds, so `ch` line lengths can differ by a character or two.
- `ex`/`ch`-sized boxes use default font metrics during the 390px touch pass.

## Command line

The `cli` feature builds a `cascivo-blitz` binary: the design tools, no Rust code to write.

```sh
cargo install --git https://github.com/cascivo/cascivo cascivo-blitz --features cli
cascivo-blitz design check app.cv [--design DESIGN.md] [--mobile] [--width N]... [--theme T] [--scheme dark] [--max N] [--json]
cascivo-blitz design see app.cv [--width 1280] [--height 800] [--full-page] [--scale 1] [-o see.png]
```

Both take a `.cv` or `.html` file. `check` prints what `cascivo design check` prints (a score
line, then one line per finding with its fix); `--json` prints the full report. `--design` defaults
to `./DESIGN.md` when it exists. Without `--mobile` or `--width` it measures at 1280px only, so a
desktop app is not held to phone rules. Exit: 0 clean, 1 any error-level finding or a document
that does not build, 2 usage or I/O error. `see` writes a PNG (`see.png` by default) and prints
landmarks, headings and interactive elements with their boxes. Files are only read; the one write
is the `-o` path.

The binary sees the first render. To audit a state (dialog open, another tab), drive an
`InteractiveDocument` in a Rust test and call `.audit()` or `.screenshot()`.

A `.cv` file without `@title` gets the text of its first heading as `<title>` (Blitz target only),
so `a11y/document-title` does not fire on every page.

## What does not work yet

- Dialogs have no `::backdrop` in Blitz. A large `box-shadow` stands in for it, and the page behind
  is not `inert`. Tab stays inside the dialog, but a screen reader can still reach the page.
- `<select multiple>` is left as it is.
- Signals are single-thread. A change made outside an event shows after the next event or `poll`.
- Blitz gaps that `Target::Blitz` lowers in CSS (`@container`, `:focus-visible`, SVG `fill` and
  `stroke`) follow the window, not the parent box. See [USING-CASCIVO-HTML.md](/docs/using-cascivo-html.md).
- No other scripts run. cascivo-html inline JS other than table sort has no effect.

## Links

- Crate: [crates/cascivo-blitz](https://github.com/cascivo/cascivo/tree/main/crates/cascivo-blitz)
- Blitz: <https://github.com/DioxusLabs/blitz>
