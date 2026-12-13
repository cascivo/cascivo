//! Themes: a 15-colour palette per cascivo theme plus colour-depth fallbacks.
//!
//! Palettes live in the generated `theme_gen.rs` (`pnpm tui-kit:generate`). A [`Theme`] turns a
//! [`ClassStyle`] and [`StateFlags`] into a ratatui [`Style`]; [`Theme::quantize`] adapts the
//! palette to 256-colour, 16-colour or monochrome terminals.

use std::sync::OnceLock;

use ratatui::style::{Color, Style};

use crate::class::{ClassStyle, Role};
use crate::theme_gen::{THEME_NAMES, THEMES};

/// Raw generated palette; `colors` is indexed in [`Role::ALL`] order.
pub(crate) struct ThemeData {
    pub(crate) name: &'static str,
    pub(crate) colors: [(u8, u8, u8); 15],
}

/// Terminal colour capability.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
#[non_exhaustive]
pub enum ColorDepth {
    /// 24-bit colour.
    #[default]
    TrueColor,
    /// xterm 256-colour palette.
    Ansi256,
    /// The 16 basic ANSI colours.
    Ansi16,
    /// No colour (`NO_COLOR`): styles keep modifiers only.
    None,
}

impl ColorDepth {
    /// Detects the depth from `NO_COLOR` and `COLORTERM`.
    pub fn from_env() -> Self {
        Self::from_vars(
            std::env::var("NO_COLOR").ok().as_deref(),
            std::env::var("COLORTERM").ok().as_deref(),
        )
    }

    /// Pure form of [`ColorDepth::from_env`]: a non-empty `NO_COLOR` disables colour,
    /// `COLORTERM` of `truecolor`/`24bit` means true colour, anything else 256 colours.
    ///
    /// ```
    /// use cascivo_tui::theme::ColorDepth;
    ///
    /// assert_eq!(ColorDepth::from_vars(Some("1"), Some("truecolor")), ColorDepth::None);
    /// assert_eq!(ColorDepth::from_vars(None, Some("24bit")), ColorDepth::TrueColor);
    /// assert_eq!(ColorDepth::from_vars(None, None), ColorDepth::Ansi256);
    /// ```
    pub fn from_vars(no_color: Option<&str>, colorterm: Option<&str>) -> Self {
        if no_color.is_some_and(|v| !v.is_empty()) {
            return Self::None;
        }
        match colorterm {
            Some("truecolor" | "24bit") => Self::TrueColor,
            _ => Self::Ansi256,
        }
    }
}

/// Interaction state used to pick `focus:`/`selected:`/`disabled:` variants.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct StateFlags {
    /// The node has keyboard focus.
    pub focused: bool,
    /// The pointer is over the node (see [`Runtime::hovered`](crate::Runtime::hovered)).
    pub hovered: bool,
    /// The node is the selected item.
    pub selected: bool,
    /// The node is disabled.
    pub disabled: bool,
}

/// One [`Role::Custom`] slot: a truecolor value, optional per-depth overrides, and optional
/// values for named palettes.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Custom {
    rgb: (u8, u8, u8),
    ansi256: Option<u8>,
    ansi16: Option<Color>,
    per_theme: Vec<(&'static str, Variant)>,
}

/// A [`Custom`] slot's value on one named palette, with optional per-depth overrides that win
/// over the slot's own.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Variant {
    rgb: (u8, u8, u8),
    ansi256: Option<u8>,
    ansi16: Option<Color>,
}

/// A resolved palette at a given colour depth.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Theme {
    name: &'static str,
    colors: [(u8, u8, u8); 15],
    depth: ColorDepth,
    /// App-defined slots for [`Role::Custom`], by index.
    custom: Vec<Option<Custom>>,
    /// Keep the terminal's own background: `Role::Bg` paints nothing.
    transparent: bool,
}

