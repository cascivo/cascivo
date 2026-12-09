---
'cascivo': patch
---

Error paths exit 1: `add` with no component, `update` with neither a component nor `--check`, `search` and `view` with no argument, `audit` without `--ai`, and unknown subcommands. Unknown flags are rejected per command (with the nearest real flag), and `--theme` is checked against the shipped themes for `create` and `init`. A 404 now reads "not found" (with nearest names for `view`) instead of "check your internet connection", and a registry that answers with something other than JSON names the URL and what was expected. `search` suggests the nearest names when nothing matches. `update`'s usage and help now agree, `add`/`update` accept `-y`, and the unimplemented `tokens import` is hidden from `--help` and exits 1.
