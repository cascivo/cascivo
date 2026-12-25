# Cascivo Mono

Monospaced sibling of [Cascivo Sans](../cascivo-sans/README.md): variable `wght` 100-900 and `opsz` 8-48,
upright only, licensed under the [SIL OFL 1.1](./OFL.txt). Not on npm; the files are in `fonts/`.

| File                                 | Use                                                  |
| ------------------------------------ | ---------------------------------------------------- |
| `CascivoMono[opsz,wght].ttf`         | install on a system, editors, terminals              |
| `CascivoMono[opsz,wght].woff2`       | web, full coverage                                   |
| `CascivoMono-Latin[opsz,wght].woff2` | web, Latin + box drawing, blocks, Powerline, `≤ ≥ ≠` |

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
Optional features: `font-feature-settings: 'zero' 1` for the slashed zero (default is dotted),
`'cv01' 1` for the slashed zero alternate, `'cv02' 1` for single-storey a, `'cv03' 1` for tailed f,
`'cv04' 1` for tailed l.

## Programming ligatures

`calt` is on by default and draws connected shapes for 56 operator sequences — while every glyph
keeps its own 600-unit cell, so cursor movement, selection and column counts are those of plain text.
Longer runs (`====`, `----`, `.....`) are left alone. Turn them off with:

```css
font-feature-settings: 'calt' 0;
```

```jsonc
// VS Code
{ "editor.fontLigatures": false }
```

| Category | Sequences |
| --- | --- |
| Arrows | `-> => <- <-> <=> ->> --> ==>` |
| Comparison | `== === != !== <= >= <>` |
| Shifts | `<< >> <<< >>>` |
| Ranges | `.. ... ..<` |
| Null safety | `?? ?. ?:` |
| Increment | `++ **/ +++ ***` |
| Comments | `// /// /* */ <!--` |
| Assignment | `+= -= *= /= := ::= ||= &&=` |
| Cons | `:: :::` |
| Logic | `\|\| \|\|\| && \|> \<|` |
| Dashes | `-- ---` |
| Web | `www %%` |
| Tilde arrows | `<~~ ~> <~` |

## Developer icons (Nerd Fonts)

113 icons on the standard Nerd Fonts codepoints (verified against JetBrainsMono Nerd Font v3.3.0),
so existing configs work without remapping:

| Range | Contents |
| --- | --- |
| `U+E0A0-E0A3` | Powerline: branch, line-number, lock, globe |
| `U+E0B0-E0B7` | Powerline dividers: solid, thin, half-circle |
| `U+E0C0-E0C1` | Powerline flame dividers |
| `U+E603-E620` | Seti-UI: folder, home, HTML/CSS/JS/Python/Ruby/PHP/Markdown/Config/XML/Haskell/Lua/Rails/Less |
| `U+E646-E8DC` | Devicons: TypeScript, Go, Rust, Java, C++, C#, Swift, Kotlin, Dart, Scala, React, Vue, Angular, Svelte, Django, Laravel, Docker, Kubernetes, Git, GitHub, GitLab, Vim, Neovim, Emacs, VSCode, AWS, Azure, GCP, Terraform, Ansible, Jenkins, Nginx, PostgreSQL, MySQL, Redis, MongoDB, SQLite, Linux, Ubuntu, Debian, Fedora, Arch, macOS, Windows, JSON, Markdown, Bash, npm, Node.js |
| `U+F002-F1EB` | Font Awesome: search, gear, folder, file, arrows, check, terminal, code, rocket, wifi, server, database |
| `U+F401-F419` | Octicons: repo, git-branch, git-commit, git-merge, git-pull-request |

Example prompt segment: ` main` (U+E0A0 branch icon). File listing: ` src/  README.md`.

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
| OS/2 win ascent / descent        | 1222 / 400 (covers stacked accents)                                               |
| x-height / cap height            | 550 / 700                                                                         |
| Box lines                        | light 90, heavy 180, double 2 x 70; overshoot the cell 20 across, 100 up and down |

The cell is the line box (1300 units), so `line-height: 1.3` matches the font's own spacing; use `1` for box-drawing UIs
that must tile vertically. Narrower sibling: [Cascivo Condensed](../cascivo-condensed/NOTES.md). Design history: [NOTES.md](./NOTES.md),
[FONTLOG.md](./FONTLOG.md).
