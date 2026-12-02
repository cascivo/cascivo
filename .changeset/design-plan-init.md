---
'@cascivo/design': minor
'cascivo': minor
---

`@cascivo/design`: `catalogue()`, `plan()` and `init()` are implemented.

- `catalogue()` lists eleven page archetypes (landing, pricing, dashboard, list, detail, settings,
  auth, onboarding, empty/error/404, article, checkout). Each names its layout, ordered slots with
  the registry components allowed in them, the empty/loading/error states to design, mobile and
  accessibility rules, and anti-patterns, in at most 1 KB.
- `plan(brief, { format })` scores the brief against the catalogue and the registry by keyword
  (BM25, no model) and returns the archetype, its slots, up to eight components with the props
  that matter, and the brief words it could not place. Output is `.cv` text (default) or a
  ViewConfig, under 1.5k tokens, byte-identical for the same brief.
- `init({ theme, force })` writes a `DESIGN.md` in Google's DESIGN.md format with the chosen
  theme's tokens and a list of banned AI tells. It never replaces an existing file without `force`.

`cascivo design init` takes `--theme <name>` and `--force`.
