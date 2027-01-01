# @cascivo/elements

## 0.3.3

### Patch Changes

- 75409ba: `--cascivo-font-math` sets the font of formulas, `math` (the browser's own) by default. `Prose` sets `<math>` in it, at the weight of the text around it.

## 0.3.2

### Patch Changes

- 98e1d78: Add an Agent Skills metadata and progressive-disclosure gate, derive theme lists and counts from the canonical 15-theme set, and use the shared development warning in CodeSnippet. Make charts tests build their workspace dependencies and align synthetic pointer-capture stubs with jsdom 31 so the core and component drag suites run reliably.

## 0.3.1

### Patch Changes

- bb9a80e: Dependencies moved to their latest stable versions (ESLint 10.17, typescript-eslint 8.76, signals-core 1.15 and in-range updates).

## 0.3.0

### Minor Changes

- 6f709df: Graphite theme (#377). New `graphite` and `graphite-dark` themes (`data-theme="graphite"` /
  `"graphite-dark"`): graphite surfaces, Inter, pill controls, a working-blue accent, neutral
  ink primary, and one lime spark. The spark is a new semantic token every theme defines,
  `--cascivo-color-spark` (plus `-fg` and `-edge`), equal to the accent outside graphite. It is
  read only by the new `Status status="new"` unread dot and the new `accent` variant of
  `Button` and `IconButton`. Both also gain a `glass` variant for floating chrome. The CLI and
  MCP theme lists accept the two new names.

## 0.2.1

### Patch Changes

- 8afc626: Regenerated from the sprint's component changes: the `cv-*` contract knows Modal's `onOpenChange` header and close slots and the Alert `info` variant; `cascivo design` plans see the updated registry; elements compile the new component exports.
- 8afc626: Docs: the `@cascivo/elements` README and description now list all 14 elements (generated from the manifest), and the `@cascivo/solid` README states which contract units its wrappers cover.

## 0.2.0

### Minor Changes

- ecd08b1: Night theme and alerts. New `night` theme (`data-theme="night"`, `data-dim` 100 to 40) for dark-adapted control rooms, with a `BrightnessControl` and `<cv-theme>` range support, plus the alert components (`AlertList`, `AlertCounter`). Tokens, the `cv-*` contract, the token catalog used by the ESLint plugin, email theme output and the MCP context pick up the new theme and components.

## 0.1.1

### Patch Changes

- b6ee70b: `SkipNavLink` and the `ShellHeader` menu button are at least 44px on a coarse pointer
  (`--cascivo-target-min-coarse`). They were 35px and 40px, under the WCAG 2.2 target size.
  `cascivo design init` takes `--composition`, and `design plan` says its slots fix content order,
  not layout.
- f6d8cc6: The `CodeSnippet` copy button is at least 44px on a coarse pointer (it was 28px).
  `cascivo design check` no longer reports an uppercase label or caption as running text under
  `hierarchy/body-text`.

## 0.1.0

### Minor Changes

- 925f758: New packages for the no-React stack. `@cascivo/elements`: light-DOM custom elements (`cv-menu`, `cv-tabs`, `cv-form`, `cv-combobox`, `cv-date-picker`, `cv-dialog`, `cv-toaster`, `cv-data-table`, `cv-drawer`, `cv-command-menu`, `cv-theme`, `cv-tooltip`, `cv-multi-select`, `cv-tags-input`), the htmx glue, `elements.css` and a Custom Elements Manifest. `@cascivo/solid`: `defineIsland`, typed `cv-*` components, form/i18n/theme/signal helpers, `cv-*` JSX typings, a Vite preset and an island test helper.
