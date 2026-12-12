---
'cascivo-tui': minor
---

- `statusline_class` / `statusline_hints` / `statusline_hints_class`: own classes (empty = plain footer) and left key hints fitted to the width the segments leave.
- `textarea`: undo/redo (Ctrl-Z, Ctrl-Y), word moves (Ctrl/Alt+Left/Right), word delete (Ctrl-W, Ctrl/Alt+Backspace/Delete).
- `textarea` and `input`: `max_by(|s| usize)` custom measure for `max_bytes` (paste clipped against it) and `byte_counter_with(used, max)`.
- `textarea` soft-wraps at the width (`.wrap(false)` to scroll sideways); `TextCursor::top` now counts displayed rows.
- `textarea` and `input` edit and move by grapheme cluster.