fn all() -> &'static [Theme] {
    static ALL: OnceLock<Vec<Theme>> = OnceLock::new();
    ALL.get_or_init(|| {
        THEMES
            .iter()
            .map(|d| Theme {
                name: d.name,
                colors: d.colors,
                depth: ColorDepth::TrueColor,
                custom: Vec::new(),
                transparent: false,
            })
            .collect()
    })
}

impl Default for Theme {
    /// The `terminal` theme.
    fn default() -> Self {
        Self::by_name("terminal")
            .cloned()
            .unwrap_or_else(|| all()[0].clone())
    }
}

impl Theme {
    /// Looks a theme up by name (`"terminal"`, `"dark"`, …).
    ///
    /// ```
    /// use cascivo_tui::theme::Theme;
    ///
    /// assert!(Theme::by_name("terminal").is_some());
    /// assert!(Theme::by_name("nope").is_none());
    /// ```
    pub fn by_name(name: &str) -> Option<&'static Self> {
        all().iter().find(|t| t.name == name)
    }

    /// Every theme name.
    pub fn names() -> &'static [&'static str] {
        THEME_NAMES
    }

    /// The theme's name.
    pub fn name(&self) -> &'static str {
        self.name
    }

    /// The colour depth this theme renders at.
    pub fn depth(&self) -> ColorDepth {
        self.depth
    }

    /// Returns this palette adapted to `depth`.
    #[must_use]
    pub fn quantize(&self, depth: ColorDepth) -> Self {
        Self {
            depth,
            ..self.clone()
        }
    }

    /// Defines the app colour for [`Role::Custom`]`(n)` (classes `text-custom-N`,
    /// `bg-custom-N`, `border-custom-N`). It is quantized with the rest of the palette and kept
    /// by [`Theme::quantize`]; a theme switch through [`Cmd::SetTheme`](crate::app::Cmd) keeps
    /// it too.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use ratatui::style::Color;
    ///
    /// let t = Theme::default().with_custom(0, (160, 90, 220));
    /// assert_eq!(t.color(Role::Custom(0)), Color::Rgb(160, 90, 220));
    /// assert_ne!(t.quantize(ColorDepth::Ansi16).color(Role::Custom(0)), Color::Rgb(160, 90, 220));
    /// ```
    #[must_use]
    pub fn with_custom(mut self, n: u8, rgb: (u8, u8, u8)) -> Self {
        self.slot(n, rgb).rgb = rgb;
        self
    }

    /// Like [`Theme::with_custom`], with exact fallbacks: `ansi256` is the palette index used
    /// at [`ColorDepth::Ansi256`] and `ansi16` the colour used at [`ColorDepth::Ansi16`], so a
    /// violet can map to `Magenta` instead of the nearest-hue guess.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use ratatui::style::Color;
    ///
    /// let t = Theme::default()
    ///     .with_custom_at(0, (0xa3, 0x71, 0xf7), 141, Color::Magenta)
    ///     .quantize(ColorDepth::Ansi16);
    /// assert_eq!(t.color(Role::Custom(0)), Color::Magenta);
    /// ```
    #[must_use]
    pub fn with_custom_at(mut self, n: u8, rgb: (u8, u8, u8), ansi256: u8, ansi16: Color) -> Self {
        let c = self.slot(n, rgb);
        c.rgb = rgb;
        c.ansi256 = Some(ansi256);
        c.ansi16 = Some(ansi16);
        self
    }

    /// Sets the value of slot `n` while the palette named `theme` (`"light"`, …) is active; any
    /// other palette uses the value from [`Theme::with_custom`]. The choice is made again on
    /// every [`Cmd::SetTheme`](crate::app::Cmd) / `NextTheme` / `PrevTheme`, so a colour tuned for
    /// a dark theme can differ on a light one. A slot never defined gets `rgb` as its base.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use ratatui::style::Color;
    ///
    /// let t = Theme::by_name("dark").unwrap().clone()
    ///     .with_custom(0, (200, 160, 255))
    ///     .with_custom_for("light", 0, (90, 40, 160));
    /// assert_eq!(t.color(Role::Custom(0)), Color::Rgb(200, 160, 255));
    /// let light = t.carry_over_to("light");
    /// assert_eq!(light.color(Role::Custom(0)), Color::Rgb(90, 40, 160));
    /// ```
    #[must_use]
    pub fn with_custom_for(mut self, theme: &'static str, n: u8, rgb: (u8, u8, u8)) -> Self {
        self.variant(theme, n, rgb).rgb = rgb;
        self
    }

    /// [`Theme::with_custom_for`] with exact fallbacks, as [`Theme::with_custom_at`] gives
    /// them: while the palette named `theme` is active, `ansi256` is the index used at
    /// [`ColorDepth::Ansi256`] and `ansi16` the colour at [`ColorDepth::Ansi16`]. Other
    /// palettes keep the slot's own fallbacks, so a light palette can have its own index.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use ratatui::style::Color;
    ///
    /// let t = Theme::by_name("dark").unwrap().clone()
    ///     .with_custom_at(0, (200, 160, 255), 183, Color::LightMagenta)
    ///     .with_custom_at_for("light", 0, (90, 40, 160), 55, Color::Magenta);
    /// let at256 = |t: &Theme| t.quantize(ColorDepth::Ansi256).color(Role::Custom(0));
    /// assert_eq!(at256(&t), Color::Indexed(183));
    /// assert_eq!(at256(&t.carry_over_to("light")), Color::Indexed(55));
    /// ```
    #[must_use]
    pub fn with_custom_at_for(
        mut self,
        theme: &'static str,
        n: u8,
        rgb: (u8, u8, u8),
        ansi256: u8,
        ansi16: Color,
    ) -> Self {
        let v = self.variant(theme, n, rgb);
        v.rgb = rgb;
        v.ansi256 = Some(ansi256);
        v.ansi16 = Some(ansi16);
        self
    }

    fn variant(&mut self, theme: &'static str, n: u8, rgb: (u8, u8, u8)) -> &mut Variant {
        let c = self.slot(n, rgb);
        let i = match c.per_theme.iter().position(|(t, _)| *t == theme) {
            Some(i) => i,
            None => {
                c.per_theme.push((
                    theme,
                    Variant {
                        rgb,
                        ansi256: None,
                        ansi16: None,
                    },
                ));
                c.per_theme.len() - 1
            }
        };
        &mut c.per_theme[i].1
    }

    /// This theme's colour settings on the built-in palette `name`; `self` when unknown.
    #[must_use]
    pub fn carry_over_to(&self, name: &str) -> Self {
        Self::by_name(name).map_or_else(|| self.clone(), |b| self.carry_over(b))
    }

    fn slot(&mut self, n: u8, rgb: (u8, u8, u8)) -> &mut Custom {
        let i = usize::from(n);
        if self.custom.len() <= i {
            self.custom.resize(i + 1, None);
        }
        self.custom[i].get_or_insert(Custom {
            rgb,
            ansi256: None,
            ansi16: None,
            per_theme: Vec::new(),
        })
    }

    /// Keeps the terminal's own background (`true`): `bg-bg` and the screen background paint
    /// nothing (`Color::Reset`), so a transparent or custom terminal background shows through.
    /// Surfaces (`bg-surface`, `bg-surface2`, …) are still painted. Kept across theme switches.
    #[must_use]
    pub fn with_transparent_bg(mut self, on: bool) -> Self {
        self.transparent = on;
        self
    }

    /// Whether the terminal's own background is kept.
    pub fn transparent_bg(&self) -> bool {
        self.transparent
    }

    /// The same colour settings (custom slots, transparent background) on palette `base`.
    #[must_use]
    pub(crate) fn carry_over(&self, base: &Self) -> Self {
        Self {
            custom: self.custom.clone(),
            transparent: self.transparent,
            ..base.clone()
        }
    }

    /// The role's colour at this theme's depth.
    pub fn color(&self, role: Role) -> Color {
        let rgb = match role {
            Role::Bg if self.transparent => return Color::Reset,
            Role::Custom(n) => match self.custom.get(usize::from(n)).and_then(Option::as_ref) {
                Some(c) => {
                    let v = c
                        .per_theme
                        .iter()
                        .find(|(t, _)| *t == self.name)
                        .map(|(_, v)| v);
                    match self.depth {
                        ColorDepth::Ansi256 => {
                            if let Some(i) = v.and_then(|v| v.ansi256).or(c.ansi256) {
                                return Color::Indexed(i);
                            }
                        }
                        ColorDepth::Ansi16 => {
                            if let Some(col) = v.and_then(|v| v.ansi16).or(c.ansi16) {
                                return col;
                            }
                        }
                        _ => {}
                    }
                    v.map_or(c.rgb, |v| v.rgb)
                }
                None => self.colors[5],
            },
            _ => self.colors[Role::ALL.iter().position(|x| *x == role).unwrap_or(0)],
        };
        let (r, g, b) = rgb;
        match self.depth {
            ColorDepth::TrueColor => Color::Rgb(r, g, b),
            ColorDepth::Ansi256 => Color::Indexed(to_256(r, g, b)),
            ColorDepth::Ansi16 => to_16(r, g, b),
            ColorDepth::None => Color::Reset,
        }
    }

    pub(crate) fn resolve(cs: &ClassStyle, st: StateFlags) -> ClassStyle {
        let mut out = cs.clone();
        // Later overlays win: disabled < selected < hover < focus.
        for (on, v) in [
            (st.disabled, &cs.disabled),
            (st.selected, &cs.selected),
            (st.hovered, &cs.hover),
            (st.focused, &cs.focus),
        ] {
            if let (true, Some(v)) = (on, v) {
                out = out.merge(v);
            }
        }
        out
    }

    /// The text style (fg, bg, modifiers) for `cs` in state `st`.
    ///
    /// ```
    /// use cascivo_tui::class::parse;
    /// use cascivo_tui::theme::{StateFlags, Theme};
    ///
    /// let cs = parse("text-muted focus:text-accent").unwrap();
    /// let t = Theme::default();
    /// let on = StateFlags { focused: true, ..StateFlags::default() };
    /// assert_ne!(t.style_for(&cs, on).fg, t.style_for(&cs, StateFlags::default()).fg);
    /// ```
    pub fn style_for(&self, cs: &ClassStyle, st: StateFlags) -> Style {
        let m = Self::resolve(cs, st);
        let mut style = Style::default().add_modifier(m.modifiers);
        if let Some(r) = m.fg {
            style = style.fg(self.color(r));
        }
        if let Some(r) = m.bg {
            style = style.bg(self.color(r));
        }
        style
    }

    /// The border colour style: `border-<role>` if given, else `border_strong` when focused,
    /// else `border`.
    pub fn border_style(&self, cs: &ClassStyle, st: StateFlags) -> Style {
        let m = Self::resolve(cs, st);
        let role = m.border_color.unwrap_or(if st.focused {
            Role::BorderStrong
        } else {
            Role::Border
        });
        Style::default().fg(self.color(role))
    }
}

