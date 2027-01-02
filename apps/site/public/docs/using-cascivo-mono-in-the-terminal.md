<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/using-cascivo-mono-in-the-terminal.md
  registry v1.17.0 · generated 2027-01-01
-->

# Using Cascivo Mono in the terminal

Cascivo Mono is the monospaced font of the cascivo font family, and the one to use in a terminal.
Cascivo Sans, Serif and Condensed are proportional: a terminal grid does not work with them.

This guide covers which files to install, how to select the font in each terminal, the optional
OpenType features, and what to check when something looks wrong. For web use and metrics, see the
[Cascivo Mono README](https://github.com/cascivo/cascivo/blob/main/fonts/cascivo-mono/README.md).

## Which files to install

Install the four **static** TTF files. They are one family, `Cascivo Mono`, so a terminal finds the
real bold and the real italic without extra settings.

| File                         | Used for        |
| ---------------------------- | --------------- |
| `CascivoMono-Regular.ttf`    | normal text     |
| `CascivoMono-Bold.ttf`       | bold text       |
| `CascivoMono-Italic.ttf`     | italic text     |
| `CascivoMono-BoldItalic.ttf` | bold and italic |

Thin, Light, Medium and Black exist too, each with an italic. Add them only if you want a lighter or
heavier base weight.

The variable files (`CascivoMono[opsz,wght].ttf` and `CascivoMono-Italic[opsz,wght].ttf`) hold every
weight from 100 to 900. Use them when your terminal supports variable fonts and you want a weight in
between. Install the static files or the variable files, not both: they have the same family name, and
the system can then pick either one.

The WOFF2 files are for web pages. Terminals do not load them.

## Install

All files are in
[`fonts/cascivo-mono/fonts`](https://github.com/cascivo/cascivo/tree/main/fonts/cascivo-mono/fonts)
in the repository. The font is not on npm.

**Linux**

```sh
mkdir -p ~/.local/share/fonts && cd ~/.local/share/fonts
for style in Regular Bold Italic BoldItalic; do
  curl -fLO "https://raw.githubusercontent.com/cascivo/cascivo/main/fonts/cascivo-mono/fonts/CascivoMono-$style.ttf"
done
fc-cache -f
fc-list "Cascivo Mono" family style
```

The last command must list Regular, Bold, Italic and Bold Italic.

**macOS**

```sh
cd ~/Library/Fonts
for style in Regular Bold Italic BoldItalic; do
  curl -fLO "https://raw.githubusercontent.com/cascivo/cascivo/main/fonts/cascivo-mono/fonts/CascivoMono-$style.ttf"
done
```

You can also download the files, open them in Font Book and click Install.

**Windows:** download the four files, select them, right-click and choose Install.

Restart the terminal after the install. Over SSH and in containers, install the font on the machine
that shows the window, not on the remote host.

## Select the font

### Ghostty

`~/.config/ghostty/config`:

```ini
font-family = "Cascivo Mono"
font-size = 14
# Optional: slashed zero and joined operators
font-feature = zero, ss03
```

`ghostty +list-fonts` shows the names Ghostty can see. With the variable files, set the weight with
`font-variation = wght=450`.

### kitty

`~/.config/kitty/kitty.conf`:

```conf
font_family      Cascivo Mono
bold_font        auto
italic_font      auto
bold_italic_font auto
font_size        14.0

# Optional. One line per style: kitty looks features up by PostScript name.
font_features CascivoMono-Regular    +zero +ss03
font_features CascivoMono-Bold       +zero +ss03
font_features CascivoMono-Italic     +zero +ss03
font_features CascivoMono-BoldItalic +zero +ss03
```

`kitten choose-fonts` selects a font interactively, with a preview.

### WezTerm

`~/.wezterm.lua`:

```lua
local wezterm = require 'wezterm'
local config = wezterm.config_builder()

config.font = wezterm.font 'Cascivo Mono'
config.font_size = 14.0
-- Optional
config.harfbuzz_features = { 'zero', 'ss03' }

return config
```

`wezterm ls-fonts` prints the file that WezTerm uses for each style.

### Alacritty

`~/.config/alacritty/alacritty.toml` (Windows: `%APPDATA%\alacritty\alacritty.toml`):

```toml
[font]
size = 14.0

[font.normal]
family = "Cascivo Mono"
style = "Regular"
```

Bold and italic use the same family unless you set another one. Alacritty has no setting for OpenType
features, so you get the default letterforms.

### foot

`~/.config/foot/foot.ini`:

```ini
[main]
font=Cascivo Mono:size=12
# With features:
# font=Cascivo Mono:size=12:fontfeatures=zero=1
```

### iTerm2

Open Settings, Profiles, Text and select **Cascivo Mono** as the font. Then, on the same page:

- Turn on **Draw bold text in bold font** and **Allow italic text**.
- Leave **Built-in Powerline glyphs** on. iTerm2 then draws those symbols to fit its cell.

### Terminal.app

Open Settings, Profiles, Text. Under Font, click Change and select **Cascivo Mono**.

### Windows Terminal

In `settings.json`:

```json
{
  "profiles": {
    "defaults": {
      "font": {
        "face": "Cascivo Mono",
        "size": 12,
        "features": { "zero": 1, "ss03": 1 }
      },
      "intenseTextStyle": "all"
    }
  }
}
```

`features` is optional. `intenseTextStyle` matters: its default, `bright`, only changes the colour of
bold text. `all` also uses the bold font; `bold` uses the bold font and keeps the colour.

### VS Code terminal

```json
{
  "terminal.integrated.fontFamily": "'Cascivo Mono', monospace",
  "terminal.integrated.fontSize": 14,
  "terminal.integrated.fontLigatures.enabled": true,
  "terminal.integrated.fontLigatures.featureSettings": "\"calt\", \"ss03\""
}
```

The two `fontLigatures` lines are optional. You need them only for the joined operators.

### Zed terminal

```json
{
  "terminal": {
    "font_family": "Cascivo Mono",
    "font_size": 14,
    "font_features": { "zero": true, "ss03": true },
    "line_height": "standard"
  }
}
```

`standard` is a line height of 1.3, which is the font's own.

## Optional features

| Feature          | Effect                                                             | Default                         |
| ---------------- | ------------------------------------------------------------------ | ------------------------------- |
| `zero` or `cv01` | slashed zero                                                       | off, the zero is dotted         |
| `cv02`           | single-storey `a`                                                  | off; the italic always has it   |
| `cv03`           | `f` with a tail                                                    | off; the italic always has it   |
| `cv04`           | `l` with a tail and no serif                                       | off                             |
| `cv05`           | `l` with a slab foot                                               | off                             |
| `ss03`           | joined operators: `-> <- <-> => <=> == === != !== <= >=`           | off                             |
| `ss04`           | the arrows and comparisons of `ss03`, and 45 more pairs set closer | off                             |
| `calt`           | moves the halves of `== => -> <= >= && //` closer inside the cells | on, if the terminal supports it |

None of `calt`, `ss03` or `ss04` changes the grid: each character keeps its own cell, so columns stay aligned
and the cursor moves one character at a time. To turn `calt` off, use `-calt` (Ghostty, kitty),
`calt=0` (WezTerm), `"calt": 0` (Windows Terminal) or `"calt": false` (Zed).

## Symbols, prompts and icons

These signs are in the font, one cell wide, so prompts and command-line tools need no other font for
them:

- all box drawing and block elements (U+2500 to U+259F), and all braille patterns, for borders, bars
  and dot graphs;
- the basic Powerline symbols: branch, line number, lock, and the solid and thin triangle separators
  (U+E0A0 to U+E0A2, U+E0B0 to U+E0B3);
- common prompt, status and spinner signs, such as `❯ ➜ ✓ ✗ ✔ ✖ ● ○ ◆ ▶ ⏺ ⎿ ✻`;
- the signs of status lines and lists: Git's ahead and behind `⇡ ⇣ ⇕`, `ℹ ⚠ ⚡ ♥ ≡ ☰ ⧉ ␣`, progress
  `◐ ◓ ◑ ◒ ◌ ◎ ▰ ▱`, and markers such as `✦ ⬢ ⬡ ▪ ▫ ◢ ◣`;
- 39 more Nerd Fonts signs on the standard codepoints: the column number, rounded Powerline separators,
  files and folders, Git, arrows, and common tools such as search, lock, terminal and database. These are
  in the full desktop fonts, not the Latin web slices. Logos of languages, products and operating systems
  are not in the font: add a Nerd Fonts symbols font as the fallback for them.

**Emoji, Chinese, Japanese and Korean** are not in the font. The terminal takes them from the system's fonts.

Some terminals draw box lines and Powerline symbols themselves and ignore the font's. Alacritty and
foot do this by default, VS Code does it with GPU acceleration on. Alacritty uses the font's own lines
with `builtin_box_drawing = false` under `[font]`, foot with `box-drawings-uses-font-glyphs=yes`.

## Line height

The font's line is 1.3 times its size, and box lines and blocks fill exactly that height. Keep the
terminal's line height at its default (`1` or `100%`) so that vertical borders join. If you add line
spacing, borders can show gaps in terminals that use the font's own box lines.

## Check the result

Paste this into the terminal:

```sh
printf 'normal \033[1mbold\033[0m \033[3mitalic\033[0m \033[1;3mbold italic\033[0m\n'
printf '0O 1lI| {}[]() -> => == != <= >=\n'
printf '┌──────┬──────┐\n│ ●  ○ │ ✓  ✗ │\n├──────┼──────┤\n│ ⠋⠙⠹⠸ │ ░▒▓█ │\n└──────┴──────┘\n'
printf '\xee\x82\xa0 main \xee\x82\xb0 \xee\x82\xb1 \xee\x82\xb2 \xee\x82\xb3\n'
```

You should see four different styles, a dotted zero, a closed box with straight sides, and the branch
symbol followed by four Powerline separators.

## Troubleshooting

| Symptom                                 | Cause and fix                                                                                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| The terminal does not list the font     | Restart it. On Linux, run `fc-cache -f` and check `fc-list "Cascivo Mono"`.                                                                     |
| Bold is smeared, or italic only slanted | The terminal imitates the style because it did not find the file. Install the Bold, Italic and BoldItalic files.                                |
| Bold text only changes colour           | Turn on bold fonts in the terminal: `intenseTextStyle` in Windows Terminal, "Draw bold text in bold font" in iTerm2.                            |
| The wrong weight shows                  | Static and variable files are both installed. Remove one set, then rebuild the font cache.                                                      |
| Empty boxes or `?` in the prompt        | The prompt uses an icon the font does not have, such as a language logo, or emoji/CJK. Add a fallback font, for example Symbols Nerd Font Mono. |
| `ss03`, `ss04` or `zero` does nothing   | The terminal has no OpenType feature setting (Alacritty), or the feature is set for another style (kitty needs one line per style).             |
| Gaps in vertical borders                | Set the line height back to its default.                                                                                                        |

## With cascivo-tui

An app cannot choose the terminal's font: the person who runs it does. The borders,
sparklines and markers that [`cascivo-tui`](/docs/using-cascivo-tui.md) draws are all in Cascivo Mono, so
they need no fallback font.
