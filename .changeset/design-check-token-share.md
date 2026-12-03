---
'@cascivo/design': patch
---

`cascivo design check` scores token adherence by the share of measured values that are off-scale,
per rule, instead of a hit count that reached zero at three. One finding per token rule now lists
every distinct off-scale value with its count (eight in text output, all in `--json`), so one run
shows everything. Computed `auto` margins (centring) and fluid sizes authored with `clamp()`,
`min()`, `max()` or `calc()` over viewport or container units are no longer reported.