/// Nearest xterm-256 index: best of the 6x6x6 cube and the 24-step gray ramp.
fn to_256(r: u8, g: u8, b: u8) -> u8 {
    const LEVELS: [i32; 6] = [0, 95, 135, 175, 215, 255];
    let near = |v: u8| {
        (0..6)
            .min_by_key(|&i| (LEVELS[i] - i32::from(v)).abs())
            .unwrap_or(0)
    };
    let (ci, cj, ck) = (near(r), near(g), near(b));
    let cube = [LEVELS[ci], LEVELS[cj], LEVELS[ck]];
    let gi = (0..24)
        .min_by_key(|&i| {
            let v = 8 + 10 * i;
            dist((r, g, b), (v, v, v))
        })
        .unwrap_or(0);
    let gv = 8 + 10 * gi;
    let cube_d = dist((r, g, b), (cube[0], cube[1], cube[2]));
    if dist((r, g, b), (gv, gv, gv)) < cube_d {
        232 + u8::try_from(gi).unwrap_or(0)
    } else {
        16 + u8::try_from(36 * ci + 6 * cj + ck).unwrap_or(0)
    }
}

fn dist(a: (u8, u8, u8), b: (i32, i32, i32)) -> i32 {
    let d = |x: u8, y: i32| (i32::from(x) - y).pow(2);
    d(a.0, b.0) + d(a.1, b.1) + d(a.2, b.2)
}

