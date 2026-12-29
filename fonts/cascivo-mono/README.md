# Cascivo Mono

Monospaced sibling of [Cascivo Sans](../cascivo-sans/README.md): variable `wght` 100-900 and `opsz` 8-48,
upright and italic, licensed under the [SIL OFL 1.1](./OFL.txt). Not on npm; the files are in `fonts/`.

| File                                 | Use                                                  |
| ------------------------------------ | ---------------------------------------------------- |
| `CascivoMono-<Style>.ttf`            | install on a system: terminals, editors              |
| `CascivoMono[opsz,wght].ttf`         | install on a system, apps with variable-font support |
| `CascivoMono[opsz,wght].woff2`       | web, full coverage                                   |
| `CascivoMono-Latin[opsz,wght].woff2` | web, Latin + box drawing, blocks, Powerline, `≤ ≥ ≠` |

The italic has the same files under `CascivoMono-Italic…`, with `font-style: italic` in its `@font-face`.

A release zip (`ttf/`, `woff2/`, `OFL.txt`) comes from `python3 -I scripts/fonts/release-zip.py`.

## Install

- **macOS:** open the TTFs in Font Book, Install.
- **Windows:** right-click the TTFs, Install for all users.
- **Linux:** copy them to `~/.local/share/fonts/`, then `fc-cache -f`.

Install the static files or the variable files, not both: they share the family name. The static files work
everywhere; variable-font support differs by app.

## Web

```css
@font-face {
  font-family: 'Cascivo Mono';
  src: url('CascivoMono[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
  unicode-range: U+100-1FFF, U+20A0-20BF;
}
@font-face {
  font-family: 'Cascivo Mono';
  src: url('CascivoMono-Italic[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-style: italic;
  font-display: swap;
  unicode-range: U+100-1FFF, U+20A0-20BF;
}
@font-face {
  font-family: 'Cascivo Mono';
  src: url('CascivoMono-Latin[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
  unicode-range:
    U+0-FF, U+131, U+152-153, U+2C6, U+2DA, U+2DC, U+2000-209F, U+20AC, U+2100-2BFF, U+E0B0-E0B3;
}
@font-face {
  font-family: 'Cascivo Mono';
  src: url('CascivoMono-Italic-Latin[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-style: italic;
  font-display: swap;
  unicode-range:
    U+0-FF, U+131, U+152-153, U+2C6, U+2DA, U+2DC, U+2000-209F, U+20AC, U+2100-2BFF, U+E0B0-E0B3;
}

code {
  font-family: 'Cascivo Mono', ui-monospace, monospace;
  font-optical-sizing: auto; /* opsz follows font-size in px */
  /* or pin it: font-variation-settings: 'opsz' 14; */
}
```

Keep this order. The browser takes the last rule that fits a character, so the Latin file serves
everything it can, and the full file is downloaded only when a page has a letter beyond Latin-1 (Polish,
Turkish, Vietnamese, Greek, Cyrillic). Signs that only the full file has, such as `●`, come from the system
font; to use them too, serve the full file alone, without `unicode-range`.

Optional features, set with `font-feature-settings`:

- `zero` (or `cv01`): slashed zero; the default is dotted.
- `cv02` single-storey a, `cv03` tailed f, `cv04` tailed l without a serif, `cv05` slabbed l.
- `ss03`: joined operators, `-> <- <-> => <=> == === != !== <= >=`. Every character keeps its own cell.
- `ss04`: the joined arrows and comparisons of `ss03`, and 45 more pairs set closer. Off by default; every character keeps its own cell.

`calt` is on by default and only moves the two halves of `== => -> <= >= && //` closer together inside their
cells; turn it off with `font-feature-settings: 'calt' 0`. `ss03` and `ss04` are opt-in. There are no `liga` or
`dlig` substitutions.

## Drawn ligatures (`ss04`)

Enable `font-feature-settings: 'ss04' 1` for connected shapes. Cursor movement, selection and column counts stay
those of plain text: every output glyph keeps its 600-unit advance. Longer runs are left alone.

```text
Arrows:       -> => <- <-> <=> ->> --> ==>
Comparison:   == === != !== <= >= <>
Shifts:       << >> <<< >>>
Ranges:       .. ... ..<
Null safety:  ?? ?. ?:
Increment:    ++ ** +++ ***
Comments:     // /// /* */ <!--
Assignment:   += -= *= /= := ::= ||= &&=
Cons:         :: :::
Logic:        || ||| && |> <|
Dashes:       -- ---
Web:          www %%
Tilde arrows: <~~ ~> <~
```

## Developer icons (Nerd Fonts)

39 signs on the standard Nerd Fonts codepoints, beside the Powerline shapes at U+E0A0-E0A2 and U+E0B0-E0B3. They are
in the full upright and italic fonts, not the Latin web slices. Language and product logos are not included: a
terminal takes them from its fallback icon font.
For web use, serve the full file without a `unicode-range` that excludes Private Use Area codepoints.

| Range         | Contents                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `U+E0A0-E0A3` | Powerline: branch, line number, lock, column number                                                                                                   |
| `U+E0B0-E0B7` | Powerline dividers: triangles and half discs, solid and thin                                                                                          |
| `U+E613-E760` | Folder, home, git branch, terminal (4 codepoints of other icon sets)                                                                                  |
| `U+F002-F1EB` | Font Awesome: search, check, cross, power, gear, home, files, clock, lock, flag, arrows, folders, cloud, bolt, terminal, code, rocket, database, wifi |
| `U+F233`      | Server                                                                                                                                                |
| `U+F401-F419` | Octicons: repo, pull request, commit, branch, merge                                                                                                   |

## Terminals

Install the static `CascivoMono-Regular`, `-Bold`, `-Italic` and `-BoldItalic` TTFs and pick the family
`Cascivo Mono`. Setup for Ghostty, kitty, WezTerm, Alacritty, foot, iTerm2, Terminal.app, Windows Terminal,
VS Code and Zed, with features, prompt symbols and troubleshooting:
[Using Cascivo Mono in the terminal](../../docs/USING-CASCIVO-MONO-IN-THE-TERMINAL.md).

## Editors

```jsonc
// VS Code settings.json
{
  "editor.fontFamily": "'Cascivo Mono', monospace",
  "editor.fontLigatures": false, // or "'ss03', 'zero'"
  "editor.lineHeight": 1.3,
}
```

```jsonc
// Zed settings.json
{
  "buffer_font_family": "Cascivo Mono",
  "buffer_font_features": { "zero": true },
}
```

## Objective benchmark

[Benchmark report](./BENCHMARK.md) compares the merged font with JetBrains Mono, Fira Code, Geist Mono, IBM Plex Mono and Cascadia Code using pinned, hashed inputs. It publishes raw measurements, category winners, an equal-category score and leave-one-category-out sensitivity; it also records the categories Cascivo does not win. The machine-readable result is [benchmark.json](./benchmark.json).

```sh
python3 fonts/cascivo-mono/src/benchmark.py --refs /tmp/refs --nerd-font /tmp/nerdfont/JetBrainsMonoNerdFont-Regular.ttf
```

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
