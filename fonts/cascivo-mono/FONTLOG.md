# Cascivo Mono FONTLOG

Font information and change log, in the OFL convention. Licence: [OFL.txt](./OFL.txt).

## Basic font information

Cascivo Mono is the monospaced sibling of Cascivo Sans, built from the same parametric engine
(`../cascivo-sans/src`) through the family hooks in `src/family.py`. Variable, axes `wght` 100-900 and `opsz` 8-48,
one 600-unit advance for every spacing glyph, upright and italic. Design notes: [NOTES.md](./NOTES.md); metrics and usage: [README.md](./README.md).

## ChangeLog

(Newest first; the same rounds as `CHANGELOG.md`.)

## Round 22 (ss04, icons, ✓)

- `ss04`: arrows point the right way, `<= >=` and `!= !==` are drawn as in `ss03`; the other 45 sequences are the plain characters set closer.
- Icons: 39 signs, redrawn on one box with real holes. 65 language, tool and system logos were one black square and are gone, so a
  terminal's fallback icon font shows them. U+E0A3 is the column number, U+E0B4-E0B7 are half discs, U+E0C0-E0C1 are gone.
- `✓ ✔` no longer read as `√`, `≈` is as light as `=`.
- From the engine: `¹ ² ³`, superiors, inferiors and fractions are drawn for their size, no longer thin (Cascivo Sans CHANGELOG, round 22).
- Coverage: 1,547 characters, 1,763 glyphs. Gates: `src/test_r22_mono.py`.

## PR #391 merge (Nerd Fonts icons and drawn ligatures)

- 113 Nerd Fonts PUA icons in the full upright and italic fonts; the major round's U+E0A0-E0A2 Powerline shapes are retained.
- 56 drawn ligature sequences move to opt-in `ss04`; default `calt` and opt-in `ss03` keep the major round's legibility behavior.
- Complete base outlines are centred before shifting; all outputs keep the 600 advance and the 60-unit ink allowance.
- Coverage: 1,614 characters, 1,850 glyphs. All 105 Mono tests pass.

## Round 19 (17 new ligature sequences)

- 17 new drawn ligature sequences (39→56 total): `-- --- +++ *** ==> ..< ?: ::= <!-- www %% <~~ ~> <~ ||= &&= &&`.
- `&&` drawn with ampersands shifted ±40 (modest shift; the ampersand is ~525 units wide).
- New variant glyphs: `w`, `percent`, `asciitilde`, `ampersand` ligature forms.
- Coverage: 1,273 characters, 1,529 glyphs.

## Round 16-18 (shape fixes, 53 new icons, 23 new ligatures, benchmark)

- Round 16: `f` crossbar balanced (F_BAR_LEFT 40→60, arm ratio 0.91→1.00 at Regular); 23 new ligature
  sequences (`<< >> <<< >>> <> .. ... ?? ?. ++ ** /* */ /// += -= *= /= ::: := ||| ->> -->`).
- Round 17: 53 new Nerd Fonts icons (56→113 PUA total): TypeScript, Go, Rust, Java, C++, C#, Swift,
  Kotlin, Dart, Scala, React, Vue, Angular, Svelte, Django, Laravel, Docker, Kubernetes, Git, GitHub,
  GitLab, Vim, Neovim, Emacs, VSCode, AWS, Azure, GCP, Terraform, Ansible, Jenkins, Nginx, PostgreSQL,
  MySQL, Redis, MongoDB, SQLite, Linux, Ubuntu, Debian, Fedora, Arch, macOS, Windows, JSON, Markdown,
  Bash, npm, Node.js.
- Round 18: benchmark vs 5 reference fonts — 113 PUA icons (most), 37 ligature sequences, x-height
  ratio 0.550 (tied highest). Coverage: 1,273 characters, 1,511 glyphs.

## Round 15 (drawn ligatures)

- Drawn cell-preserving `.lig*` variants for `-> => <- <-> <=> <= >= != !== == === // :: || |> <|`:
  arrow shafts reach the cell edge, arrowheads meet them from the next cell, paired operators move
  closer. Every output keeps the 600 advance. `&&` keeps round 13's reposition-only behaviour.
- New `src/ligatures.py` (22 parametric variants). Diagonal tips overflow the cell edge slightly (as
  Fira Code's do) so adjacent cells join; the 600 advance is the terminal invariant.

## Round 14 (Nerd Fonts developer icons)

- 56 developer icons on Nerd Fonts codepoints: Powerline branch/lock/globe/line-number and curved/flame
  dividers (U+E0A0-E0C1), Seti-UI file badges (U+E603-E620), Font Awesome essentials (U+F002-F1EB),
  Octicons git icons (U+F401-F419). Original geometric drawings in `src/icons.py`; existing shell and
  editor configs work without remapping. Coverage 1,164 -> 1,220 characters.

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