/// Nearest of the 16 basic colours (xterm values) by RGB distance.
fn to_16(r: u8, g: u8, b: u8) -> Color {
    const BASIC: [((i32, i32, i32), Color); 16] = [
        ((0, 0, 0), Color::Black),
        ((205, 0, 0), Color::Red),
        ((0, 205, 0), Color::Green),
        ((205, 205, 0), Color::Yellow),
        ((0, 0, 238), Color::Blue),
        ((205, 0, 205), Color::Magenta),
        ((0, 205, 205), Color::Cyan),
        ((229, 229, 229), Color::Gray),
        ((127, 127, 127), Color::DarkGray),
        ((255, 0, 0), Color::LightRed),
        ((0, 255, 0), Color::LightGreen),
        ((255, 255, 0), Color::LightYellow),
        ((92, 92, 255), Color::LightBlue),
        ((255, 0, 255), Color::LightMagenta),
        ((0, 255, 255), Color::LightCyan),
        ((255, 255, 255), Color::White),
    ];
    // A saturated colour keeps its hue: pick the closest-hue chromatic entry, using RGB distance
    // only to choose between its normal and bright variants.
    let chromatic = r.max(g).max(b) - r.min(g).min(b) > 48;
    let hue = hue_of((i32::from(r), i32::from(g), i32::from(b)));
    BASIC
        .iter()
        .filter(|(c, _)| !chromatic || *c != (c.0, c.0, c.0))
        .min_by_key(|(c, _)| {
            let d = dist((r, g, b), *c);
            if chromatic {
                let dh = (hue - hue_of(*c)).abs();
                i64::from(dh.min(360 - dh)) * 1_000_000 + i64::from(d)
            } else {
                i64::from(d)
            }
        })
        .map_or(Color::Reset, |(_, name)| *name)
}

