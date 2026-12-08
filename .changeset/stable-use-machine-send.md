---
'@cascivo/core': patch
---

`useMachine` now returns a referentially stable `send`, so it is safe in effect dependency lists and memoised children.
