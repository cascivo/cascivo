//! Widgets: static ([`card`], [`heading`], [`statusbar`], [`progress`], [`sparkline`]) and
//! focusable ([`button`], [`input`], [`list`], [`tabs`], [`table`]); overlays ([`modal`],
//! [`toast`], [`toasts`]) and [`keyhints`].
//!
//! Focusable widgets hold a snapshot of the app's state (value, selection) and turn keys
//! into messages; they keep no state of their own. Give the returned node an `.id("..")`,
//! or it never joins the focus ring.

mod button;
mod card;
mod diff;
mod filter;
mod graphemes;
mod heading;
mod help;
mod input;
mod keyhints;
mod list;
mod osc;
mod overlay;
mod palette;
mod progress;
mod rows;
mod runs;
mod scrollview;
mod select;
mod sparkline;
mod spinner;
mod split;
mod statusbar;
mod statusline;
mod support;
mod table;
mod tabs;
mod textarea;
mod tree;
mod vlist;

pub use button::button;
pub use card::card;
pub use diff::{DiffLine, diff, diff_height, diff_kinds};
pub use filter::{Filter, Scorer, filter, filter_rank, fuzzy_score};
pub use heading::heading;
pub use help::{keymap_help, which_key};
pub use input::{Cursor, Input, input};
pub use keyhints::{fit_hints, fit_hints_sep, hint_bar, keyhints};
pub use list::{List, Row, list, list_rows};
pub use osc::{
    OSC52_MAX, clipboard_copy, clipboard_copy_truncated, hyperlink, write_clipboard_copy,
};
pub use overlay::{Kind, MAX_TOASTS, modal, toast, toasts};
pub use palette::{Command, Palette, command_palette, context_menu};
pub use progress::progress;
pub use rows::RowPainter;
pub use runs::{Run, rich};
pub use scrollview::{scroll_view, scroll_view_following};
pub use select::{Select, select};
pub use sparkline::sparkline;
pub use spinner::{Spinner, spinner, spinner_frame};
pub use split::{ListDetail, hsplit, list_detail, vsplit};
pub use statusbar::statusbar;
pub use statusline::Statusline;
pub use statusline::{Seg, statusline, statusline_class, statusline_hints, statusline_hints_class};
pub use support::NavKeys;
pub use support::Scroll;
pub use table::{Col, Table, table};
pub use tabs::tabs;
pub use textarea::{
    TextArea, TextCursor, byte_counter, byte_counter_by, byte_counter_with, textarea,
};
pub use tree::{Act, Branch, Tree, TreeData, TreeNode, TreeRow, TreeRowRef, tree, tree_data};
pub use tree::{FoldColumn, TreeCol, tree_key, tree_key_with};
pub use vlist::{Cell, VList, vlist, vtable};
