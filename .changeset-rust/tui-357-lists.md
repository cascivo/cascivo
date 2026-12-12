---
'cascivo-tui': minor
---

- `vlist` / `vtable` / `tree`: row painter `.paint(|i, area, buf, cx, selected| ..)`, `.row_height(h)` for multi-line rows, `.marker(..)` (`""` for none) and `.selection_class(..)`.
- `Scroll::scroll_by(d)` detaches the window from the selection until the next key move (`Scroll::follow_once`); `Scroll::row_at(i)` gives a row's screen cell for anchoring popups.
- `vlist` and `tree` handle the mouse: a click selects (a second click activates), the wheel scrolls the view without moving the selection; `vlist` gains `.on_context`.
- `tree_data(data, selected, on_act)`: a windowed tree over a `TreeData` (`len`, `row(i) -> TreeRowRef`) read only for visible rows, with lead glyph, trailing flag, right-aligned glyph column, count and bold header rows, and one `Act` callback (move, fold, activate, context). `tree` / `TreeNode::flatten` are unchanged.
- Per-item hits: `Hit::item` and `Mouse::item` (`RenderCx::hit_item`), set by `list`, `table`, `vlist`, `vtable` and `tree`, so a click or a context menu gets the row. Breaking for code that builds `Hit` or `Mouse` with a struct literal (use `Mouse::new(..).with_item(..)`).
