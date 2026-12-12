//! The keymap help overlay and `help_sections` ordering.

use cascivo_tui::help::help_sections;
use cascivo_tui::prelude::*;

fn titles(s: Vec<HelpSection>) -> Vec<String> {
    s.into_iter().map(|s| s.title).collect()
}

#[test]
fn sections_scoped_on_the_focus_path_come_first_innermost_first() {
    let app = vec![
        HelpSection::new("Global").row("/", "search"),
        HelpSection::new("Outer").row("o", "outer").scope("outer"),
        HelpSection::new("Elsewhere")
            .row("e", "else")
            .scope("other"),
        HelpSection::new("Inner").row("i", "inner").scope("inner"),
        HelpSection::new("Local").row("l", "local"),
    ];
    let km = Keymap::new().bind("q", "quit", ());
    let got = titles(help_sections(app, &km, &["root", "outer", "inner"]));
    assert_eq!(
        got,
        [
            "Inner",
            "Outer",
            "Global",
            "Elsewhere",
            "Local",
            "Keys",
            "Focus",
            "General"
        ]
    );
}

#[test]
fn without_focus_the_given_order_is_kept() {
    let app = vec![
        HelpSection::new("B").row("b", "b").scope("b"),
        HelpSection::new("A").row("a", "a"),
    ];
    let got = titles(help_sections(app, &Keymap::<()>::new(), &[]));
    assert_eq!(got, ["B", "A", "Focus", "General"]);
}

#[test]
fn empty_sections_are_dropped_and_keys_follows_the_keymap() {
    let app = vec![
        HelpSection::new("Empty"),
        HelpSection::new("Full").row("x", "x"),
    ];
    // No bindings: the built-in `Keys` section is empty and dropped as well.
    let got = help_sections(app.clone(), &Keymap::<()>::new(), &[]);
    assert_eq!(titles(got), ["Full", "Focus", "General"]);
    let km = Keymap::new().bind("q", "quit", ()).ambient("ctrl+x", ());
    let got = help_sections(app, &km, &[]);
    let keys = got.iter().find(|s| s.title == "Keys").unwrap();
    assert_eq!(keys.rows, [Hint::new("q", "quit")], "ambient is not listed");
}

#[test]
fn a_scope_that_is_not_on_the_path_does_not_jump() {
    let app = vec![
        HelpSection::new("A").row("a", "a"),
        HelpSection::new("B").row("b", "b").scope("nope"),
    ];
    let got = titles(help_sections(app, &Keymap::<()>::new(), &["root"]));
    assert_eq!(got, ["A", "B", "Focus", "General"]);
}

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    Help,
    Esc,
    Q,
    Pick(usize),
}

#[derive(Default)]
struct Demo {
    log: Vec<Msg>,
    picked: usize,
}

impl App for Demo {
    type Msg = Msg;

    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        self.log.push(m.clone());
        match m {
            Msg::Help => Cmd::ToggleHelp,
            Msg::Pick(i) => {
                self.picked = i;
                Cmd::None
            }
            _ => Cmd::None,
        }
    }

    fn view(&self) -> Node<Msg> {
        col(
            "",
            [
                button("Top", Msg::Q).id("top"),
                col(
                    "",
                    [
                        list(vec!["alpha".into(), "beta".into()], self.picked, Msg::Pick)
                            .id("files"),
                    ],
                )
                .id("pane"),
            ],
        )
    }

    fn keys(&self) -> Keymap<Msg> {
        Keymap::new()
            .bind("?", "help", Msg::Help)
            .bind("esc", "back", Msg::Esc)
            .bind("q", "quit", Msg::Q)
            .bind("g g", "top", Msg::Q)
            .group("g", "goto")
    }

    fn help(&self) -> Vec<HelpSection> {
        vec![
            HelpSection::new("Global").row("/", "search"),
            HelpSection::new("Pane").row("d", "delete").scope("pane"),
        ]
    }
}

