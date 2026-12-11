//! Text-owner key routing (issue #352): printable keys to the owner, the rest to the
//! focused widget and app keymap first, plus unit-level `route()` checks.
use cascivo_tui::prelude::*;
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
use ratatui::layout::Rect;

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    /// The list consumed a navigation key.
    List(KeyCode),
    /// The owner (any kind) saw this key.
    Owner(KeyCode, KeyModifiers),
    /// The focused editing widget saw this key.
    Edit(KeyCode),
    AppEsc,
    AppX,
    AppCtrlJ,
}

/// A list-like widget: `j`/`k` and the arrows navigate. It is not a text owner.
struct List;

impl Widget<Msg> for List {
    fn render(&self, _: Rect, _: &mut Buffer, _: &RenderCx<'_>) {}
    fn focusable(&self) -> bool {
        true
    }
    fn on_key(&self, key: &KeyEvent) -> Option<Msg> {
        let plain = !key.modifiers.contains(KeyModifiers::CONTROL);
        (plain
            && matches!(
                key.code,
                KeyCode::Char('j' | 'k') | KeyCode::Down | KeyCode::Up
            ))
        .then_some(Msg::List(key.code))
    }
}

/// An editing widget: a text owner while focused.
struct Edit;

impl Widget<Msg> for Edit {
    fn render(&self, _: Rect, _: &mut Buffer, _: &RenderCx<'_>) {}
    fn focusable(&self) -> bool {
        true
    }
    fn owns_text(&self) -> bool {
        true
    }
    fn on_key(&self, key: &KeyEvent) -> Option<Msg> {
        matches!(key.code, KeyCode::Char(_) | KeyCode::Backspace).then(|| Msg::Edit(key.code))
    }
}

fn owner_node(id: &str) -> Node<Msg> {
    Node::from(text(id))
        .id(id)
        .owns_text(|k| Some(Msg::Owner(k.code, k.modifiers)))
}

#[derive(Clone, Copy)]
enum View {
    /// Focused list, explicit owner above it.
    ListAndOwner,
    /// Two focusable widgets (a list and an `Edit`), no explicit owner.
    ListAndEdit,
    /// Page owner after a modal that has its own owner.
    Modal,
}

struct Demo {
    view: View,
    log: Vec<Msg>,
}

impl App for Demo {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        self.log.push(m);
        Cmd::None
    }
    fn view(&self) -> Node<Msg> {
        match self.view {
            View::ListAndOwner => col(
                "",
                [owner_node("filter"), Node::leaf("h-3", List).id("list")],
            ),
            View::ListAndEdit => col(
                "",
                [
                    Node::leaf("h-1", List).id("list"),
                    Node::leaf("h-1", Edit).id("edit"),
                ],
            ),
            View::Modal => col(
                "",
                [
                    Node::leaf("h-1", List).id("page-list"),
                    col(
                        "h-4 w-10 border",
                        [owner_node("inside"), Node::leaf("h-1", List).id("m-list")],
                    )
                    .id("dialog")
                    .trap(|_| None)
                    .overlay(Placement::Center),
                    owner_node("outside"),
                ],
            ),
        }
    }
    fn keys(&self) -> Keymap<Msg> {
        Keymap::new()
            .bind("esc", "back", Msg::AppEsc)
            .bind("x", "x", Msg::AppX)
            .bind("ctrl+j", "cj", Msg::AppCtrlJ)
    }
}

fn app(view: View) -> TestApp<Demo> {
    TestApp::new(Demo { view, log: vec![] }, 30, 10)
}

fn owner(c: char) -> Msg {
    Msg::Owner(KeyCode::Char(c), KeyModifiers::NONE)
}

#[test]
fn printable_keys_go_to_the_owner_even_when_the_list_would_take_them() {
    let mut t = app(View::ListAndOwner);
    assert_eq!(t.focused(), Some("list"));
    t.press("j").press("k");
    assert_eq!(t.app().log, [owner('j'), owner('k')]);
}

#[test]
fn arrows_still_reach_the_focused_list() {
    let mut t = app(View::ListAndOwner);
    t.press("down").press("up");
    assert_eq!(
        t.app().log,
        [Msg::List(KeyCode::Down), Msg::List(KeyCode::Up)]
    );
}

#[test]
fn a_key_the_list_declines_reaches_the_owner_last() {
    let mut t = app(View::ListAndOwner);
    t.press("backspace");
    assert_eq!(
        t.app().log,
        [Msg::Owner(KeyCode::Backspace, KeyModifiers::NONE)]
    );
}

#[test]
fn esc_reaches_the_app_keymap_before_the_owner() {
    let mut t = app(View::ListAndOwner);
    t.press("esc");
    assert_eq!(t.app().log, [Msg::AppEsc]);
}

#[test]
fn ctrl_chords_are_not_text_and_are_not_sent_to_the_owner_first() {
    let mut t = app(View::ListAndOwner);
    t.press("ctrl+j");
    assert_eq!(t.app().log, [Msg::AppCtrlJ], "keymap, not the owner");
}

#[test]
fn shift_letters_are_printable() {
    let mut t = app(View::ListAndOwner);
    t.press("shift+j").type_text("K");
    let log = &t.app().log;
    assert_eq!(log.len(), 2, "{log:?}");
    assert!(
        log.iter()
            .all(|m| matches!(m, Msg::Owner(KeyCode::Char('J' | 'j' | 'K'), _))),
        "shifted letters are typed text, not list navigation: {log:?}"
    );
}

#[test]
fn under_a_modal_only_owners_inside_it_count() {
    let mut t = app(View::Modal);
    // Focus is trapped in the dialog; "outside" is later in tree order and would win
    // without the modal scope.
    t.press("a");
    let log = &t.app().log;
    assert_eq!(log.len(), 1);
    assert!(
        matches!(log.first(), Some(Msg::Owner(KeyCode::Char('a'), _))),
        "got {log:?}"
    );
    // Prove which owner: the tree-level lookup, scoped like the runtime does it.
    let view = t.app().view();
    let modal = view.active_modal().expect("modal");
    assert_eq!(modal.text_owner().and_then(Node::focus_id), Some("inside"));
    assert_eq!(view.text_owner().and_then(Node::focus_id), Some("outside"));
}

#[test]
fn a_focused_text_widget_gets_printables_before_an_app_binding_on_the_same_char() {
    let mut t = app(View::ListAndEdit);
    t.press("tab"); // list -> edit
    assert_eq!(t.focused(), Some("edit"));
    t.press("x");
    assert_eq!(t.app().log, [Msg::Edit(KeyCode::Char('x'))]);
    // Not focused: the keymap binding applies again.
    t.press("shift+tab").press("x");
    assert_eq!(t.focused(), Some("list"));
    assert_eq!(t.app().log.last(), Some(&Msg::AppX));
}

#[test]
fn a_focused_widget_declining_esc_falls_through_to_the_keymap() {
    let mut t = app(View::ListAndEdit);
    t.press("tab").press("esc");
    assert_eq!(t.app().log, [Msg::AppEsc]);
}

// -- route() unit level ---------------------------------------------------------------

fn key(code: KeyCode, mods: KeyModifiers) -> KeyEvent {
    KeyEvent::new(code, mods)
}

fn route_of(
    root: &Node<Msg>,
    focused: Option<&str>,
    keymap: &Keymap<Msg>,
    k: &KeyEvent,
) -> Dispatch<Msg> {
    route(
        k,
        &Route {
            root,
            focused: focused.and_then(|id| root.find(id)),
            keymap,
            pending: &[],
        },
    )
}

#[test]
fn route_prefers_owner_for_printables_and_list_for_arrows() {
    let root = Demo {
        view: View::ListAndOwner,
        log: vec![],
    }
    .view();
    let km = Keymap::new().bind("x", "x", Msg::AppX);
    let none = KeyModifiers::NONE;
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Char('j'), none)),
        Dispatch::Msg(owner('j'))
    );
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Char('x'), none)),
        Dispatch::Msg(owner('x')),
        "owner beats the keymap on a printable"
    );
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Down, none)),
        Dispatch::Msg(Msg::List(KeyCode::Down))
    );
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Backspace, none)),
        Dispatch::Msg(Msg::Owner(KeyCode::Backspace, none))
    );
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Tab, none)),
        Dispatch::FocusNext,
        "focus movement comes before the owner's non-printable fallback"
    );
    assert_eq!(
        route_of(
            &root,
            Some("list"),
            &km,
            &key(KeyCode::Tab, KeyModifiers::SHIFT)
        ),
        Dispatch::FocusPrev
    );
}

