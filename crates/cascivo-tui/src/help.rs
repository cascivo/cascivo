//! Keymap help: app sections plus the built-in ones, ordered by focus.
//!
//! The runtime shows [`help_sections`] in a [`keymap_help`](crate::widgets::keymap_help)
//! overlay on [`Cmd::ToggleHelp`](crate::Cmd::ToggleHelp); the app adds its sections with
//! [`App::help`](crate::App::help).

use crate::keys::{Hint, Keymap};

/// A titled group of `key → label` rows in the keymap help.
///
/// ```
/// use cascivo_tui::help::HelpSection;
///
/// let s = HelpSection::new("Files").row("d", "delete").scope("files");
/// assert_eq!(s.rows.len(), 1);
/// assert_eq!(s.scope.as_deref(), Some("files"));
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HelpSection {
    /// The heading.
    pub title: String,
    /// The rows, in order.
    pub rows: Vec<Hint>,
    /// The id of the container these keys belong to; the section moves to the top while
    /// focus is inside it.
    pub scope: Option<String>,
}

impl HelpSection {
    /// An empty section.
    pub fn new(title: impl Into<String>) -> Self {
        Self {
            title: title.into(),
            rows: Vec::new(),
            scope: None,
        }
    }

    /// Adds a row.
    #[must_use]
    pub fn row(mut self, key: impl Into<String>, label: impl Into<String>) -> Self {
        self.rows.push(Hint::new(key, label));
        self
    }

    /// Ties the section to the container with id `id` (see [`help_sections`]).
    #[must_use]
    pub fn scope(mut self, id: impl Into<String>) -> Self {
        self.scope = Some(id.into());
        self
    }
}

/// The full help: app sections first, then the built-in ones (`Keys` from the app keymap,
/// `Focus`, `General`).
///
/// App sections whose [`scope`](HelpSection::scope) is on `focus_path` (the ids from the
/// root down to the focused node) come first, innermost first; the other app sections
/// follow in the order given. Empty sections are dropped.
///
/// ```
/// use cascivo_tui::help::{HelpSection, help_sections};
/// use cascivo_tui::Keymap;
///
/// let app = vec![
///     HelpSection::new("Global").row("/", "search"),
///     HelpSection::new("Files").row("d", "delete").scope("files"),
/// ];
/// let km = Keymap::new().bind("q", "quit", ());
/// let titles: Vec<String> = help_sections(app, &km, &["root", "files"])
///     .into_iter().map(|s| s.title).collect();
/// assert_eq!(titles, ["Files", "Global", "Keys", "Focus", "General"]);
/// ```
pub fn help_sections<M>(
    app: Vec<HelpSection>,
    keymap: &Keymap<M>,
    focus_path: &[&str],
) -> Vec<HelpSection> {
    let depth = |s: &HelpSection| {
        s.scope
            .as_deref()
            .and_then(|id| focus_path.iter().position(|p| *p == id))
    };
    let (mut on_path, rest): (Vec<_>, Vec<_>) = app.into_iter().partition(|s| depth(s).is_some());
    // Innermost (deepest on the path) first; stable for equal depth.
    on_path.sort_by_key(|s| std::cmp::Reverse(depth(s)));
    let mut out = on_path;
    out.extend(rest);
    out.push(HelpSection {
        title: "Keys".into(),
        rows: keymap.hint_items(),
        scope: None,
    });
    out.push(
        HelpSection::new("Focus")
            .row("tab", "next")
            .row("shift+tab", "previous"),
    );
    out.push(
        HelpSection::new("General")
            .row("esc", "close help")
            .row("ctrl+c", "quit"),
    );
    out.retain(|s| !s.rows.is_empty());
    out
}
