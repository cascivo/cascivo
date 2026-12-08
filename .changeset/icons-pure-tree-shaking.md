---
'@cascivo/icons': patch
---

One icon now costs one icon. Every `createIcon(...)` call is marked `/* @__PURE__ */`, so
`import { Check } from '@cascivo/icons'` bundles to about 0.4 KB gzip instead of the whole
set (37 KB). The `@cascivo/icons/icons/<Name>` subpath entries define their icon inline and
no longer import a shared chunk of every icon (3.1 KB → 0.45 KB gzip).
