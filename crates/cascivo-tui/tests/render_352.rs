//! Render fixes and gaps from issue #352: title style, anchored overlays, popup clearing,
//! theme options, custom roles, wide modals, list rows.
use cascivo_tui::prelude::*;
use cascivo_tui::widgets::{Row, list_rows};
use ratatui::{buffer::Buffer, layout::Rect, style::Color, style::Modifier};

type Check = fn(Color) -> bool;

fn draw(n: &Node, w: u16, h: u16, theme: &Theme) -> Buffer {
    let area = Rect::new(0, 0, w, h);
    let mut buf = Buffer::empty(area);
    render(n, area, &mut buf, theme, None).unwrap();
    buf
}

fn line(buf: &Buffer, y: u16) -> String {
    (0..buf.area.width).map(|x| buf[(x, y)].symbol()).collect()
}

#[test]
fn border_title_takes_explicit_border_colour() {
    let t = Theme::default();
    let title_cell = |class: &str| {
        let n: Node = col(class, []).title("T");
        draw(&n, 10, 3, &t)[(2, 0)].clone()
    };
    let plain = title_cell("border");
    assert_eq!(plain.fg, t.color(Role::Accent));
    assert!(plain.modifier.contains(Modifier::BOLD));
    let named = title_cell("border border-danger");
    assert_eq!(named.fg, t.color(Role::Danger));
    assert!(!named.modifier.contains(Modifier::BOLD));
    let thick = title_cell("border border-thick border-danger");
    assert!(thick.modifier.contains(Modifier::BOLD));
}

#[test]
fn placement_at_is_clamped_inside_host() {
    let popup =
        |x, y| -> Node { col("border w-4 h-3", [text("ab").into()]).overlay(Placement::At(x, y)) };
    let host = |p: Node| col("", [text("").into(), p]);
    let b = draw(&host(popup(2, 1)), 12, 8, &Theme::default());
    assert_eq!(b[(2, 1)].symbol(), "┌");
    let b = draw(&host(popup(99, 99)), 12, 8, &Theme::default());
    assert_eq!(b[(8, 5)].symbol(), "┌");
    assert_eq!(b[(11, 7)].symbol(), "┘");
}

#[test]
fn modal_clears_only_its_own_box() {
    let body: Node = col("", [text("hi").into()]);
    let ui: Node = col("", [text("x".repeat(30)).into(), modal("M", body, ())]);
    let ui = {
        let _ = &ui;
        col::<()>(
            "",
            [
                text("x".repeat(30)).into(),
                modal("M", col("", [text("hi").into()]), ()),
            ],
        )
    };
    let b = draw(&ui, 30, 6, &Theme::default());
    assert_eq!(&line(&b, 0)[..5], "xxxxx");
    assert!(line(&b, 2).contains("hi"));
}

#[test]
fn transparent_bg_paints_nothing_and_survives_theme_switch() {
    let t = Theme::default().with_transparent_bg(true);
    assert_eq!(t.color(Role::Bg), Color::Reset);
    assert_ne!(t.color(Role::Surface), Color::Reset);
    let n: Node = col("bg-bg", [text("a").into()]);
    assert_eq!(draw(&n, 3, 1, &t)[(0, 0)].bg, Color::Reset);
    let solid = Theme::default();
    assert_ne!(draw(&n, 3, 1, &solid)[(0, 0)].bg, Color::Reset);
    let mut rt = Runtime::new(NoApp, t, 10, 2);
    rt.apply(Cmd::SetTheme("light".into()), std::time::Duration::ZERO);
    assert_eq!(rt.theme().name(), "light");
    assert!(rt.theme().transparent_bg());
}

struct NoApp;
impl App for NoApp {
    type Msg = ();
    fn update(&mut self, _: ()) -> Cmd<()> {
        Cmd::None
    }
    fn view(&self) -> Node<()> {
        col("", [])
    }
}

#[test]
fn custom_role_quantizes_with_depth() {
    let t = Theme::default().with_custom(0, (160, 90, 220));
    let n: Node = col("text-custom-0 bg-custom-0", [text("a").into()]);
    assert_eq!(draw(&n, 2, 1, &t)[(0, 0)].fg, Color::Rgb(160, 90, 220));
    let cases: [(ColorDepth, Check); 3] = [
        (ColorDepth::Ansi256, |c| matches!(c, Color::Indexed(_))),
        (ColorDepth::Ansi16, |c| {
            !matches!(c, Color::Rgb(..) | Color::Indexed(_) | Color::Reset)
        }),
        (ColorDepth::None, |c| c == Color::Reset),
    ];
    for (d, ok) in cases {
        let q = t.quantize(d);
        assert!(ok(draw(&n, 2, 1, &q)[(0, 0)].fg), "{d:?}");
    }
    // An unset slot falls back to the text colour.
    assert_eq!(t.color(Role::Custom(9)), t.color(Role::Fg));
}

#[test]
fn modal_can_use_wide_and_fractional_widths() {
    let wide =
        |c: &str| -> Node { col("", [modal("M", col("", [text("hi").into()]), ()).class(c)]) };
    let b = draw(&wide("w-9/10"), 100, 5, &Theme::default());
    assert_eq!(line(&b, 1).trim().chars().count(), 90);
    let b = draw(&wide("w-200"), 100, 5, &Theme::default());
    assert_eq!(line(&b, 1).trim().chars().count(), 100);
}

#[test]
fn list_rows_status_secondary_tail() {
    let rows = vec![
        Row::new("api")
            .secondary("crates/api")
            .status("✓11")
            .tail("(3)"),
        Row::new("web").status("✗").tail("(12)"),
    ];
    let n: Node<usize> = list_rows(rows.clone(), 0, |i| i).into();
    // Status column is as wide as the widest cell; secondary is cut first.
    assert_eq!(
        render_to_string(&n, 20, 2).unwrap(),
        "› ✓11 api crate… (3)\n  ✗   web       (12)"
    );
    // Narrow: the secondary goes, then the label is cut; the tail stays whole.
    let s = render_to_string(&n, 12, 2).unwrap();
    assert_eq!(s, "› ✓11 a… (3)\n  ✗   … (12)");
    assert!(s.lines().all(|l| l.ends_with(')')));
}
