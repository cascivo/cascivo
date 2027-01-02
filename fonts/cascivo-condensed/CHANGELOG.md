# Cascivo Condensed changelog

## Round 30 (quotes, dots)

- Quotes and apostrophes are narrower and lighter, with a shape of their own; words like don’t and it’s no longer open up. `”` and `’` sit over `.` and `,`.
- More white under the `i` and `j` dots, so they hold below 16 px. Lighter parentheses in the bold weights.
- From the engine: see the Cascivo Sans CHANGELOG, round 30. Gates: `src/test_r30_condensed.py`.

## Rounds 25 to 29 (characters, signs, S)

- Round 27: Black's `| # « » " ' ©` are lighter and `# ¥` keep their whites open. Over Roboto Condensed's stroke: `|` 1.57 to 1.17, `#` 1.43 to
  1.17, `«` 1.36 to under 1.14, `"` 1.26 to 1.15, `©` 1.73 to 1.50. Left: `“ ”` (1.31) and `( )` (1.25) hardly moved.
- Round 26: `™ / \ ~ @ ¶ ,` weigh what the letters do. Round 29: `S` is 6% heavier at Regular.
- Round 25: 200 characters more and a `Symbols` web file per style. From the engine: see the Cascivo Sans CHANGELOG, rounds 25 to 29.

## Round 24 (a drawn italic)

- New: Cascivo Condensed Italic, variable like the upright (`wght` 100-900, `opsz` 8-48), as a full and a Latin web file. Browsers slanted the
  upright until now.
- The upright's glyphs do not change; its usWinAscent is now the italic's too (1267 to 1311). Gates: `src/test_r24_italic.py`.

## Round 23 (…, •, ™, ª º)

- `…` has the full stop's dot and `•` is smaller; both were too heavy. `™` is smaller with its own pen, so its advance shrinks (622 to 536 at Regular).
- `ª º` no longer clump in bold. Gates: `src/test_r23_condensed.py`.

## Round 22 (✓, ®, small figures)

- From the engine: `¹ ² ³`, superiors, inferiors and fractions are drawn for their size, no longer thin; `✓` is wider and `®` has a lighter ring (Cascivo Sans CHANGELOG, round 22).

## Round 21 (ẞ, &, signs)

- `ẞ` no longer closes to a B in bold, `₦` stays open, `&` has no nick. Gates: `src/test_r21_condensed.py`.
- From the engine: bold `з ε ξ` are heavier, `₩ ₺ ¤` stay open in bold, arrows are a little larger at Regular (Cascivo Sans CHANGELOG, round 21).

## Round 20 (ogonek, money signs)

- From the engine: the ogonek of `ą ę į ų` in one curve, `€ ₴ ₹ §` as heavy as the figures, a lighter slash on `ø` at Black, `ť` clear at
  small sizes (Cascivo Sans CHANGELOG, round 20).

## Round 19 (signs, Vietnamese)

- `✕ ▲ ▼ ↕` are new; the Latin web file also carries `↔ ↕ ↗ ↵ ⌘ ▾ ⚠`.
- `đi` no longer touches.

## Round 18 (Greek δ, ampersand)

- `&`: no tooth in the upper loop at 300-400.
- From the engine: `δ` has its own shape, `’ї` no longer touches, `∂ ∆ ∏ ∕ ∙` are new (Cascivo Sans CHANGELOG, round 18).
- Gates: `src/test_r18_condensed.py`.

## Round 17 (kerning)

- `ř í î` clear their neighbours (`Tř ři íj ’î`), `f` clears `i ) ]` at small sizes.
- From the engine: `ß ð` clean when heavy, accents typed on `ø æ ə ŋ`, no pinhole in `ą ų` (Cascivo Sans CHANGELOG, round 17).

## Round 16 (marks, signs, kerning)

- The dieresis and tilde are as narrow as the letters under them; `ä ö ü` clear `f T Y F P`.
- `₱ ₦ √ ₪ ∑`; `≤ ≥` have flat tips, `✓` stays open when bold.
- From the engine: typed accents, superior figures, and kerning for `ї ï ϊ ΐ`, the ogonek and accented Greek (Cascivo Sans CHANGELOG,
  round 16).
- Gates: `src/test_r16_condensed.py`.

## Round 15 (spacing)

- `f` no longer runs into `V W X Y` at small sizes. Gates: `src/test_r15.py`.

## Round 14 (characters)

- 19 characters from the engine: spaces, U+2010, U+2015, `ʻ ʼ ↗ ↔ ↵ ▾ ★ ⌘ ⚠ ₸`.

## Round 13 (kerning)

- Thin and Black no longer push open pairs apart (LY was +96 at Thin, `F.` +106 and AT +58 at Black).
- `RT` opens at Bold and Black; `6 9` lose the square ledge inside the bowl.
- `í` keeps clear of `b h k l č š ž ř ) ]`, `ì` of a `d l` before it, `У Ў Г Ґ` of `ї` (Уї overlapped by 121 units at Black).
- From the engine: marks, arrows, fractions and Greek joins (Cascivo Sans CHANGELOG, round 13).
- Gates: `src/test_r13.py`.

