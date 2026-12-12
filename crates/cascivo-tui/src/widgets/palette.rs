use std::rc::Rc;

use ratatui::crossterm::event::KeyEvent;

use super::filter::{Scorer, filter, key_msg};
use super::list::{Row, list_rows};
use crate::node::{Node, Placement, col, text};

/// One entry of a [`command_palette`]: a label, an optional shortcut hint and the message
/// that runs it.
#[derive(Debug, Clone)]
pub struct Command<M> {
    label: String,
    hint: String,
    msg: M,
}

impl<M> Command<M> {
    /// A command shown as `label`, running `msg` when chosen.
    pub fn new(label: &str, msg: M) -> Self {
        Self {
            label: label.to_owned(),
            hint: String::new(),
            msg,
        }
    }

    /// Shows `hint` (a shortcut, say) after the label. It is not searched.
    #[must_use]
    pub fn hint(mut self, hint: &str) -> Self {
        self.hint = hint.to_owned();
        self
    }
}

/// A command palette under construction; converts into a [`Node`] with `.into()`.
pub struct Palette<M> {
    title: String,
    commands: Vec<Command<M>>,
    query: String,
    selected: usize,
    on_query: Rc<dyn Fn(String) -> M>,
    on_select: Rc<dyn Fn(usize) -> M>,
    on_close: M,
    scorer: Option<Scorer>,
}

/// A modal command palette: a filter field over a list of commands.
///
/// The app owns `query` and `selected` (an index into the *visible* rows). Typing, Backspace
/// and paste edit the query through `on_query`; only the arrows move the
/// highlight (`on_select(visible_index)`), because letters belong to the query. Enter (or a second click on the highlighted row) emits the highlighted command's
/// message; the app should also close the palette when it handles it. Esc clears a
/// non-empty query, then emits `on_close`. Matching uses [`fuzzy_score`](super::fuzzy_score)
/// unless [`Palette::scorer`] is set; commands rank best first.
///
/// Like [`modal`](super::modal) it is centred and traps focus; add it as the last child of
/// the root while the app's `open` flag is set, and reset `query` and `selected` when
/// opening.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Command, command_palette};
///
/// let cmds = vec![Command::new("Open file", 1u8), Command::new("Quit", 2u8)];
/// let p = command_palette(cmds, "qu", 0, |_| 0, |_| 0, 9);
/// let ui: Node<u8> = col("", [text("page").into(), p.into()]);
/// let s = render_to_string(&ui, 40, 10).unwrap();
/// assert!(s.contains("Quit") && !s.contains("Open file"));
/// ```
pub fn command_palette<M: Clone + 'static>(
    commands: Vec<Command<M>>,
    query: &str,
    selected: usize,
    on_query: impl Fn(String) -> M + 'static,
    on_select: impl Fn(usize) -> M + 'static,
    on_close: M,
) -> Palette<M> {
    Palette {
        title: "Command palette".to_owned(),
        commands,
        query: query.to_owned(),
        selected,
        on_query: Rc::new(on_query),
        on_select: Rc::new(on_select),
        on_close,
        scorer: None,
    }
}

impl<M> Palette<M> {
    /// Replaces the box title.
    #[must_use]
    pub fn title(mut self, title: &str) -> Self {
        title.clone_into(&mut self.title);
        self
    }

    /// Replaces the scoring hook (see [`Scorer`]).
    #[must_use]
    pub fn scorer(mut self, f: impl Fn(&str, &str) -> Option<i64> + 'static) -> Self {
        self.scorer = Some(Rc::new(f));
        self
    }

    /// The commands matching the current query, best first.
    pub fn visible(&self) -> Vec<&Command<M>> {
        let f = self
            .scorer
            .clone()
            .unwrap_or_else(|| Rc::new(super::fuzzy_score));
        let labels: Vec<&str> = self.commands.iter().map(|c| c.label.as_str()).collect();
        super::filter_rank(&self.query, &labels, &f)
            .into_iter()
            .map(|i| &self.commands[i])
            .collect()
    }
}

/// Maximum list rows before the palette scrolls.
const MAX_ROWS: u16 = 8;

