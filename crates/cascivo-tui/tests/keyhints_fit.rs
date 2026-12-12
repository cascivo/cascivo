//! Key hints fit the width: whole hints drop from the end, pinned ones stay.

use cascivo_tui::prelude::*;

fn h(k: &str, l: &str) -> Hint {
    Hint::new(k, l)
}

#[test]
fn everything_fits_when_there_is_room() {
    let hints = [h("q", "quit"), h("/", "search")];
    assert_eq!(fit_hints(&hints, 17), "q quit · / search");
    assert_eq!(fit_hints(&hints, 80), "q quit · / search");
    assert_eq!(fit_hints(&[], 10), "");
}

#[test]
fn hints_drop_whole_from_the_end() {
    let hints = [h("q", "quit"), h("/", "search"), h("tab", "focus")];
    let full = "q quit · / search · tab focus";
    let w = full.chars().count();
    assert_eq!(fit_hints(&hints, w), full);
    assert_eq!(fit_hints(&hints, w - 1), "q quit · / search");
    assert_eq!(fit_hints(&hints, 17), "q quit · / search");
    assert_eq!(fit_hints(&hints, 16), "q quit");
    assert_eq!(fit_hints(&hints, 6), "q quit");
}

#[test]
fn width_zero_and_too_small_for_the_first_hint() {
    let hints = [h("q", "quit"), h("/", "search")];
    assert_eq!(fit_hints(&hints, 0), "");
    // Nothing is pinned: every hint drops, and what is left is empty rather than a stub.
    assert_eq!(fit_hints(&hints, 3), "");
}

#[test]
fn pinned_hints_survive_and_keep_their_order() {
    let hints = [
        h("esc", "back").pinned(),
        h("q", "quit"),
        h("/", "search"),
        h("?", "help").pinned(),
        h("tab", "focus"),
    ];
    assert_eq!(fit_hints(&hints, 26), "esc back · q quit · ? help");
    assert_eq!(fit_hints(&hints, 25), "esc back · ? help");
    assert_eq!(fit_hints(&hints, 17), "esc back · ? help");
}

#[test]
fn a_dropped_hint_in_the_middle_is_the_last_unpinned_one() {
    let hints = [
        h("a", "one"),
        h("b", "two").pinned(),
        h("c", "three"),
        h("d", "four").pinned(),
    ];
    // Full line is 33 wide: drop `c` first (the last unpinned), then `a`.
    assert_eq!(fit_hints(&hints, 33), "a one · b two · c three · d four");
    assert_eq!(fit_hints(&hints, 25), "a one · b two · d four");
    assert_eq!(fit_hints(&hints, 17), "b two · d four");
}

#[test]
fn only_when_pinned_do_not_fit_is_it_truncated() {
    let hints = [h("esc", "back").pinned(), h("?", "help").pinned()];
    assert_eq!(fit_hints(&hints, 17), "esc back · ? help");
    assert_eq!(fit_hints(&hints, 12), "esc back · …");
    assert_eq!(fit_hints(&hints, 3), "es…");
}

#[test]
fn wide_characters_count_two_cells() {
    // "終了" is four cells: "q 終了" is 6, not 4.
    let hints = [h("q", "終了"), h("/", "検索")];
    assert_eq!(fit_hints(&hints, 15), "q 終了 · / 検索");
    assert_eq!(fit_hints(&hints, 14), "q 終了");
    assert_eq!(fit_hints(&hints, 6), "q 終了");
    assert_eq!(fit_hints(&hints, 5), "");
}

#[test]
fn a_hint_without_a_label_is_just_the_key() {
    assert_eq!(
        fit_hints(&[h("esc", ""), h("q", "quit")], 20),
        "esc · q quit"
    );
}

#[test]
fn keyhints_renders_at_the_actual_width() {
    let km = Keymap::new()
        .bind("q", "quit", 1)
        .bind("/", "search", 2)
        .ambient("ctrl+c", 3);
    let n: Node<i32> = keyhints(&km);
    assert_eq!(
        render_to_string(&n, 40, 1).unwrap(),
        "q quit · / search · tab focus"
    );
    assert_eq!(render_to_string(&n, 20, 1).unwrap(), "q quit · / search");
    assert_eq!(render_to_string(&n, 8, 1).unwrap(), "q quit");
}

#[test]
fn keyhints_keeps_pinned_bindings_when_narrow() {
    let km = Keymap::new()
        .bind("q", "quit", 1)
        .bind("/", "search", 2)
        .bind("esc", "back", 3)
        .pin("q")
        .pin("esc");
    let n: Node<i32> = keyhints(&km);
    assert_eq!(render_to_string(&n, 18, 1).unwrap(), "q quit · esc back");
    // `tab focus` is the first to go; pinned order is bind order.
    assert_eq!(
        render_to_string(&n, 30, 1).unwrap(),
        "q quit · / search · esc back"
    );
}

#[test]
fn hint_bar_has_no_automatic_tab_hint() {
    let n: Node = hint_bar(vec![h("y", "yes"), h("n", "no")]);
    assert_eq!(render_to_string(&n, 40, 1).unwrap(), "y yes · n no");
}

#[test]
fn the_intrinsic_width_is_the_full_line() {
    // In a row, a shrink-0 bar keeps its natural width next to a growing sibling.
    let bar: Node = hint_bar(vec![h("q", "quit"), h("/", "search")]).class("shrink-0");
    let n: Node = row("", [bar, text("body").class("grow").into()]);
    let s = render_to_string(&n, 30, 1).unwrap();
    assert!(s.starts_with("q quit · / search"), "{s}");
}

#[test]
fn it_repaints_when_resized() {
    #[derive(Default)]
    struct A;
    impl App for A {
        type Msg = ();
        fn update(&mut self, (): ()) -> Cmd<()> {
            Cmd::None
        }
        fn view(&self) -> Node<()> {
            hint_bar(vec![h("q", "quit"), h("/", "search")])
        }
    }
    let mut t = TestApp::new(A, 30, 2);
    assert_eq!(
        t.render().unwrap().lines().next(),
        Some("q quit · / search")
    );
    t.resize(10, 2);
    assert_eq!(t.render().unwrap().lines().next(), Some("q quit"));
}