## Round 11 (display headlines)

- Y: a white seam crossed it between arms and stem at every weight from 400 up (the steep arms' end cut turned horizontal and sat
  3-11 units over the stem's top), and the cut stood 7 units out each side of the stem. Now one outline (`glyphs.Y_DRAWN_JOIN`).
- Rounds smoother at headline sizes: cu2qu tolerance 2.5 -> 1.0 units (`MAX_ERR`); at 136 px on a 2x screen 2.5 units showed as
  flats and kinks in O C G S 0 3 8.
- `!`: the Black dot (DOT_UP) rose 6 units into the stem; the stem now stops 0.07 cap above the dot, as the `?` (`EXCLAM_GAP`).
- WOFF2 Latin 31,132 -> 32,156 bytes (+3.3%, the tighter curve fit). Sheets: `specimens/round-next/headline-*.png`.
- Regression tests: no diagonal letter splits into pieces at 100-900 / opsz 8-48, Y is one contour, `!` keeps 30+ units of white.
- M: Black's diagonals (ws 0.90) hung from the stems' outer top corners, so their inner edges started 8-10 units inside the stems
  and the stems' inner faces showed for 23-29 units: a stub at both inner top corners in headlines. They now hang from the inner
  corners (`glyphs.M_FLUSH_JOIN`; test_m_diagonals_flush_with_stems). WOFF2 Latin 32,156 -> 32,148 bytes.
- Site: all-caps headlines set `ss02` (the plain I); the default slabbed I read as a stray serif face in "UI." and "ADJECTIVES".

## Round 10 (visual)

- Bold and Black t are narrower: their foot was drawn only three quarters of the way to Black's short foot (the thinner stems read as
  a lighter weight), so the t inked wider than Sans's and "started", "Settings" opened a hole after it at 12-16 px.
- Slash, backslash, guillemets and braces are condensed with the letters (they kept 0.88-0.99 of Sans's width; now 0.74-0.85):
  "Read/Write", "«Oui»", "{name}" stop setting loose, and the slash leans like the condensed diagonals.
- WOFF2: full 73,504 -> 73,776 bytes, Latin 31,104 -> 31,132 (+0.3%, brotli noise on the changed outlines).
- Before/after sheets (headlines 48/96 px, UI 12/16 px, tables 12/16/48 px, 100-900): `specimens/round10/` (`src/specimen_round10.py`).

## Round 9 (visual)

- Parentheses, brackets, the straight double quote and the hyphen are condensed with the letters (they kept 0.85-0.95 of Sans's
  width; now 0.77-0.83): "(Mobile)", "[Beta]", "Draft" and 2026-11-25 stop setting loose. Strokes keep their weight.
- WOFF2: full 73,704 -> 73,504 bytes, Latin 31,060 -> 31,104.
- Before/after sheets (headlines 48/96 px, UI 12/16 px, tables 12/16/48 px, 300-900): `specimens/round9/` (`src/specimen_round9.py`).

## Round 8 (visual, bytes)

- Bold and Black t have more room on the left: st, ct, rt stop touching at 12-16 px.
- Black c and e have more room on the right: cc, ce, ee stop clumping at 12-14 px.
- The tabular 3 is as wide as the 0 (it was 16 units wider at Black and nearly filled its cell).
- WOFF2s 1.2% smaller with the same outlines (hmtx transform, brotli tries): full 75,700 -> 74,772 bytes, Latin 31,764 -> 31,496.
- Before/after sheets (UI labels 12/16/48 px, figures, rhythm): `specimens/round8/` (`src/specimen_round8.py`).

## Round 7 (visual)

- The proportional 1 sits closer to its neighbours: left sidebearing 78 units (was 106, Roboto Condensed 79). "01 ·" eyebrows and
  "1,513" lose the hole after 0 and the comma.
- Comma and semicolon tails 20% shorter (-139 under the baseline, was -173): no blob at 48 px.
- Before/after specimens vs Roboto Condensed and Barlow Condensed (headlines 48-96 px, 12 px tracked eyebrows, figures, weights):
  `specimens/round7/` (`src/specimen_round7.py`).

## Round 6 (visual)

- Black stems lighter (0.87 of Sans, was 0.92) and Black spacing looser: 72 px headlines no longer touch (rt, ly, nd).
- Black word space 221 units (was 204).
- t has more right sidebearing (at least 20 units at every weight).
- Dots 8% larger.
- Before/after specimens vs Roboto Condensed and Barlow Condensed: `specimens/round6/`.

## v2.1

- The proportional 1 no longer overhangs: 12, 1l and 1/2 stop colliding. The tabular 1 is centred.
- Black figures are narrower and looser, and Black has a wider word space.
- The em dash, en dash and middle dot are condensed, and Black's double quotes are tighter.
- New engine hooks, which change nothing in Sans: `glyphs.pnum_left` and `glyphs.QUOTE_GAP_HEAVY`.
- Score 8.15 -> 8.20.

## v2

- Every weight is near 0.80 of Sans. Black has thinner stems and joins, and the rounds are squarer (see NOTES.md).
