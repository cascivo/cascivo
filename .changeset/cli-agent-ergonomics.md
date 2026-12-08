---
'cascivo': minor
---

`cascivo add <name> --dry-run` now previews the bare-name path ("would write …") with no writes, no lock and exit 0. An unknown `add` name exits 1 with "Did you mean: …?". `list` and `search` take `--json`, and `list` truncates descriptions to the terminal width. `list`, `search` and `view` read the registry through a 10-minute disk cache revalidated with ETags (`CASCIVO_CACHE_DIR`, else `$XDG_CACHE_HOME/cascivo`, else `~/.cache/cascivo`); `add` and `update` always fetch fresh. `registry build` defaults to `cascivo-registry.json`, falling back to `cascade-registry.json`.