/// Hue in whole degrees (0..360) of a non-gray RGB triple.
fn hue_of((r, g, b): (i32, i32, i32)) -> i32 {
    let (mx, mn) = (r.max(g).max(b), r.min(g).min(b));
    let d = (mx - mn).max(1);
    let h = if mx == r {
        60 * (g - b) / d
    } else if mx == g {
        120 + 60 * (b - r) / d
    } else {
        240 + 60 * (r - g) / d
    };
    h.rem_euclid(360)
}

#[cfg(test)]
mod tests {
    #[test]
    fn custom_per_depth_override_maps_violet_to_magenta() {
        let t = Theme::default().with_custom(0, (0xa3, 0x71, 0xf7));
        assert_eq!(
            t.quantize(ColorDepth::Ansi16).color(Role::Custom(0)),
            Color::LightBlue
        );
        let t = Theme::default().with_custom_at(0, (0xa3, 0x71, 0xf7), 141, Color::Magenta);
        assert_eq!(
            t.quantize(ColorDepth::Ansi16).color(Role::Custom(0)),
            Color::Magenta
        );
        assert_eq!(
            t.quantize(ColorDepth::Ansi256).color(Role::Custom(0)),
            Color::Indexed(141)
        );
        assert_eq!(t.color(Role::Custom(0)), Color::Rgb(0xa3, 0x71, 0xf7));
    }

