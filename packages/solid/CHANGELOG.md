# @cascivo/solid

## 0.2.3

### Patch Changes

- bb9a80e: Dependencies moved to their latest stable versions (ESLint 10.17, typescript-eslint 8.76, signals-core 1.15 and in-range updates).

## 0.2.2

### Patch Changes

- Updated dependencies [6f709df]
  - @cascivo/css@0.3.0

## 0.2.1

### Patch Changes

- 8afc626: Docs: the `@cascivo/elements` README and description now list all 14 elements (generated from the manifest), and the `@cascivo/solid` README states which contract units its wrappers cover.
- Updated dependencies [8afc626]
  - @cascivo/css@0.2.1

## 0.2.0

### Minor Changes

- ecd08b1: Night theme and alerts. New `night` theme (`data-theme="night"`, `data-dim` 100 to 40) for dark-adapted control rooms, with a `BrightnessControl` and `<cv-theme>` range support, plus the alert components (`AlertList`, `AlertCounter`). Tokens, the `cv-*` contract, the token catalog used by the ESLint plugin, email theme output and the MCP context pick up the new theme and components.

### Patch Changes

- Updated dependencies [ecd08b1]
  - @cascivo/css@0.2.0

## 0.1.0

### Minor Changes

- 925f758: New packages for the no-React stack. `@cascivo/elements`: light-DOM custom elements (`cv-menu`, `cv-tabs`, `cv-form`, `cv-combobox`, `cv-date-picker`, `cv-dialog`, `cv-toaster`, `cv-data-table`, `cv-drawer`, `cv-command-menu`, `cv-theme`, `cv-tooltip`, `cv-multi-select`, `cv-tags-input`), the htmx glue, `elements.css` and a Custom Elements Manifest. `@cascivo/solid`: `defineIsland`, typed `cv-*` components, form/i18n/theme/signal helpers, `cv-*` JSX typings, a Vite preset and an island test helper.

### Patch Changes

- Updated dependencies [eaefb56]
  - @cascivo/css@0.1.0
