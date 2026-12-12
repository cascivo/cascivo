//! Key sequences (`g g`) and the which-key popup, through the runtime.

use cascivo_tui::prelude::*;

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    Top,
    End,
    Save,
    GoJ,
    Esc,
    Q,
    Pick(usize),
    OpenModal,
    CloseModal,
}

#[derive(Default)]
struct Demo {
    log: Vec<Msg>,
    modal: bool,
    picked: usize,
}

impl App for Demo {
    type Msg = Msg;

    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match &m {
            Msg::Pick(i) => self.picked = *i,
            Msg::OpenModal => self.modal = true,
            Msg::CloseModal => self.modal = false,
            _ => {}
        }
        self.log.push(m);
        Cmd::None
    }

    fn view(&self) -> Node<Msg> {
        let mut kids: Vec<Node<Msg>> = vec![
            text("page").into(),
            list(
                vec!["a".into(), "b".into(), "c".into()],
                self.picked,
                Msg::Pick,
            )
            .id("items"),
        ];
        if self.modal {
            kids.push(modal(
                "Sure?",
                col("", [button("Close", Msg::CloseModal).id("close")]),
                Msg::CloseModal,
            ));
        }
        col("", kids)
    }

    fn keys(&self) -> Keymap<Msg> {
        Keymap::new()
            .bind("g g", "top", Msg::Top)
            .bind("g e", "end", Msg::End)
            .bind("g j", "down", Msg::GoJ)
            .bind("space f s", "save", Msg::Save)
            .bind("esc", "back", Msg::Esc)
            .bind("q", "quit", Msg::Q)
            .bind("m", "modal", Msg::OpenModal)
            .group("g", "goto")
            .group("space f", "file")
    }
}

fn app() -> TestApp<Demo> {
    TestApp::new(Demo::default(), 40, 12)
}

#[test]
fn a_sequence_fires_when_completed() {
    let mut t = app();
    t.press("g");
    assert!(t.app().log.is_empty(), "the prefix alone does nothing");
    t.press("g");
    assert_eq!(t.app().log, [Msg::Top]);
    assert!(t.runtime().pending_keys().is_empty());
}

#[test]
fn a_three_key_sequence_keeps_waiting() {
    let mut t = app();
    t.press("space").press("f");
    assert_eq!(t.runtime().pending_keys().len(), 2);
    t.press("s");
    assert_eq!(t.app().log, [Msg::Save]);
    assert!(t.runtime().pending_keys().is_empty());
}

#[test]
fn which_key_shows_continuations_and_group_then_goes_away() {
    let mut t = app();
    assert!(!t.render().unwrap().contains("goto"));
    t.press("g");
    let pending: Vec<String> = t
        .runtime()
        .pending_keys()
        .iter()
        .map(ToString::to_string)
        .collect();
    assert_eq!(pending, ["g"]);
    let s = t.render().unwrap();
    assert!(s.contains("g · goto"), "{s}");
    assert!(
        s.contains("g  top") && s.contains("e  end") && s.contains("j  down"),
        "{s}"
    );
    t.assert_snapshot("which_key_goto");
    t.press("e");
    assert_eq!(t.app().log, [Msg::End]);
    let s = t.render().unwrap();
    assert!(!s.contains("goto") && !s.contains("e  end"), "{s}");
}

#[test]
fn nested_prefix_title_names_the_group() {
    let mut t = app();
    t.press("space");
    let s = t.render().unwrap();
    // `space` has no group name; its continuation `f` is the named group.
    assert!(s.contains("f  file"), "{s}");
    t.press("f");
    let s = t.render().unwrap();
    assert!(s.contains("space f · file") && s.contains("s  save"), "{s}");
}

#[test]
fn esc_cancels_and_is_swallowed() {
    let mut t = app();
    t.press("g").press("esc");
    assert!(t.runtime().pending_keys().is_empty());
    assert!(t.app().log.is_empty(), "the esc binding must not fire");
    assert!(!t.render().unwrap().contains("goto"));
    t.press("esc");
    assert_eq!(t.app().log, [Msg::Esc], "without a prefix esc fires");
}

#[test]
fn a_key_that_continues_nothing_cancels_and_is_swallowed() {
    let mut t = app();
    // `q` is bound on its own, yet after `g` it only cancels.
    t.press("g").press("q");
    assert!(t.app().log.is_empty());
    assert!(t.runtime().pending_keys().is_empty());
    assert!(!t.render().unwrap().contains("goto"));
    t.press("q");
    assert_eq!(t.app().log, [Msg::Q]);
}

#[test]
fn a_completed_sequence_leaves_a_clean_slate() {
    let mut t = app();
    // The third `g` starts a fresh sequence instead of extending the finished one.
    t.press("g").press("g").press("g");
    assert_eq!(t.app().log, [Msg::Top]);
    assert_eq!(t.runtime().pending_keys().len(), 1);
}

#[test]
fn a_focused_list_does_not_eat_the_second_key() {
    let mut t = app();
    assert_eq!(t.focused(), Some("items"));
    t.press("j");
    assert_eq!(t.app().picked, 1, "alone, j moves the list");
    t.press("g").press("j");
    assert_eq!(t.app().log.last(), Some(&Msg::GoJ));
    assert_eq!(t.app().picked, 1, "the list did not move");
}

#[test]
fn sequences_are_inert_under_a_modal() {
    let mut t = app();
    t.press("m");
    assert!(t.app().modal);
    t.press("g").press("g");
    assert_eq!(t.app().log, [Msg::OpenModal]);
    assert!(t.runtime().pending_keys().is_empty());
    assert!(!t.render().unwrap().contains("goto"));
}

#[test]
fn tab_while_pending_cancels_without_moving_focus() {
    let mut t = app();
    t.press("g").press("tab");
    assert!(t.runtime().pending_keys().is_empty());
    assert_eq!(t.focused(), Some("items"));
}