    #[test]
    fn custom_per_palette_fallbacks() {
        let t = Theme::by_name("dark")
            .unwrap()
            .clone()
            .with_custom_at(2, (1, 2, 3), 100, Color::Blue)
            .with_custom_at_for("light", 2, (9, 8, 7), 200, Color::Red);
        let at = |t: &Theme, d| t.quantize(d).color(Role::Custom(2));
        assert_eq!(at(&t, ColorDepth::Ansi256), Color::Indexed(100));
        assert_eq!(at(&t, ColorDepth::Ansi16), Color::Blue);
        let l = t.carry_over_to("light");
        assert_eq!(at(&l, ColorDepth::Ansi256), Color::Indexed(200));
        assert_eq!(at(&l, ColorDepth::Ansi16), Color::Red);
        assert_eq!(l.color(Role::Custom(2)), Color::Rgb(9, 8, 7));
        // A palette value without its own fallbacks keeps the slot's.
        let m = t
            .with_custom_for("light", 2, (4, 4, 4))
            .carry_over_to("light");
        assert_eq!(at(&m, ColorDepth::Ansi256), Color::Indexed(200));
        let k = Theme::by_name("dark")
            .unwrap()
            .clone()
            .with_custom_at(3, (1, 2, 3), 100, Color::Blue)
            .with_custom_for("light", 3, (4, 4, 4))
            .carry_over_to("light");
        assert_eq!(
            k.quantize(ColorDepth::Ansi256).color(Role::Custom(3)),
            Color::Indexed(100)
        );
    }

    #[test]
    fn custom_per_palette_value_follows_theme_switch() {
        let t = Theme::by_name("dark")
            .unwrap()
            .clone()
            .with_custom(1, (1, 2, 3))
            .with_custom_for("light", 1, (9, 8, 7));
        assert_eq!(t.color(Role::Custom(1)), Color::Rgb(1, 2, 3));
        let l = t.carry_over_to("light");
        assert_eq!(l.name(), "light");
        assert_eq!(l.color(Role::Custom(1)), Color::Rgb(9, 8, 7));
        assert_eq!(
            l.carry_over_to("dark").color(Role::Custom(1)),
            Color::Rgb(1, 2, 3)
        );
    }

    use super::*;
    use crate::class::parse;
    use ratatui::style::Modifier;

    #[test]
    fn unknown_theme_is_none_and_default_is_terminal() {
        assert!(Theme::by_name("nope").is_none());
        assert_eq!(Theme::default().name(), "terminal");
        assert!(Theme::names().contains(&"terminal"));
    }

    #[test]
    fn terminal_accent_is_phosphor_green() {
        assert_eq!(
            Theme::default().color(Role::Accent),
            Color::Rgb(96, 229, 107)
        );
    }

    #[test]
    fn depth_from_vars() {
        use ColorDepth::*;
        assert_eq!(ColorDepth::from_vars(Some("1"), Some("truecolor")), None);
        assert_eq!(ColorDepth::from_vars(Some(""), Some("24bit")), TrueColor);
        assert_eq!(
            ColorDepth::from_vars(Option::None, Some("truecolor")),
            TrueColor
        );
        assert_eq!(
            ColorDepth::from_vars(Option::None, Some("256color")),
            Ansi256
        );
        assert_eq!(ColorDepth::from_vars(Option::None, Option::None), Ansi256);
    }

    #[test]
    fn ansi16_maps_accent_to_a_named_color() {
        let c = Theme::default()
            .quantize(ColorDepth::Ansi16)
            .color(Role::Accent);
        assert!(
            !matches!(c, Color::Reset | Color::Rgb(..) | Color::Indexed(_)),
            "{c:?}"
        );
        assert!(matches!(c, Color::Green | Color::LightGreen), "{c:?}");
    }

