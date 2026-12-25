# Cascivo Mono changelog

## Round 19 (17 new ligature sequences)

- 17 new drawn ligature sequences (39 → 56 total), closing the gap with Fira Code (59) and
  Cascadia Code (60): `-- ---` (long dashes), `+++ ***` (spread/rest), `==>` (long right arrow),
  `..<` (range-open), `?:` (Elvis), `::=` (definition), `<!--` (HTML comment open),
  `www` (web), `%%` (double percent), `<~~ ~> <~` (tilde arrows), `||=` (or-assign),
  `&&= &&` (and-assign / logical-and).
- `&&` is drawn (ampersands shifted ±40 toward cell edges) rather than reposition-only;
  shift kept modest because the ampersand is ~525 units wide and a larger shift overflowed
  the cell at Black weight.
- New variant glyphs: `w`, `percent`, `asciitilde`, `ampersand` ligature forms.
- Coverage: 1,273 characters, 1,529 glyphs (from 1,273 / 1,511 at round 18).

## Round 18 (benchmark + documentation)

- Full benchmark against JetBrains Mono, Fira Code, Geist Mono, IBM Plex Mono, Cascadia Code:
  113 PUA icons (next best: Fira Code 23), 37 ligature sequences (Fira 34, JetBrains 32, Cascadia 34),
  x-height ratio 0.550 (tied highest with JetBrains Mono), variable font + calt + fixed-pitch all present.
- Coverage: 1,273 characters, 1,511 glyphs (from 1,164 / 1,353 at round 13).

## Round 17 (expanded developer icons)

- 53 new Nerd Fonts icons (56 → 113 total PUA), verified against JetBrainsMono Nerd Font v3.3.0:
  - Languages: TypeScript, Go, Rust, Java, C++, C#, Swift, Kotlin, Dart, Scala + alt codepoints for
    Python/JS/HTML/CSS (Devicons range U+E646-E8CA).
  - Frameworks: React, Vue, Angular, Svelte, Django, Laravel.
  - Tools: Docker, Kubernetes, Git, GitHub, GitLab, Vim, Neovim, Emacs, VSCode.
  - Cloud/DevOps: AWS, Azure, GCP, Terraform, Ansible, Jenkins, Nginx.
  - Databases: PostgreSQL, MySQL, Redis, MongoDB, SQLite.
  - OS: Linux, Ubuntu, Debian, Fedora, Arch, macOS, Windows.
  - Formats: JSON, Markdown, Bash, npm, Node.js.
- Most use the `_file_badge` letter-monogram pattern; Git reuses the Powerline branch shape.
- Added `_letter_q`, `_letter_z`, `_letter_plus`, `_letter_sharp`, `_letter_8` letter forms.

## Round 16 (shape fixes + 23 new ligature sequences)

- `f` crossbar: F_BAR_LEFT 40 → 60; left/right arm ratio now 1.00 at Regular, 0.94 at Black
  (was 0.91 / 0.81; JetBrains Mono ~1.0).
- 23 new drawn ligature sequences (16 → 39 total): `<< >> <<< >>> <>` (shifts), `.. ...` (ranges),
  `?? ?.` (null safety), `++ **/` (increment/exponent), `/* */ ///` (comments), `+= -= *= /=`
  (compound assignment), `::: :=` (cons/assignment), `|||` (triple bar), `->> -->` (long arrows).
- New variant functions use stroke-shifting (`_shift_strokes`) for chevrons, questions, plus,
  asterisk; dot-shifting for periods; middle variants (`.ligM`) for triple sequences.
- New CALT_GLYPHS characters: `.` `?` `+` `*` (period, question, plus, asterisk).
- `test_calt_leaves_runs_alone` updated: `--> /// ::: |||` are now intentional ligatures.

## Round 15 (drawn ligatures)

- Drawn cell-preserving ligature variants replace round 13's reposition-only calt for 15 of 16 sequences:
  `-> => <- <-> <=> <= >= != !== == === // :: || |> <|` now substitute to purpose-drawn `.lig*` glyphs
  (arrow shafts reach the cell edge, arrowheads meet them from the next cell, paired operators move
  closer). Every output keeps the 600 advance; `&&` keeps the reposition-only behaviour.
