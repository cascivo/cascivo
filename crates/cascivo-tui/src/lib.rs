//! Cascivo design system for the terminal, built on ratatui.
//!
//! Status: core in progress. Components land in later tasks.
#![forbid(unsafe_code)]
#![warn(missing_docs)]

pub mod app;
pub mod class;
pub mod driver;
pub mod error;
pub mod events;
pub mod focus;
pub mod help;
pub mod keys;
pub mod layout;
pub mod node;
pub mod runtime;
pub mod term;
pub mod testing;
pub mod theme;
mod theme_gen;
pub mod widgets;

// Compiles every Rust block in the guide (`cargo test --doc`), so it cannot rot. Test-only:
// the path is outside the crate, so it is never part of the published docs.
#[cfg(doctest)]
#[doc = include_str!("../../../docs/USING-CASCIVO-TUI.md")]
mod guide_doctests {}

pub use app::Handover;
pub use app::{App, Cmd, Task};
pub use class::{ClassCache, ClassStyle, Role, Size};
pub use driver::{Driver, Surface};
pub use error::{ClassError, TuiError};
pub use events::ClickCounter;
pub use events::Mouse;
pub use focus::Focus;
pub use help::HelpSection;
pub use keys::{Chord, Dispatch, Hint, Keymap, Route, dispatch, route};
pub use node::{Node, Placement, col, row, spacer, text};
pub use runtime::{Inbox, inbox, run_with_inbox};
pub use runtime::{RunOptions, Runtime, StepOut, Waker, run, run_with};
pub use runtime::{SuspendHooks, suspend_terminal_with};
pub use runtime::{kitty_keyboard_supported, suspend_terminal};
pub use term::{CursorShape, DrawHook, DrawPhase, LoopStats};
pub use term::{FrameHook, FrameStats};
pub use term::{reset_cursor_shape, set_cursor_shape};
pub use testing::{CellView, TestApp, render_to_string};
pub use testing::{assert_buffer_snapshot, plain_text, role_layers};
pub use theme::Theme;
pub use widgets::{
    Col, Cursor, Kind, Scroll, button, card, fit_hints, heading, hint_bar, input, keyhints,
    keymap_help, list, modal, progress, sparkline, statusbar, table, tabs, toast, toasts,
    which_key,
};

/// Convenient re-exports for application code.
pub mod prelude {
    pub use crate::app::{App, Cmd};
    pub use crate::class::{ClassCache, ClassStyle, Role, Size};
    pub use crate::error::{ClassError, TuiError};
    pub use crate::events::Mouse;
    pub use crate::focus::Focus;
    pub use crate::help::HelpSection;
    pub use crate::keys::{Chord, Dispatch, Hint, Keymap, Route, dispatch, route};
    pub use crate::layout::{LayoutOut, NARROW_COLS, RenderCx, render, render_with};
    pub use crate::node::{Node, NodeKind, Placement, Text, Widget, col, row, spacer, text};
    pub use crate::runtime::{RunOptions, Runtime, StepOut, Waker, run, run_with};
    pub use crate::testing::{CellView, TestApp, render_to_string};
    pub use crate::theme::{ColorDepth, StateFlags, Theme};
    pub use crate::widgets::{
        Cell, Col, Command, Cursor, DiffLine, Kind, Row, Run, Scroll, Seg, TextCursor, TreeNode,
        button, byte_counter, card, command_palette, context_menu, diff, filter, fit_hints,
        heading, hint_bar, hsplit, hyperlink, input, keyhints, keymap_help, list, list_detail,
        list_rows, modal, progress, rich, scroll_view, scroll_view_following, select, sparkline,
        spinner, statusbar, statusline, table, tabs, textarea, toast, toasts, tree, vlist, vsplit,
        vtable, which_key,
    };
}
