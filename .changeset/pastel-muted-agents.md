---
'@cascivo/themes': patch
'@cascivo/tokens': patch
'@cascivo/email': patch
'@cascivo/design': patch
'cascivo': patch
---

Pastel theme: muted text is a touch darker (oklch L 0.535 → 0.52) so it clears WCAG AA on tinted alert rows. `cascivo create --example agent` scaffolds `agents ^0.35.0` and `@cloudflare/ai-chat ^0.12.4` (ai-chat 0.12.4 needs agents ≥0.35).
