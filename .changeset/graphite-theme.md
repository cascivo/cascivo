---
'@cascivo/themes': minor
'@cascivo/tokens': minor
'@cascivo/react': minor
'@cascivo/css': minor
'@cascivo/eslint-plugin': minor
'@cascivo/mcp': minor
'cascivo': minor
'@cascivo/design': minor
'@cascivo/docs': patch
'@cascivo/docspack': patch
'@cascivo/elements': minor
'@cascivo/email': patch
---

Graphite theme (#377). New `graphite` and `graphite-dark` themes (`data-theme="graphite"` /
`"graphite-dark"`): graphite surfaces, Inter, pill controls, a working-blue accent, neutral
ink primary, and one lime spark. The spark is a new semantic token every theme defines,
`--cascivo-color-spark` (plus `-fg` and `-edge`), equal to the accent outside graphite. It is
read only by the new `Status status="new"` unread dot and the new `accent` variant of
`Button` and `IconButton`. Both also gain a `glass` variant for floating chrome. The CLI and
MCP theme lists accept the two new names.
