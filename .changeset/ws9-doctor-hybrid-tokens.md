---
'cascivo': patch
---

`doctor --ci` no longer requires `@cascivo/tokens` as a direct dependency of a hybrid app (a `create` scaffold plus `add`): `@cascivo/themes` brings it, and copied source never imports it. `create → add → doctor --ci` now passes on a fresh scaffold.
