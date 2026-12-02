---
'@cascivo/react': patch
'@cascivo/ai': patch
'@cascivo/elements': patch
---

`SkipNavLink` and the `ShellHeader` menu button are at least 44px on a coarse pointer
(`--cascivo-target-min-coarse`). They were 35px and 40px, under the WCAG 2.2 target size.
`cascivo design init` takes `--composition`, and `design plan` says its slots fix content order,
not layout.
