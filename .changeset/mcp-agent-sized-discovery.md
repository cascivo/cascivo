---
'@cascivo/mcp': minor
---

`list_components` and `search_components` return slim rows (`name, category, type, description, aliases`) by default; pass `verbose: true` for the full manifests. The old default was unusable (`list_components {}` returned about 1.2 MB, ~316k tokens); it is now under 60 KB. Search ranks name > alias > tag > description on word boundaries. The `category` filter accepts every registry category, including `layout`. A `get_component` miss lists the nearest names. `get_tokens` and `get_variant_matrix` accept `summary: true` for a group index (defaults unchanged). `select_component` weights names, aliases and tags and uses `whenNotToUse` only as a tiebreak. Extra registries are read from `CASCIVO_REGISTRIES`, falling back to `CASCADE_REGISTRIES`.
