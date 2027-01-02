# Cascivo Mono changelog

## Font round 30 (terminal signs, crosses)

- 29 signs command-line tools print: `ℹ � ⇡ ⇣ ⇕ ≡ ◎ ◌ ◐ ◑ ◒ ◓ ✦ ⬢ ⬡ ♥ ⚡ ␣ ↲ ▪ ▫ ◢ ◣ ◤ ◥ ▰ ▱ ⧉ ☰`.
- `✗ ✘ ✖` are square crosses like `✕`, no longer the letter x. `⚠` is filled, its ! cut out.
- The hyphen of `->` and `<-` grows to its partner instead of leaving the word before it. `ss03` and `ss04`: `=>` and `<=>` take the bars of `=`.
- The dot of `i j` stands 25 units higher up to opsz 14. From the engine: see the Cascivo Sans CHANGELOG, round 30.
- Coverage: 1,773 characters, 2,009 glyphs. Gates: `src/test_r30_mono.py`.

## Font rounds 25 to 29 (characters, signs, operators, S)

- Round 28: `+ - = < > ≤ ≥ ≠ ~` and the ligatures built on them are 6 to 16% heavier; from Regular up they had 0.80 to 0.88 of JetBrains Mono's
  stroke. `^` keeps its weight. Gates: `src/test_r28_mono.py`.
- Round 26: `“ ” , ° @ ™` are heavier, `~` is one clean wave, `\` weighs what `/` does. Round 27: `#` and `¥` stay open at Black.
  Round 29: `S` is 9% heavier at Regular.
- Round 25: 197 characters more (transliteration letters, arrows, fractions, raised and lowered signs) and a `Symbols` web file per style.
- Coverage: 1,744 characters, 1,976 glyphs. From the engine: see the Cascivo Sans CHANGELOG, rounds 25 to 29.

## Font round 22 (ss04, icons, ✓)

- `ss04`: arrows point the right way, `<= >=` and `!= !==` are drawn as in `ss03`; the other 45 sequences are the plain characters set closer.
- Icons: 39 signs, redrawn on one box with real holes. 65 language, tool and system logos were one black square and are gone, so a
  terminal's fallback icon font shows them. U+E0A3 is the column number, U+E0B4-E0B7 are half discs, U+E0C0-E0C1 are gone.
- `✓ ✔` no longer read as `√`, `≈` is as light as `=`.
- From the engine: `¹ ² ³`, superiors, inferiors and fractions are drawn for their size, no longer thin (Cascivo Sans CHANGELOG, round 22).
- Coverage: 1,547 characters, 1,763 glyphs. Gates: `src/test_r22_mono.py`.

## PR #391 merge (Nerd Fonts icons and drawn ligatures)

- 113 Nerd Fonts Private Use Area icons in the full upright and italic fonts, on the standard codepoints verified against
  JetBrainsMono Nerd Font v3.3.0. The major round's Powerline branch, line-number and lock remain at U+E0A0-E0A2. Icons are not in
  the Latin web slices.
- `ss04`, off by default: 56 drawn, cell-preserving ligature sequences. Default `calt` and opt-in `ss03` are unchanged, so the major
  round's small-size legibility fixes remain in force.
- Shifted variants now centre the complete base outline before shifting and keep ink within the 60-unit allowance; every output keeps
  the 600 advance. `f` keeps the balanced crossbar (`F_BAR_LEFT = 60`).
- Coverage: 1,614 characters, 1,850 glyphs. All 105 Mono tests pass.

## Font round 21 (Cyrillic, Greek and signs in bold)

- From the engine: bold `з ε ξ` are heavier, `₩ ₺ ¤` stay open in bold, arrows are a little larger at Regular (Cascivo Sans CHANGELOG, round 21).

## Font round 20 (ď ť, signs of bold code)

- `ď` and `ť` keep their caron clear of the letter; it was fused with it at every weight.
- `{ } € $ %` are as strong as the figures beside them in bold; `§` is stronger at Regular, and in bold as strong as its hooks allow.
- From the engine: the ogonek of `ą ę į ų` in one curve (Cascivo Sans CHANGELOG, round 20).
- Guide: `docs/USING-CASCIVO-MONO-IN-THE-TERMINAL.md`.
- `₹` keeps up with the heavier `€`.
- Gates: `src/test_r20_mono.py`.

## Font round 19 (signs on the web)

- `✕` is new; the Latin web files also carry `✕ ▲ ▼ ↔ ↕ ↗ ↵ ⌘ ▾ ⚠`.
- README: the `@font-face` order no longer loads the full file for every curly quote.

## Font round 18 (Greek δ)

- From the engine: `δ` has its own shape, `∂ ∆ ∏ ∕ ∙` are new, and the dot below stays off its letter in the desktop Bold
  (Cascivo Sans CHANGELOG, round 18).

## Font round 17 (italic, look-alikes, terminals)

- Italic: variable, WOFF2, Latin WOFF2 and six static files.
- The l has a tail and the 1 a foot, so `1 l I i` differ at 12 px; the slabbed l is `cv05`. Hyphen, `|` and W are a little heavier.
- `ss03`, off by default: joined `-> <- <-> => <=> == === != !== <= >=`, each character in its own cell.
- `calt` leaves `:: |> <| != !== ||` alone: they blurred at 11-14 px.
- The signs command-line tools, prompts and key hints use, all 256 braille patterns, and Powerline U+E0A0-E0A2, on the 600 advance. Not in
  the Latin web files.
- `✗` stays open at Black.
- From the engine: a whole `S` in the desktop Bold, `ß ð` clean at Black, accents typed on `ø æ ə ŋ` (Cascivo Sans CHANGELOG, round 17).
- Gates: `src/test_r17_mono.py`, `src/test_mono_major.py`.

## Font round 16 (signs, typed accents)

- `₱ ₦ √ ₪ ∑`, all at the 600 advance.
- An accent typed onto a letter that has one already (`ọ̀ ẹ́`) stands over it; it lay on the baseline.
- Polytonic Greek capitals keep their stems; `≤ ≥` have flat tips.
- Gates: `src/test_r16_mono.py`.

## Font round 14 (characters)

- 19 characters from the engine: fixed-width spaces, U+2010, U+2015, `ʻ ʼ ↗ ↔ ↵ ▾ ★ ⌘ ⚠ ₸`, all at the 600 advance.

## Font round 13 (thin letters)

- `Ά Έ Ή Ί Ό Ύ Ώ`: redrawn for the cell with a narrower tonos; stems at least 0.9 of the plain letter's (`Ή Ύ` above 400: 0.81). `Ό`'s
  side was 0.66 of `Ο`'s at Black.
- `Љ Њ Ĳ Œ` carry `Ш`'s stem, `№` 0.85 of it, `љ њ œ ĳ` about 0.8 of `n`'s.
- From the engine: clean joins in `ω Ω Σ ῃ`, arrows inside the cell, `sups` and `ordn` with `zero` and `onum`, 15 glyphs fewer.
- Gates: `src/test_r13.py`.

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
