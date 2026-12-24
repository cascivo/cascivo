# Cascivo Mono

Monospaced sibling of [Cascivo Sans](../cascivo-sans/README.md): variable `wght` 100-900 and `opsz` 8-48,
upright and italic, licensed under the [SIL OFL 1.1](./OFL.txt). Not on npm; the files are in `fonts/`.

| File                                 | Use                                                  |
| ------------------------------------ | ---------------------------------------------------- |
| `CascivoMono[opsz,wght].ttf`         | install on a system, editors, terminals              |
| `CascivoMono[opsz,wght].woff2`       | web, full coverage                                   |
| `CascivoMono-Latin[opsz,wght].woff2` | web, Latin + box drawing, blocks, Powerline, `≤ ≥ ≠` |

The italic has the same files under `CascivoMono-Italic…`, with `font-style: italic` in its `@font-face`.

A release zip (`ttf/`, `woff2/`, `OFL.txt`) comes from `python3 -I scripts/fonts/release-zip.py`.

## Install

- **macOS:** open the TTF in Font Book, Install.
- **Windows:** right-click the TTF, Install for all users.
- **Linux:** copy it to `~/.local/share/fonts/`, then `fc-cache -f`.

Variable-font support differs by app. If an app lists no weights, install static instances (when the zip has them) instead.

## Web

```css
@font-face {
  font-family: 'Cascivo Mono';
  src: url('CascivoMono-Latin[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
  unicode-range:
    U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2013-2014, U+2018-201A,
    U+201C-201E, U+2022, U+2026, U+2039-203A, U+20AC, U+2122, U+2212, U+2260, U+2264-2265,
    U+2500-259F, U+2713, U+2717, U+E0B0-E0B3;
}
@font-face {
  font-family: 'Cascivo Mono';
  src: url('CascivoMono[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
  unicode-range: U+0100-10FFFF; /* the rest: Greek, Cyrillic, Vietnamese... */
}

code {
  font-family: 'Cascivo Mono', ui-monospace, monospace;
  font-optical-sizing: auto; /* opsz follows font-size in px */
  /* or pin it: font-variation-settings: 'opsz' 14; */
}
```

The first range is the slice's cmap (read with fontTools); regenerate it if the slice changes.
Optional features, set with `font-feature-settings`:

- `zero` (or `cv01`): slashed zero; the default is dotted.
- `cv02` single-storey a, `cv03` tailed f, `cv04` tailed l without a serif, `cv05` slabbed l.
- `ss03`: joined operators, `-> <- <-> => <=> == === != !== <= >=`. Every character keeps its own cell.

There are no ligatures. `calt` is on by default and only moves the two halves of `== => -> <= >= && //` closer
together inside their cells; turn it off with `font-feature-settings: 'calt' 0`.

## Editors and terminals

Pick the family `Cascivo Mono`. Weight and variation syntax is per app; check that the app version supports variable fonts.

```jsonc
// VS Code settings.json
{
  "editor.fontFamily": "'Cascivo Mono', monospace",
  "editor.fontLigatures": false,
  "editor.lineHeight": 1.3,
}
```

```toml
# Zed settings
# "buffer_font_family": "Cascivo Mono", "buffer_font_features": { "zero": true }
# Ghostty
font-family = "Cascivo Mono"
font-variation = "wght=400"   # support depends on version; else use a static instance
# Alacritty (alacritty.toml)
[font.normal]
family = "Cascivo Mono"
# kitty
font_family Cascivo Mono
# WezTerm (wezterm.lua)
# config.font = wezterm.font("Cascivo Mono")
```

iTerm2: Settings, Profiles, Text, Font. Terminals that ignore variable axes show the default instance (wght 400, opsz 14).

## Metrics

Read with fontTools from the TTF.

| Property                         | Value                                                                             |
| -------------------------------- | --------------------------------------------------------------------------------- |
| Units per em                     | 1000                                                                              |
| Advance (every spacing glyph)    | 600, at every weight and optical size                                             |
| hhea ascent / descent / line gap | 1000 / -300 / 0                                                                   |
| OS/2 typo ascender / descender   | 1000 / -300, line gap 0                                                           |
| `USE_TYPO_METRICS`               | set                                                                               |
| OS/2 win ascent / descent        | 1222 / 624 (covers stacked accents)                                               |
| x-height / cap height            | 550 / 700                                                                         |
| Box lines                        | light 90, heavy 180, double 2 x 70; overshoot the cell 20 across, 100 up and down |

The cell is the line box (1300 units), so `line-height: 1.3` matches the font's own spacing; use `1` for box-drawing UIs
that must tile vertically. Narrower sibling: [Cascivo Condensed](../cascivo-condensed/NOTES.md). Design history: [NOTES.md](./NOTES.md),
[FONTLOG.md](./FONTLOG.md).