#[test]
fn route_without_an_owner_is_the_plain_layering() {
    let root: Node<Msg> = col("", [Node::leaf("h-3", List).id("list")]);
    let km = Keymap::new().bind("x", "x", Msg::AppX);
    let none = KeyModifiers::NONE;
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Char('j'), none)),
        Dispatch::Msg(Msg::List(KeyCode::Char('j')))
    );
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Char('x'), none)),
        Dispatch::Msg(Msg::AppX)
    );
    assert_eq!(
        route_of(&root, Some("list"), &km, &key(KeyCode::Char('z'), none)),
        Dispatch::Unhandled
    );
    assert_eq!(
        route_of(
            &root,
            None,
            &km,
            &key(KeyCode::Char('x'), KeyModifiers::ALT)
        ),
        Dispatch::Unhandled,
        "alt+x is not the bound `x`"
    );
}

#[test]
fn route_modal_skips_the_keymap_and_scopes_the_owner() {
    let root = Demo {
        view: View::Modal,
        log: vec![],
    }
    .view();
    let km = Keymap::new().bind("q", "q", Msg::AppX);
    let none = KeyModifiers::NONE;
    let r = Route {
        root: &root,
        focused: root.find("m-list"),
        keymap: &km,
        pending: &[],
    };
    assert_eq!(r.text_owner().and_then(Node::focus_id), Some("inside"));
    assert_eq!(
        route(&key(KeyCode::Char('q'), none), &r),
        Dispatch::Msg(owner('q')),
        "owner takes it; the app keymap is off under a modal"
    );
    assert_eq!(
        route(&key(KeyCode::Char('z'), KeyModifiers::CONTROL), &r),
        Dispatch::Msg(Msg::Owner(KeyCode::Char('z'), KeyModifiers::CONTROL)),
        "a ctrl chord is not printable: it reaches the owner only as the last resort"
    );
}

#[test]
fn is_printable_rules() {
    use cascivo_tui::keys::is_printable;
    let p = |c, m| is_printable(&key(KeyCode::Char(c), m));
    assert!(p('a', KeyModifiers::NONE));
    assert!(p('A', KeyModifiers::SHIFT));
    assert!(!p('a', KeyModifiers::CONTROL));
    assert!(!p('a', KeyModifiers::ALT));
    assert!(!p('a', KeyModifiers::SUPER));
    assert!(!is_printable(&key(KeyCode::Enter, KeyModifiers::NONE)));
}
