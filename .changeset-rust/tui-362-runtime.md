---
'cascivo-tui': minor
---

Runtime gaps from #362 (widgets and runtime 7–18): public `suspend_terminal` and `kitty_keyboard_supported`, `Mouse::clicks` (double and triple click), `App::intercept_key`, `App::raw_mouse` and `App::resolve_key` (with `keys::route` documented as a stable embedding API), `Cmd::MouseMotion` and `RunOptions::hover`, DEC 2026 `sync_updates` and `min_frame` frame pacing, `Cmd::Emit` for raw host bytes, `RenderCx::set_cursor_shape`, `Runtime::kitty`, a `panic_hook` text filter, `Runtime::stats` with a draw hook, and `TestApp` key encodings (kitty, legacy) plus pluggable snapshot formats (`RoleLayers`).