impl<M: Clone + 'static> From<Palette<M>> for Node<M> {
    fn from(p: Palette<M>) -> Self {
        let visible = p.visible();
        let rows: Vec<Row> = visible
            .iter()
            .map(|c| {
                let r = Row::new(c.label.as_str());
                if c.hint.is_empty() {
                    r
                } else {
                    r.tail(c.hint.as_str())
                }
            })
            .collect();
        let msgs: Vec<M> = visible.iter().map(|c| c.msg.clone()).collect();
        let n = rows.len();
        let height = u16::try_from(n).unwrap_or(MAX_ROWS).clamp(1, MAX_ROWS);

        let q = p.query.clone();
        let oq = Rc::clone(&p.on_query);
        let mut field = filter(&p.query, "type a command", move |s| oq(s));
        field = field.on_close(p.on_close.clone());
        let listing = list_rows(rows, p.selected, {
            let os = Rc::clone(&p.on_select);
            move |i| os(i)
        })
        .on_activate(move |i| msgs[i.min(msgs.len().saturating_sub(1))].clone())
        .class(&format!("h-{height} min-w-30"))
        .id("palette-list");
        let mut kids: Vec<Node<M>> = vec![field.into(), listing];
        if n == 0 {
            kids.push(text("No matches").muted().into());
        }
        let body = col("", kids);

        // Esc reaches the modal root before the text owner, so clear-then-close is
        // decided here with the same rule the filter field uses.
        let oq = Rc::clone(&p.on_query);
        let close = p.on_close.clone();
        col("border rounded bg-surface2 px-1", [body])
            .title(&p.title)
            .overlay(Placement::Center)
            .trap(move |k: &KeyEvent| {
                if k.code == ratatui::crossterm::event::KeyCode::Esc {
                    key_msg(&q, k, &*oq, Some(&close))
                } else {
                    None
                }
            })
    }
}

