use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::support::{plain, pressed};
use crate::class::Role;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width};

/// A scoring hook: `score(query, candidate)` is `None` when the candidate does not match, else
/// a score where higher ranks first. See [`fuzzy_score`] for the default.
pub type Scorer = Rc<dyn Fn(&str, &str) -> Option<i64>>;

/// The default [`Scorer`]: a case-insensitive subsequence match. Consecutive matched chars
/// and matches at the start of a word score higher; gaps cost a little. An empty query
/// matches everything with score 0.
///
/// ```
/// use cascivo_tui::widgets::fuzzy_score;
///
/// assert!(fuzzy_score("opn", "Open file").is_some());
/// assert!(fuzzy_score("xyz", "Open file").is_none());
/// assert!(fuzzy_score("op", "open") > fuzzy_score("op", "stop"));
/// ```
pub fn fuzzy_score(query: &str, candidate: &str) -> Option<i64> {
    let cand: Vec<char> = candidate.chars().collect();
    let mut at = 0usize;
    let mut score = 0i64;
    let mut prev: Option<usize> = None;
    for q in query.chars().filter(|c| !c.is_whitespace()) {
        let q = q.to_lowercase().next().unwrap_or(q);
        let i = (at..cand.len()).find(|&i| cand[i].to_lowercase().next() == Some(q))?;
        score += 10;
        if prev.is_some_and(|p| p + 1 == i) {
            score += 15;
        }
        if i == 0 || !cand[i - 1].is_alphanumeric() {
            score += 10;
        }
        score -= i64::try_from(i - prev.map_or(0, |p| p + 1))
            .unwrap_or(0)
            .min(8);
        prev = Some(i);
        at = i + 1;
    }
    Some(score)
}

/// Indices of `items` that match `query` under `scorer`, best first (ties keep their order).
///
/// ```
/// use cascivo_tui::widgets::{filter_rank, fuzzy_score};
/// use std::rc::Rc;
///
/// let items = ["stop", "open", "close"];
/// let s: cascivo_tui::widgets::Scorer = Rc::new(fuzzy_score);
/// assert_eq!(filter_rank("op", &items, &s), vec![1, 0]);
/// ```
pub fn filter_rank<S: AsRef<str>>(query: &str, items: &[S], scorer: &Scorer) -> Vec<usize> {
    let mut hits: Vec<(usize, i64)> = items
        .iter()
        .enumerate()
        .filter_map(|(i, s)| scorer(query, s.as_ref()).map(|sc| (i, sc)))
        .collect();
    hits.sort_by_key(|&(_, sc)| std::cmp::Reverse(sc));
    hits.into_iter().map(|(i, _)| i).collect()
}

/// What a key means to a filter field showing `query`, or `None` when it is not for it.
/// Printable chars append, Backspace removes the last char, Ctrl-U clears, Esc clears a
/// non-empty query and otherwise emits `on_close`.
pub(super) fn key_msg<M: Clone>(
    query: &str,
    key: &KeyEvent,
    on_change: &dyn Fn(String) -> M,
    on_close: Option<&M>,
) -> Option<M> {
    if !pressed(key) {
        return None;
    }
    match key.code {
        KeyCode::Char('u') if key.modifiers == KeyModifiers::CONTROL && !query.is_empty() => {
            Some(on_change(String::new()))
        }
        KeyCode::Char(c) if plain(key) && !c.is_control() => Some(on_change(format!("{query}{c}"))),
        KeyCode::Backspace if !query.is_empty() => {
            let mut q = query.to_owned();
            q.pop();
            Some(on_change(q))
        }
        KeyCode::Esc if plain(key) => {
            if query.is_empty() {
                on_close.cloned()
            } else {
                Some(on_change(String::new()))
            }
        }
        _ => None,
    }
}

/// A one-line filter field under construction; converts into a [`Node`] with `.into()`.
pub struct Filter<M> {
    query: String,
    placeholder: String,
    on_change: Rc<dyn Fn(String) -> M>,
    on_close: Option<M>,
    scorer: Scorer,
    class: String,
}

/// A "type to filter" field that owns typed keys while a sibling list keeps the arrows.
///
/// It never takes focus (no id): it is a [text owner](Node::owns_text), so printable keys,
/// Backspace and pastes edit the query (`on_change(new_query)`) while a list or tree below
/// keeps the focus, the arrows and Enter. Esc clears a non-empty query, then emits
/// [`on_close`](Filter::on_close). Ctrl-U clears. The caret is always at the end of the
/// query; for a mid-text cursor use [`input`](super::input).
///
/// Inside a [`modal`](super::modal) Esc reaches the modal first, so use
/// [`command_palette`](super::command_palette) or call [`Filter::key`] from the modal's own
/// handler.
///
/// Rank the items with [`Filter::rank`]; swap the default [`fuzzy_score`] with
/// [`Filter::scorer`].
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::filter;
///
/// let f = filter("op", "filter", |s| s);
/// assert_eq!(f.rank(&["stop", "open", "close"]), vec![1, 0]);
/// let n: Node<String> = f.into();
/// assert_eq!(render_to_string(&n, 10, 1).unwrap(), "/ op");
/// ```
pub fn filter<M>(
    query: &str,
    placeholder: &str,
    on_change: impl Fn(String) -> M + 'static,
) -> Filter<M> {
    Filter {
        query: query.to_owned(),
        placeholder: placeholder.to_owned(),
        on_change: Rc::new(on_change),
        on_close: None,
        scorer: Rc::new(fuzzy_score),
        class: String::new(),
    }
}

