---
'@cascivo/core': minor
'@cascivo/i18n': minor
'@cascivo/react': minor
---

New `isDev()` and `devWarn(message)` in `@cascivo/core` (and `@cascivo/core/pure`): the guard
reads `process.env.NODE_ENV` literally, so webpack 5 and esbuild fold it like Vite does and
production bundles no longer ship the dev warnings of `Field`, `DataTable`, `CodeSnippet` and
`ThemeProvider`. `@cascivo/i18n` warns once per unknown key in `translateKey()` and once when
`t()` receives an undefined message (a version-skewed install), in development only.

`DataTable` dev-warns above 1000 rows with neither `pagination` nor `virtualized`; its
virtualized `aria-rowindex`/`aria-rowcount` now count the header rows; `labels.selectRow`
also takes `(row) => string` to name each row checkbox. Body-row checkboxes no longer
animate, which halves select-all on large tables.

`Combobox` and `MultiSelect` render their options only while open (5k options: 20k DOM nodes
and a 191ms mount while closed); the listbox stays mounted as the `aria-controls` target.
`Combobox` now scrolls the listbox instead of the popup, which clears axe
`scrollable-region-focusable`.

`CommandMenu` scores and sorts only when the query changes, not on every ArrowDown.
`formatDate(value, options, locale?)` takes an explicit locale (cached per locale and
options); `Calendar` and `DateRangePicker` use it instead of their own formatter caches.