fn app() -> TestApp<Demo> {
    TestApp::new(Demo::default(), 80, 24)
}

#[test]
fn toggle_help_shows_the_overlay() {
    let mut t = app();
    assert!(!t.runtime().help_open());
    t.press("?");
    assert!(t.runtime().help_open());
    let s = t.render().unwrap();
    assert!(
        s.contains("Global") && s.contains("/          search") && s.contains("General"),
        "{s}"
    );
    t.assert_snapshot("keymap_help_open");
}

#[test]
fn app_sections_come_before_the_built_ins() {
    let mut t = app();
    t.press("?");
    let s = t.render().unwrap();
    let at = |n: &str| s.lines().position(|l| l.contains(n)).unwrap();
    assert!(at("Global") < at("Keys"), "{s}");
    assert!(
        at("Keys") < at("Focus") && at("Focus") < at("General"),
        "{s}"
    );
}

#[test]
fn the_focused_containers_section_comes_first() {
    let mut t = app();
    // Focus starts on the first focusable: the button, outside `pane`.
    assert_eq!(t.focused(), Some("top"));
    t.press("?");
    let s = t.render().unwrap();
    let at = |n: &str| s.lines().position(|l| l.contains(n)).unwrap();
    assert!(at("Global") < at("Pane"), "unfocused: given order\n{s}");
    t.press("esc");
    assert!(!t.runtime().help_open());
    // `pane` itself joins the ring (it has an id), then the list inside it.
    t.press("tab").press("tab");
    assert_eq!(t.focused(), Some("files"));
    t.press("?");
    let s = t.render().unwrap();
    let at = |n: &str| s.lines().position(|l| l.contains(n)).unwrap();
    assert!(at("Pane") < at("Global"), "focus in pane: Pane first\n{s}");
    assert!(s.contains("d          delete"), "{s}");
    t.assert_snapshot("keymap_help_scoped");
}

#[test]
fn esc_and_question_mark_close_it() {
    let mut t = app();
    t.press("?").press("esc");
    assert!(!t.runtime().help_open());
    t.press("?").press("?");
    assert!(!t.runtime().help_open());
    // Neither close key reached the app: only the opening `?` did, twice.
    assert_eq!(t.app().log, [Msg::Help, Msg::Help]);
}

#[test]
fn other_keys_are_swallowed_while_open() {
    let mut t = app();
    t.press("?");
    t.press("q")
        .press("tab")
        .press("j")
        .press("g")
        .press("enter");
    assert!(t.runtime().help_open());
    assert_eq!(t.app().log, [Msg::Help]);
    assert_eq!(t.focused(), Some("top"), "tab did not move focus");
    assert!(t.runtime().pending_keys().is_empty(), "no sequence started");
    t.press("esc");
    assert!(!t.runtime().help_open());
}

#[test]
fn ctrl_c_still_quits_while_open() {
    let mut t = app();
    t.press("?").press("ctrl+c");
    assert!(t.is_quit());
}

#[test]
fn opening_help_cancels_a_pending_sequence() {
    let mut t = app();
    t.press("g");
    assert_eq!(t.runtime().pending_keys().len(), 1);
    // `?` after `g` continues nothing: it cancels and is swallowed, help stays closed.
    t.press("?");
    assert!(!t.runtime().help_open());
    assert!(t.runtime().pending_keys().is_empty());
}

#[test]
fn help_fits_80x24_with_a_realistic_keymap() {
    let mut t = app();
    t.press("tab").press("tab").press("?");
    let s = t.render().unwrap();
    assert!(s.lines().count() <= 24);
    // The key column is aligned: every row's label starts at the same x.
    let col_of = |label: &str| {
        s.lines()
            .find(|l| l.contains(label))
            .and_then(|l| l.find(label))
            .unwrap()
    };
    assert_eq!(col_of("search"), col_of("delete"));
    assert_eq!(col_of("search"), col_of("help"));
}