impl<M> Filter<M> {
    /// Emits a clone of `msg` on Esc when the query is already empty.
    #[must_use]
    pub fn on_close(mut self, msg: M) -> Self {
        self.on_close = Some(msg);
        self
    }

    /// Replaces the scoring hook (see [`Scorer`]).
    #[must_use]
    pub fn scorer(mut self, f: impl Fn(&str, &str) -> Option<i64> + 'static) -> Self {
        self.scorer = Rc::new(f);
        self
    }

    /// Appends classes.
    #[must_use]
    pub fn class(mut self, class: &str) -> Self {
        self.class.push(' ');
        self.class.push_str(class);
        self
    }

    /// Indices of `items` matching the query, best first, using this filter's scorer.
    pub fn rank<S: AsRef<str>>(&self, items: &[S]) -> Vec<usize> {
        filter_rank(&self.query, items, &self.scorer)
    }

    /// This filter's scorer, to share with another widget.
    pub fn scorer_handle(&self) -> Scorer {
        Rc::clone(&self.scorer)
    }

    /// What `key` does to this filter, as a message.
    pub fn key(&self, key: &KeyEvent) -> Option<M>
    where
        M: Clone,
    {
        key_msg(&self.query, key, &*self.on_change, self.on_close.as_ref())
    }
}

impl<M: Clone + 'static> From<Filter<M>> for Node<M> {
    fn from(f: Filter<M>) -> Self {
        let class = format!("h-1 {}", f.class);
        let query = f.query.clone();
        let on_change = Rc::clone(&f.on_change);
        let on_close = f.on_close.clone();
        Node::leaf(
            class.trim(),
            FilterW {
                query: f.query,
                placeholder: f.placeholder,
            },
        )
        .owns_text(move |k| key_msg(&query, k, &*on_change, on_close.as_ref()))
    }
}

struct FilterW {
    query: String,
    placeholder: String,
}

impl<M> Widget<M> for FilterW {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let muted = base.fg(cx.theme.color(Role::Muted));
        let room = usize::from(area.width);
        buf.set_stringn(area.x, area.y, "/ ", room, muted);
        if self.query.is_empty() {
            buf.set_stringn(
                area.x + 2,
                area.y,
                &self.placeholder,
                room.saturating_sub(2),
                muted,
            );
            return;
        }
        buf.set_stringn(
            area.x + 2,
            area.y,
            &self.query,
            room.saturating_sub(2),
            base,
        );
        // A caret cell shows where typing lands even though the list holds the focus.
        let end = u16::try_from(2 + str_width(&self.query)).unwrap_or(u16::MAX);
        if end < area.width {
            buf.set_style(
                Rect::new(area.x + end, area.y, 1, 1),
                base.add_modifier(Modifier::REVERSED),
            );
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => 1,
            Direction::Horizontal => {
                u16::try_from(2 + str_width(&self.query).max(str_width(&self.placeholder)) + 1)
                    .unwrap_or(u16::MAX)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;

    fn k(code: KeyCode) -> KeyEvent {
        KeyEvent::new(code, KeyModifiers::NONE)
    }

    #[test]
    fn scoring_prefers_consecutive_and_word_start() {
        assert_eq!(fuzzy_score("", "x"), Some(0));
        assert!(fuzzy_score("fb", "foo bar") > fuzzy_score("fb", "fxxxxbar"));
        assert!(fuzzy_score("OPEN", "open").is_some());
        assert!(fuzzy_score("ab", "ba").is_none());
    }

    #[test]
    fn rank_orders_and_drops() {
        let s: Scorer = Rc::new(fuzzy_score);
        assert_eq!(filter_rank("o", &["x", "open", "go"], &s), vec![1, 2]);
        assert!(filter_rank("zz", &["a"], &s).is_empty());
    }

    #[test]
    fn custom_scorer_is_used() {
        let f = filter("a", "", |s| s).scorer(|_, c| (c == "b").then_some(1));
        assert_eq!(f.rank(&["a", "b"]), vec![1]);
    }

    #[test]
    fn keys_edit_clear_then_close() {
        let f = filter("ab", "", |s| s).on_close("CLOSE".into());
        assert_eq!(f.key(&k(KeyCode::Char('c'))), Some("abc".into()));
        assert_eq!(f.key(&k(KeyCode::Backspace)), Some("a".into()));
        assert_eq!(f.key(&k(KeyCode::Esc)), Some(String::new()));
        let ctrl_u = KeyEvent::new(KeyCode::Char('u'), KeyModifiers::CONTROL);
        assert_eq!(f.key(&ctrl_u), Some(String::new()));
        assert_eq!(f.key(&k(KeyCode::Down)), None);
        let empty = filter("", "", |s| s).on_close("CLOSE".into());
        assert_eq!(empty.key(&k(KeyCode::Esc)), Some("CLOSE".into()));
        assert_eq!(empty.key(&k(KeyCode::Backspace)), None);
    }

    #[test]
    fn renders_prompt_placeholder_query() {
        let n: Node<String> = filter("", "type", |s| s).into();
        assert_eq!(render_to_string(&n, 10, 1).unwrap(), "/ type");
        let n: Node<String> = filter("héy", "", |s| s).into();
        assert_eq!(render_to_string(&n, 10, 1).unwrap(), "/ héy");
        assert!(n.is_text_owner());
    }
}
