---
'@cascivo/i18n': patch
---

The built-in catalogue now tree-shakes per component. `builtin` is a namespace re-export of
one `@__PURE__` export per component namespace, each registering its own `de` strings, so
an app ships only the namespaces its components read: `Spinner` alone went from 7.9 KB to
1.3 KB gzip, `Button` from 8.2 KB to 1.5 KB, `LineChart` from 21.5 KB to 14.9 KB.
`t(builtin.<component>.<key>)`, `defineCatalog(builtin.<component>, …)` and `de` working
with no opt-in are unchanged. `builtin` is now a module namespace object, so it is read-only
at runtime as its type always said. `translateKey('cascade.<component>.<key>')` resolves only
the namespaces your bundle includes.
