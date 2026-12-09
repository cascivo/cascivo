# @cascivo/elements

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