    #[test]
    fn ansi256_uses_cube_and_gray_ramp() {
        assert_eq!(to_256(255, 255, 255), 231);
        assert_eq!(to_256(0, 0, 0), 16);
        assert_eq!(to_256(255, 0, 0), 196);
        assert_eq!(to_256(128, 128, 128), 244);
        let c = Theme::default()
            .quantize(ColorDepth::Ansi256)
            .color(Role::Accent);
        assert!(matches!(c, Color::Indexed(_)));
    }

    #[test]
    fn no_color_resets_colors_but_keeps_modifiers() {
        let t = Theme::default().quantize(ColorDepth::None);
        let cs = parse("text-accent bg-surface bold underline").unwrap();
        let s = t.style_for(&cs, StateFlags::default());
        assert_eq!(s.fg, Some(Color::Reset));
        assert_eq!(s.bg, Some(Color::Reset));
        assert!(
            s.add_modifier
                .contains(Modifier::BOLD | Modifier::UNDERLINED)
        );
    }

    #[test]
    fn focus_variant_applies_only_when_focused() {
        let t = Theme::default();
        let cs = parse("text-muted focus:text-accent focus:bold").unwrap();
        let off = t.style_for(&cs, StateFlags::default());
        let on = t.style_for(
            &cs,
            StateFlags {
                focused: true,
                ..StateFlags::default()
            },
        );
        assert_eq!(off.fg, Some(t.color(Role::Muted)));
        assert_eq!(on.fg, Some(t.color(Role::Accent)));
        assert!(!off.add_modifier.contains(Modifier::BOLD));
        assert!(on.add_modifier.contains(Modifier::BOLD));
    }

    #[test]
    fn variant_order_is_disabled_selected_focus() {
        let t = Theme::default();
        let cs = parse("disabled:text-danger selected:text-info focus:text-success").unwrap();
        let st = |d, s, f| StateFlags {
            disabled: d,
            selected: s,
            focused: f,
            ..StateFlags::default()
        };
        assert_eq!(
            t.style_for(&cs, st(true, true, false)).fg,
            Some(t.color(Role::Info))
        );
        assert_eq!(
            t.style_for(&cs, st(true, true, true)).fg,
            Some(t.color(Role::Success))
        );
        assert_eq!(
            t.style_for(&cs, st(true, false, false)).fg,
            Some(t.color(Role::Danger))
        );
    }

    #[test]
    fn border_style_defaults_and_overrides() {
        let t = Theme::default();
        let plain = parse("border").unwrap();
        let off = StateFlags::default();
        let on = StateFlags {
            focused: true,
            ..off
        };
        assert_eq!(t.border_style(&plain, off).fg, Some(t.color(Role::Border)));
        assert_eq!(
            t.border_style(&plain, on).fg,
            Some(t.color(Role::BorderStrong))
        );
        let red = parse("border border-danger").unwrap();
        assert_eq!(t.border_style(&red, on).fg, Some(t.color(Role::Danger)));
    }

    #[test]
    fn theme_gen_is_current() {
        let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let css = manifest.join("../../scripts/html-kit/build-css.ts");
        let themes = manifest.join("../../packages/themes/src");
        let Ok(src) = std::fs::read_to_string(&css) else {
            eprintln!("skipping theme_gen_is_current: repo sources not present (packaged crate)");
            return;
        };
        assert!(themes.exists(), "packages/themes/src missing");
        let list = src.split("export const THEME_NAMES = [").nth(1).unwrap();
        let list = list.split(']').next().unwrap();
        let expected: Vec<&str> = list.split('\'').skip(1).step_by(2).collect();
        assert!(expected.len() >= 12, "parsed {expected:?}");
        assert_eq!(
            Theme::names(),
            expected.as_slice(),
            "run `pnpm tui-kit:generate`"
        );
        for name in expected {
            assert!(themes.join(format!("{name}.css")).exists(), "{name}.css");
            let t = Theme::by_name(name).unwrap_or_else(|| panic!("no theme {name}"));
            for r in Role::ALL {
                assert!(matches!(t.color(r), Color::Rgb(..)), "{name} {r:?}");
            }
        }
    }
}
