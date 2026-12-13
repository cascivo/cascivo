//! Row appearance shared by the windowed list-likes ([`vlist`](super::vlist),
//! [`vtable`](super::vtable), [`tree`](super::tree)): marker, row height, selection class and
//! an optional row painter.

use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::layout::Rect;
use ratatui::style::{Modifier, Style};

use crate::class::{ClassStyle, Role, parse};
use crate::layout::RenderCx;
use crate::node::str_width;
use crate::theme::ColorDepth;

/// Paints one row: `(index, area, buf, cx, selected)`. `area` is the row's rect after the
/// marker (and, in a tree, after the indent and branch glyph), [`row_height`] lines high; the
/// row's background is already filled with the row style (`cx.style()` patched with the
/// selection style when `selected`).
///
/// [`row_height`]: super::VList::row_height
pub type RowPainter = Rc<dyn Fn(usize, Rect, &mut Buffer, &RenderCx<'_>, bool)>;

/// Marker, height, selection style and painter of a list-like's rows.
#[derive(Clone)]
pub(super) struct RowLook {
    /// `None`: the widget default (`› ` for lists and trees, none for tables).
    pub marker: Option<String>,
    pub height: u16,
    pub selection: Option<ClassStyle>,
    /// Selection style while the widget is not focused; `None` uses `selection`.
    pub selection_blur: Option<ClassStyle>,
    /// Selection style at [`ColorDepth::None`]; wins over the other two there.
    pub selection_mono: Option<ClassStyle>,
    pub paint: Option<RowPainter>,
}

impl Default for RowLook {
    fn default() -> Self {
        Self {
            marker: None,
            height: 1,
            selection: None,
            selection_blur: None,
            selection_mono: None,
            paint: None,
        }
    }
}

impl RowLook {
    /// The marker to draw (selected) given the widget default; unselected rows get as many
    /// spaces.
    pub fn marker<'a>(&'a self, default: &'a str) -> &'a str {
        self.marker.as_deref().unwrap_or(default)
    }

    /// Display width of the marker column.
    pub fn marker_width(&self, default: &str) -> u16 {
        u16::try_from(str_width(self.marker(default))).unwrap_or(u16::MAX)
    }

    /// Sets the selection class; an invalid class string keeps the default look (a widget
    /// cannot report an error from a builder).
    pub fn set_selection(&mut self, class: &str) {
        self.selection = parse(class).ok();
    }

    /// Focus-aware selection: `focused` while the widget has focus, `unfocused` otherwise.
    pub fn set_selection_by_focus(&mut self, focused: &str, unfocused: &str) {
        self.selection = parse(focused).ok();
        self.selection_blur = parse(unfocused).ok();
    }

    /// Selection class used only when the theme has no colour ([`ColorDepth::None`]).
    pub fn set_selection_mono(&mut self, class: &str) {
        self.selection_mono = parse(class).ok();
    }

    /// The style of a row: `cx.style()`, and for the selected row the selection class (with
    /// the node's state, so `focus:` variants work) or the default: selection background,
    /// bold, reversed while focused.
    pub fn row_style(&self, cx: &RenderCx<'_>, selected: bool) -> Style {
        let base = cx.style();
        if !selected {
            return base;
        }
        let class = match (&self.selection_mono, &self.selection_blur, cx.state.focused) {
            (Some(mono), _, _) if cx.theme.depth() == ColorDepth::None => Some(mono),
            (_, Some(blur), false) => Some(blur),
            _ => self.selection.as_ref(),
        };
        match class {
            Some(cs) => base.patch(cx.theme.style_for(cs, cx.state)),
            None => {
                let s = base
                    .bg(cx.theme.color(Role::Selection))
                    .add_modifier(Modifier::BOLD);
                if cx.state.focused {
                    s.add_modifier(Modifier::REVERSED)
                } else {
                    s
                }
            }
        }
    }
}
