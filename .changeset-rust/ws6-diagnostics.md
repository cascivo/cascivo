---
'cascivo-html': minor
'cascivo-html-cli': minor
---

Parse errors now print the source line with a caret (`Diagnostic::render`); the tab-indent error names tabs; a table-like node with indented children reports one error instead of a cascade; unknown components without a suggestion point to `cascivo-html guide`. The missing-command usage text lists every subcommand.
