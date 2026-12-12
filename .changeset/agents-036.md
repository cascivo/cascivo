---
'cascivo': patch
---

`cascivo create --example agent` (and the voice example) scaffold `agents@^0.36.0` and `@cloudflare/ai-chat@^0.12.6`. `@cloudflare/ai-chat` 0.12.6 needs `agents` 0.35.2 or later, so the old `^0.35.0` range broke the scaffolded app's build.
