# cascivo-html-cli

## 0.7.1

### Patch Changes

- Released in lockstep with cascivo-html (fixed group).

## 0.7.0

### Minor Changes

- Released in lockstep with cascivo-html (fixed group).

## 0.6.0

### Minor Changes

- Parse errors now print the source line with a caret (`Diagnostic::render`); the tab-indent error names tabs; a table-like node with indented children reports one error instead of a cascade; unknown components without a suggestion point to `cascivo-html guide`. The missing-command usage text lists every subcommand.

### Patch Changes

- Document the public API (`missing_docs` is now a workspace lint), declare an MSRV of 1.88, and build release binaries with thin LTO, one codegen unit and stripped symbols (about 26% smaller).

## 0.5.0

### Minor Changes

- Token stylesheet without `.cv`: `tokens_css(theme, target)` returns only the `--cascivo-*` design tokens as plain CSS (`:root{…}` plus an optional `[data-theme=…]` block; `Err` for an unknown theme; lowered for `Target::Blitz`), and `cascivo-html tokens [--theme T] [--target blitz]` prints it. New `needs_lowering(css)`: when it is `false`, `lower_css(css)` returns the input unchanged. The `--cascivo-*` names are a stable public contract that follows semver.

## 0.4.0

### Minor Changes

- Released in lockstep with cascivo-html (fixed group).

## 0.3.0

### Minor Changes

- Blitz render target: `Options::target` (`Target::{Browser, Blitz}`, default `Browser` with no output change). `Target::Blitz` rewrites `@container` to viewport `@media`, `:focus-visible` to `:focus`, moves SVG CSS (`fill`, `stroke`, `transform`, `var()`, `oklch()`) to presentation attributes and omits inline scripts. New `lint(src, target)` reports components that degrade on Blitz; public `lower_css` and `lower_svg`. CLI: `--target browser|blitz` on `render` and `check` (`check --target blitz` prints warnings).

## 0.2.0

### Minor Changes

- Released in lockstep with cascivo-html (fixed group).

## 0.1.2

### Patch Changes

- Released in lockstep with cascivo-html (fixed group).

## 0.1.1

### Patch Changes

- Released in lockstep with cascivo-html (fixed group).
