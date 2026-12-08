---
'@cascivo/core': minor
'@cascivo/i18n': patch
'@cascivo/react': patch
---

New `isDev()` and `devWarn(message)` in `@cascivo/core` (and `@cascivo/core/pure`): the guard
reads `process.env.NODE_ENV` literally, so webpack 5 and esbuild fold it like Vite does and
production bundles no longer ship the dev warnings of `Field`, `DataTable`, `CodeSnippet` and
`ThemeProvider`. `@cascivo/i18n` warns once per unknown key in `translateKey()` and once when
`t()` receives an undefined message (a version-skewed install), in development only.
