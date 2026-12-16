# @cascivo/css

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

## 0.2.0

### Minor Changes

- ecd08b1: Night theme and alerts. New `night` theme (`data-theme="night"`, `data-dim` 100 to 40) for dark-adapted control rooms, with a `BrightnessControl` and `<cv-theme>` range support, plus the alert components (`AlertList`, `AlertCounter`). Tokens, the `cv-*` contract, the token catalog used by the ESLint plugin, email theme output and the MCP context pick up the new theme and components.

## 0.1.0

### Minor Changes

- eaefb56: New package: cascivo's markup contract as plain CSS. `@cascivo/css/cascivo.css` and `@cascivo/css/<unit>.css` ship every component with unhashed `cv-<unit>-<local>` classes plus a `cv-<unit>` alias on each root; `@cascivo/css` exports the typed `classes` map and the `Contract` types; `@cascivo/css/contract.json` is the versioned contract; `@cascivo/css/vite` exports `cascivoScopedName` for Vite CSS modules.
