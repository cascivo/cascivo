//! The which-key popup and the keymap help panel.

use crate::help::HelpSection;
use crate::keys::Hint;
use crate::node::{Node, col, row, str_width, text};

fn rows<M>(hints: &[Hint]) -> Vec<Node<M>> {
    let w = hints.iter().map(|h| str_width(&h.key)).max().unwrap_or(0);
    hints
        .iter()
        .map(|h| {
            let pad = " ".repeat(w - str_width(&h.key));
            row(
                "",
                vec![
                    text(format!("{}{pad}  ", h.key))
                        .class("text-accent bold shrink-0")
                        .into(),
                    text(h.label.clone()).class("truncate").into(),
                ],
            )
        })
        .collect()
}

/// The which-key popup: the keys that can follow a pending prefix. The runtime draws it
/// bottom-right while an app-keymap sequence is pending; `title` names the prefix
/// (`"g · goto"`).
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::keys::Hint;
///
/// let n: Node = which_key("g", &[Hint::new("g", "top"), Hint::new("e", "end")]);
/// let s = render_to_string(&n, 20, 4).unwrap();
/// assert!(s.contains("g") && s.contains("g  top") && s.contains("e  end"));
/// ```
pub fn which_key<M>(title: &str, hints: &[Hint]) -> Node<M> {
    col("border rounded bg-surface2 px-1", rows(hints)).title(title)
}

/// The keymap help panel: one block per section, a bold title over aligned
/// `key  label` rows. The runtime shows it centered on
/// [`Cmd::ToggleHelp`](crate::Cmd::ToggleHelp); build it yourself from
/// [`help_sections`](crate::help::help_sections) to place it elsewhere.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::help::HelpSection;
///
/// let n: Node = keymap_help(&[HelpSection::new("Files").row("d", "delete")]);
/// let s = render_to_string(&n, 24, 5).unwrap();
/// assert!(s.contains("Files") && s.contains("d  delete"));
/// ```
pub fn keymap_help<M>(sections: &[HelpSection]) -> Node<M> {
    let mut body: Vec<Node<M>> = Vec::new();
    for (i, s) in sections.iter().enumerate() {
        let mut title = text(s.title.clone()).bold();
        if i > 0 {
            title = title.class("pt-1");
        }
        body.push(title.into());
        body.extend(rows(&s.rows));
    }
    col("border rounded bg-surface2 px-1", body).title("Keys")
}