- New module `src/ligatures.py`: 22 parametric variant draw functions sharing the base operators' pen
  weights, so ligatures vary with weight like the plain glyphs. Variants are re-drawn after `mono()`
  (`_redraw_ligatures`) to undo `draw_master()`'s fig_adv centring shift.
- Diagonal stroke tips intentionally overflow the cell edge by up to ~50 units at Black (as Fira Code's
  and JetBrains Mono's do) so adjacent cells join seamlessly; terminals render the overflow.
- WOFF2 82 712 -> 83 856 B, TTF 235 592 -> 239 064 B. Gates: `test_calt_*` in `src/test_family.py`.

## Round 14 (Nerd Fonts developer icons)

- 56 developer icons on the Nerd Fonts codepoints (verified against JetBrainsMono Nerd Font v3.3.0), so
  existing shell/editor configs (starship, oh-my-zsh, lsd, exa, vim-devicons) work without remapping:
  - Powerline `U+E0A0-E0A3` (branch, line-number, lock, globe), `U+E0B4-E0B7` (half-circle dividers),
    `U+E0C0-E0C1` (flame dividers) — the dividers tile across cells like the existing `U+E0B0-E0B3`.
  - Seti-UI file icons `U+E603-E620` (folder, home, HTML/CSS/JS/Python/Ruby/PHP/Markdown/Config/XML
    badges, ...).
  - Font Awesome `U+F002-F1EB` (search, gear, home, lock, folder, folder-open, file, arrows, check,
    times, power, clock, flag, bolt, cloud, terminal, code, rocket, wifi, server, database).
  - Octicons `U+F401-F419` (repo, git-commit, git-branch, git-merge, git-pull-request).
- New module `src/icons.py`: original simplified geometric drawings on the 600x1300 cell (no upstream
  icon outlines copied). Standalone icons stay inside the cell; powerline dividers reach the edges.
- Coverage 1,164 -> 1,220 characters, 1,353 -> 1,409 glyphs. WOFF2 80 184 -> 82 712 B.
- Gates: `test_icons_*` in `src/test_family.py`.

## Font round 12 (Y, ©, ®, &)

- `Y`: drawn as one outline; spikes stood at its join above opsz 14 from 400 up.
- `©` `®`: one ring shape (1.27 high over wide) with one pen all round; `©` was a squeezed oval, `®` a round ring 1.5x its sides.
- `&` at Black: loop sides 0.48 -> 0.6+ of H's stem, leg and bowl heavier.
- Gates: `src/test_r12.py`.

## Font round 11 (quotes, ł)

- `‘ “` reach the height of `’ ”` at every weight (489 against 700 units at Thin before).
- `ł`: the bar crosses the stem; it stood beside it, and apart from it at 100-200.
- Gates: `src/test_r11.py`.

## Round 13 (OpenType features)

- `cv01` slashed zero, `cv02` single-storey a, `cv03` tailed f, `cv04` tailed l: off by default, named in the UI; accented a and l
  follow.
- `calt`, on by default, reposition-only: `== === != !== <= >= => -> <- <-> <=> :: // && || |> <|` close up inside their own cells
  (every glyph keeps the 600 advance; longer runs untouched). Turn off with `font-feature-settings: "calt" 0`.
- WOFF2 73 568 -> 75 944 B, Latin slice 28 324 -> 29 620 B. Sheet: `specimens/features.png` (`src/specimen_features.py`).

## Round 12 (QA)

- Static TTFs: Thin, Light, Regular, Medium, Bold, Black (opsz 14, hinted).
- Marked monospaced (`post.isFixedPitch`, PANOSE proportion 9): Windows and terminal font pickers now list it as fixed-pitch.
- `coverage.json` (1,125 characters, 1,329 glyphs); gates for the shipped OpenType features, statics, FreeType cells; Font Bakery in CI.

## Round 11 (display)

- Y: a seam between arms and stem at 400-900 (steep arms whose end cut sat over the stem's top); the stem now runs up into the arms.
- cu2qu tolerance 2.5 -> 1.0 units (`MAX_ERR`): smoother rounds at large sizes. WOFF2 Latin 27,392 -> 28,324 bytes.

## Round 10 (visual)

- `~` 1.3x heavier pen (1.15x at Black): 0.69 -> 0.91x JetBrains Mono's ink at Regular.
- Straight quotes 1.2x heavier at Thin-Regular; `.` `:` `i` `j` dots larger at Thin and Regular (period 142 -> 150 at 400).
- f's crossbar reaches 40 units further left (arms about even); r's arm longer (398 -> 425 wide at 400).
- WOFF2 70 360 -> 70 652 B, Latin slice 27 344 -> 27 392 B. Sheets: `specimens/round10/` (`src/specimen_round10.py`).

## Round 9 (visual)

- Thin 50% heavier at the Thin master, horizontals included (stem 28 -> 36): it was 0.45x JetBrains Mono Thin's ink, grey at 12-14 px.
- `|` and `¦` span -190..850 like the brackets, not the whole line box: in code the full-height bar read as the text cursor.
  Joined vertical rules are U+2502 │.
- `*` larger and heavier at 100-700 (455 -> 500 wide at Regular); `` ` `` 10% smaller at Black (was 1.36x JetBrains Mono's ink).
- WOFF2 70 456 -> 70 360 B, Latin slice 27 292 -> 27 344 B. Sheets: `specimens/round9/` (`src/specimen_round9.py`).

## Round 8 (visual + bytes)

- `{ }` at Bold and Black: lighter pen (0.7 of the stem at Black); the curls had filled into a solid lobe, `{}` 1.4x JetBrains
  Mono's ink, now 0.8x and open.
- I 380 units wide (was 245-313); 1's flag 1.35x longer (265 -> 329 wide); j's hook 1.6x wider, its tail under its top slab.
- `/` `\` heavier pen (0.66 -> 0.8); `#` redrawn full cap height, 18% lighter at Black (was 1.2x JetBrains Mono's ink).
- WOFF2 hmtx transform + Brotli tries (lossless): WOFF2 73 380 -> 72 212 B, Latin slice 28 176 -> 27 832 B.
- Before/after sheets vs JetBrains Mono (code 12/16/48 px at 400/700/900, punctuation, disambiguation, cell grid):
  `specimens/round8/` (`src/specimen_round8.py`).

## Round 7 (visual)

- ( ) [ ] { } fill the cell: braces 0.66 of it (were 0.45), brackets and parens about 0.4 (were 0.31-0.35), and all six reach
  higher (-173..807, were -161..751). Stems keep their weight: only arms, hooks and the brace cusp move, parens bend.
- ~ less flat (0.9 x 1.28), ^ larger (1.1 x 1.3), * 14% larger (radius 228, was 200).
- Before/after specimens vs JetBrains Mono (code 13/14/20 px, punctuation, box drawing, weights, 72 px): `specimens/round7/`
  (`src/specimen_round7.py`).

## Round 6 (visual)

- New ✓ (U+2713) and ✗ (U+2717), also in the Latin WOFF2 slice. ✗ sits under the cap height, so it does not read as X.
- Black 7% lighter on the stem (162 units, was 175); Thin 15% heavier (no longer a grey hairline at 12-14 px).
- `|` thinner (0.74 of the stem, was 0.9); it keeps the full line box.
- Larger dots at 100-700 (Regular period 142, was 131); Black unchanged.
- Before/after specimens vs JetBrains Mono: `specimens/round6/`.

## Round 4 (visual)

- r without a foot serif and a longer arm; wider f and t; round dots (rounded square at Black), larger at Thin; oval dot in 0.
- `!` keeps its gap at Black; wider, lighter `/` and `\`; heavier w and W.
- New ≤ ≥ ≠. The Latin WOFF2 slice includes box drawing, blocks and Powerline.
- score.py vs JetBrains Mono + Geist Mono: 7.858 -> 7.888.
