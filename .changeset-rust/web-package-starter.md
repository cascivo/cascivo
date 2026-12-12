---
'cascivo-web': patch
---

The crates.io package now contains the `--dynamic` starter files, so the crate builds after `cargo publish`. Before, cargo left out `starter-dynamic/native` and `starter-dynamic/workers`, because each held a `Cargo.toml`, and `exclude = ["tests/"]` also dropped `starter-dynamic/native/tests`.
