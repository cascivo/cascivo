---
'cascivo-tui': minor
---

Runtime for apps with their own widget tree (#366 G–K): `driver::Surface` + `driver::Driver` /
`driver::run` give an app's own render, hit map and focus ring the kit loop (commands, `Cmd::Emit`,
hover, click counts, focus, stats, draw hook, pacing); `Runtime` now runs on the same core. Also a
public `events::ClickCounter`, `term::set_cursor_shape` / `reset_cursor_shape`,
`suspend_terminal_with` + `SuspendHooks` (before/after callbacks, `hide_cursor`) and snapshot
formats over any `Buffer` (`testing::plain_text`, `role_layers`, `assert_buffer_snapshot`).