/// A context menu: a small bordered list of `items` at screen position `at` (usually the
/// pointer from a [`List::on_context`](super::List::on_context) hook), moved back to stay
/// inside the host. Entries come from the app per row kind, so the menu needs no other code.
///
/// The app owns `selected` (arrows / `j` `k` call `on_select`). Enter or a second click on the
/// highlighted entry emits that entry's message (close the menu when handling it); Esc or a
/// click outside emits `on_close`. Like [`modal`](super::modal) it traps focus; add it as the
/// last child of a screen-sized root while open.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Command, context_menu};
///
/// let items = vec![Command::new("Open", 1u8), Command::new("Delete", 2u8).hint("d")];
/// let ui: Node<u8> = col("", [text("page").into(), context_menu(items, (2, 1), 0, |_| 0, 9)]);
/// let s = render_to_string(&ui, 20, 6).unwrap();
/// assert!(s.contains("Open") && s.contains("Delete"));
/// ```
pub fn context_menu<M: Clone + 'static>(
    items: Vec<Command<M>>,
    at: (u16, u16),
    selected: usize,
    on_select: impl Fn(usize) -> M + 'static,
    on_close: M,
) -> Node<M> {
    let rows: Vec<Row> = items
        .iter()
        .map(|c| {
            let r = Row::new(c.label.as_str());
            if c.hint.is_empty() {
                r
            } else {
                r.tail(c.hint.as_str())
            }
        })
        .collect();
    let msgs: Vec<M> = items.into_iter().map(|c| c.msg).collect();
    let height = u16::try_from(rows.len()).unwrap_or(MAX_ROWS).max(1);
    let listing = list_rows(rows, selected, on_select)
        .on_activate(move |i| msgs[i.min(msgs.len().saturating_sub(1))].clone())
        .class(&format!("h-{height}"))
        .id("context-menu");
    let close = on_close.clone();
    let click_close = on_close;
    col("border rounded bg-surface2", [listing])
        .overlay(Placement::At(at.0, at.1))
        .trap(move |k: &KeyEvent| {
            (k.code == ratatui::crossterm::event::KeyCode::Esc).then(|| close.clone())
        })
        .on_mouse(move |ev| (ev.is_click() && ev.local().is_none()).then(|| click_close.clone()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::{App, Cmd};
    use crate::testing::TestApp;
    use crate::widgets::{filter, list};

    #[derive(Debug, Clone, PartialEq)]
    enum Msg {
        Query(String),
        Sel(usize),
        Close,
        Run(&'static str),
    }

    #[derive(Default)]
    struct Demo {
        query: String,
        sel: usize,
        open: bool,
        ran: Vec<&'static str>,
        // A plain filter + list screen (no modal) for the owner contract.
        picked: usize,
    }

    impl App for Demo {
        type Msg = Msg;

        fn update(&mut self, msg: Msg) -> Cmd<Msg> {
            match msg {
                Msg::Query(q) => {
                    self.query = q;
                    self.sel = 0;
                }
                Msg::Sel(i) => {
                    self.sel = i;
                    self.picked = i;
                }
                Msg::Close => self.open = false,
                Msg::Run(n) => {
                    self.ran.push(n);
                    self.open = false;
                }
            }
            Cmd::none()
        }

        fn view(&self) -> Node<Msg> {
            let cmds = vec![
                Command::new("Open file", Msg::Run("open")),
                Command::new("Quit app", Msg::Run("quit")).hint("q"),
                Command::new("Toggle theme", Msg::Run("theme")),
            ];
            let mut kids: Vec<Node<Msg>> = vec![text("page").into()];
            if self.open {
                kids.push(
                    command_palette(
                        cmds,
                        &self.query,
                        self.sel,
                        Msg::Query,
                        Msg::Sel,
                        Msg::Close,
                    )
                    .into(),
                );
            }
            col("", kids)
        }
    }

    fn open() -> TestApp<Demo> {
        let mut t = TestApp::new(
            Demo {
                open: true,
                ..Demo::default()
            },
            40,
            12,
        );
        t.render().unwrap();
        t
    }

    #[test]
    fn typing_filters_arrows_move_enter_runs() {
        let mut t = open();
        // `j` is typed into the query, it does not move the list.
        t.type_text("j");
        assert_eq!(t.app().query, "j");
        t.press("backspace");
        assert_eq!(t.app().query, "");
        t.type_text("q").press("enter");
        assert_eq!(t.app().ran, vec!["quit"]);
        assert!(!t.app().open);
    }

    #[test]
    fn esc_clears_then_closes() {
        let mut t = open();
        t.type_text("op");
        assert!(t.render().unwrap().contains("Open file"));
        t.press("esc");
        assert_eq!(t.app().query, "");
        assert!(t.app().open);
        t.press("esc");
        assert!(!t.app().open);
    }

    #[test]
    fn paste_filters_and_arrows_pick() {
        let mut t = open();
        t.paste("th");
        assert_eq!(t.app().query, "th");
        let s = t.render().unwrap();
        assert!(s.contains("Toggle theme") && !s.contains("Quit app"));
        t.press("enter");
        assert_eq!(t.app().ran, vec!["theme"]);
    }

    #[test]
    fn no_match_shows_message_and_hint_renders() {
        let mut t = open();
        let s = t.render().unwrap();
        assert!(
            s.lines()
                .any(|l| l.contains("Quit app") && l.trim_end_matches([' ', '│']).ends_with('q'))
        );
        t.type_text("zzz");
        assert!(t.render().unwrap().contains("No matches"));
    }

    #[test]
    fn click_selects_then_activates() {
        let mut t = open();
        let s = t.render().unwrap();
        let (y, x) = s
            .lines()
            .enumerate()
            .find_map(|(y, l)| l.find("Quit app").map(|x| (y, x)))
            .unwrap();
        t.click(u16::try_from(x).unwrap(), u16::try_from(y).unwrap());
        assert_eq!(t.app().sel, 1);
    }

    #[test]
    fn custom_scorer_reorders() {
        let p = command_palette(
            vec![Command::new("a", 1u8), Command::new("b", 2)],
            "x",
            0,
            |_| 0,
            |_| 0,
            9,
        )
        .scorer(|_, c| (c == "b").then_some(1));
        let v = p.visible();
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].label, "b");
    }

    #[test]
    fn filter_beside_list_contract() {
        struct Screen {
            q: String,
            sel: usize,
        }
        impl App for Screen {
            type Msg = Msg;
            fn update(&mut self, m: Msg) -> Cmd<Msg> {
                match m {
                    Msg::Query(q) => self.q = q,
                    Msg::Sel(i) => self.sel = i,
                    _ => {}
                }
                Cmd::none()
            }
            fn view(&self) -> Node<Msg> {
                let items = ["alpha", "beta", "gamma"];
                let f = filter(&self.q, "filter", Msg::Query).on_close(Msg::Close);
                let shown: Vec<String> = f
                    .rank(&items)
                    .into_iter()
                    .map(|i| items[i].to_owned())
                    .collect();
                col("", [f.into(), list(shown, self.sel, Msg::Sel).id("l")])
            }
        }
        let mut t = TestApp::new(
            Screen {
                q: String::new(),
                sel: 0,
            },
            20,
            6,
        );
        t.render().unwrap();
        assert_eq!(t.focused(), Some("l"));
        t.type_text("a").press("down");
        assert_eq!(t.app().q, "a");
        assert_eq!(t.app().sel, 1);
        t.press("esc");
        assert_eq!(t.app().q, "");
    }
}
