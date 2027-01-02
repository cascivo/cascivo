# Cascivo Mono (v1, round 17)

Monospaced sibling of Cascivo Sans, built from the Sans engine through the `family.py` hooks (fonts/PLAN-families.md).
Upright and italic, axes opsz 8-48 and wght 100-900.

What v1 does (`src/family.py`):

- `tune`: counters narrowed (cn x0.92, cH/cHd x0.76) so typical letters fit the cell.
- `glyph`: slabs on i (dotless i), j, l (redrawn as a straight stem), r.
- `master`: every spacing glyph gets a 600 advance at every master; ink centred; ink wider than 530 is
  squeezed horizontally (dashes, arrows; at Black slightly O Q A 6 9 0). Composites follow their base (accents move with the anchors) or
  are centred whole. Marks stay 0.
- Engine workarounds (monkeypatched from family.py at first `master()` call, engine files untouched): `mid_master`
  re-centres Bold as plain lerp(Regular, Black) with no squeeze (build_glyf draws Bold from those points + `o.shift`);
  `kern_fea` (Latin, Georgian, Armenian, Hebrew) returns nothing; `.notdef` advance 500 -> 600. `fea` also strips any kern block.

Build: `cd fonts/cascivo-sans && CASCIVO_FAMILY=mono python3 -I src/build.py` (seconds).
Test: `python3 -I -m unittest discover -s fonts/cascivo-mono/src` (names, Latin cmap, one advance at wght 100/400/900 x
opsz 8/14/48, no kern, OTS, woff2 budget). Specimen: `python3 -I fonts/cascivo-mono/src/specimen.py`.

Round 2 (`src/family.py`, family-level only, engine untouched):

- Black lighter for the cell: stem, contrast and bars x(1 - 0.08 heavy) (190 -> 175), `p.heavy` frozen at Sans's value (instance
  subclass) so every Black-only shape decision still applies; capitals' counters a further 16% narrower at Black, figures 45 units
  narrower. Black's H, n, 2, 5, 8 now fit the cell unsqueezed (H 611 -> ~530 ink); 6 9 0 O A squeeze ~0.9 instead of 0.83.
  BLACK_LIGHT swept 0.04-0.12 against the refs: 0.08 best.
- m redrawn in-stroke: pen 0.86 (Regular) to 0.80 (Black) of the stem, counters from a 520 (Black 540) ink width, no squeeze.
- w and W: four diagonals on a 520/530 ink width, lighter pen (0.90/0.92 -> 0.86/0.88 at Black), middle apex lowered to 0.74 x-height
  (w) and 0.66 cap height (W). M: lighter pen at Black, vertex raised off the baseline (0.30-0.34 cap height), steeper diagonals.
- 0 is a dotted zero (JetBrains-style): a vertical dot, about a stem wide (min 70 units, at most 0.4 of the counter) and 1.6x as
  tall; distinct from O and from the slashed Ø at every weight. The slashed zero stays on the `zero` feature, `ss01` is the Sans dot.
- 5 6 9 drawn with a 0.94 pen at Black (counters stay open in the cell); r drawn with a 0.94 pen and a 45% longer arm at Black, its
  top serif shorter (0.7 -> 0.5 of the reach) so it no longer reads as a second slab beside the arm.

Score vs JetBrains Mono + Geist Mono (fontsource variable latin woff2), round 2: before (v1 font, same refs) 7.74 -> after **7.87**;
rhythm 7.03 -> 8.15, weight axis 9.04 -> 9.03, shape 8.56 -> 8.36, colour 6.69 -> 6.63, small sizes 9.83 -> 9.46, optical sizes
1.27 -> 1.28. Shape and small sizes lose on the dotted 0 (its counter reads bigger than the refs' at 800-900, and O/0 at Thin) and
lighter-than-ref 6 9 counters at Black: trades taken for legibility.

Round 3, terminal and code (`src/family.py`, new `src/box.py`; engine untouched, Sans byte-identical):

- x-height 528 -> 550 (JetBrains Mono's; `XH_UP`). Cap height stays 700: 714 and 724 cost shape against the refs.
- The cell is the line box: hhea = typo = 1000 / -300, line gap 0, USE_TYPO_METRICS (line-height 1.3, JetBrains Mono's 1.32).
  usWinAscent/Descent cover every glyph (1222 / 624: stacked Vietnamese capitals and the box lines' overshoot).
- Box drawing U+2500-257F complete (light, heavy, double and mixed joins parsed from the Unicode names; dashes, arcs, diagonals,
  half lines), block elements U+2580-259F (eighths, quadrants, shades on a tiling 8 x 16 grid) and Powerline U+E0B0-E0B3. Lines
  light 90 / heavy 180 / double 2 x 70, the same at every weight; lines overshoot the cell 20 units across and 100 up and down so a
  rounded pixel cell leaves no seam, blocks and shades stop exactly at the cell.
- Operators on one axis (294, 0.42 cap height): the hyphen and dashes moved up from mid x-height to it. Hyphen 0.49 of the cell,
  en dash 420 units, em dash the whole cell; `*` centred 50 over the axis (was 236 over, at the cap height) and 15% larger;
  `|` and `¦` span the line box (stacked bars join), `_` and `—` the cell's width.
- r: no top serif and a 40% longer arm at every weight: with Sans's short arm, `drwxr-xr-x` read as small-cap I's.
- No glyph leaves its cell at any weight or optical size: composites whose ink overflowed (179: Ð Đ Ø ¼ ½ ¾ Œ œ ” „ Ĳ ǆ, Vietnamese
  stacked accents, Greek tonos and breathings) are collected per master and, before `build_glyf`, drawn out as outlines in every
  master and squeezed into the cell like m and w. WOFF2 54 -> 74 KB (budget 120), Latin slice 24 -> 26 KB.
- No `liga`/`calt`/`dlig` (there never were; now a test).
- Tests (`src/test_family.py`): one advance at 100/400/700/900 x opsz 8/14/48; every glyph's ink inside its cell; line metrics;
  ASCII and Latin-1 inside the line box; box glyphs reach exactly the edges their arms name; blocks fill and halves meet; operators
  within 4 units of one axis; `|` `_` `—` reach the edges and `- – —` differ in length; dotted 0, r's arm; no ligatures.
- Specimens: `specimen.png`, and `specimen-terminal.png` (`python3 -I src/specimen_terminal.py [JetBrainsMono-Regular.ttf ...]`:
  shell prompt, ls -l, code, a box-drawing TUI at line-height 1, Regular, Bold and 14 px, references under it).

Score vs JetBrains Mono + Geist Mono, round 3: 7.88 -> 7.86 overall; rhythm 8.15 -> 8.15, weight axis 9.03 -> 9.03, shape 8.39 -> 8.37,
colour 6.63 -> 6.76, small sizes 9.45 -> 9.71, optical sizes 1.28 -> 0.00. The opsz row is pixel noise (the refs have no opsz axis;
the x-height's step from opsz 14 to 48 rounds to one more pixel). Without it 8.29 -> 8.35. Adding Fira Code as a third reference:
7.79 -> 7.74 (8.21 -> 8.27 without opsz). IBM Plex Mono is static (fontsource has no variable cut), used in the specimens only.

Round 4, visual (`src/family.py`; engine untouched, Sans byte-identical). Judged by eye at 13-20 px and 72 px, 100/400/700/900, against
JetBrains Mono; before/after sheets in `specimens/round-next/`.

- r: no foot serif (with it r read as ɪ/ɾ at Thin and Display); arm R_WIDE 0.4 -> 0.6, and Black's no longer shorter than Regular's.
- f and t drawn on a wider n counter (F_WIDE 2.2, T_WIDE 1.6): ink 0.5 -> 0.7 of the cell, no more holes either side in `fn`, `let`.
  t stops at 1.6: wider, its foot curve folds (score.py `kink`).
- Dots (. , : ; ! ? i j): at least 92 + 0.6 stems (Thin's period 54 -> 106, JetBrains Mono's 146) and round, a rounded square toward
  Black (`DOT_SQ`): enlarged, Sans's sharp square read as a block. The comma's tail is capped (`COMMA_DEPTH`) so it stays in the line box.
- 0's dot: an oval (was a sharp bar), 1.3x the bar's box; Black's 0 3% narrower.
- `!` keeps a gap over its dot (Black's stem ran into it: `!` read as l). `/` and `\` 0.72 of the cell over -150..800 with a lighter
  pen (were 0.49, steep, read as l at Black).
- w and W heavier pens (0.97 and 0.99): their colour was 0.85x JetBrains Mono's relative to n.
- New ≤ ≥ ≠ (U+2264, U+2265, U+2260) on the operators' axis, characters only (still no ligatures).
- The Latin WOFF2 slice now carries box drawing, blocks, Powerline and ≤ ≥ ≠ (25.9 -> 28.4 KB, budget 45).
- Tried and dropped: BLACK_LIGHT 0.11 (Black is ~5% darker than JetBrains Mono's, but lighter cost rhythm and shape); lighter m and M
  pens at Black (no visible gain).

Score vs JetBrains Mono + Geist Mono, round 4: 7.858 -> **7.888**; shape 8.37 -> 8.40, colour 6.76 -> 6.86, small sizes 9.71 -> 9.74,
rhythm and weight axis unchanged.

Round 8, visual + bytes (`src/family.py`; engine untouched, Sans byte-identical). Judged at 12/16/48 px, 400/700/900, against
JetBrains Mono (static TTFs from /usr/share/fonts); sheets `specimens/round8/` (`python3 -I src/specimen_round8.py <tag> <jetbrains dir>`:
code, punctuation and operators, disambiguation, a cell grid). Ink ratios below are rasterized at 150 px, Cascivo / JetBrains Mono.

- `{ }`: at 700-900 the brace's curls filled into a solid lobe (Sans's BRACE_BLACK pen in round 7's wider brace): `{}` was the darkest
  pair on a line, ink 1.32/1.40x. Pen BRACE_PEN 0.7 at Black (via `_lighter`): curls open, 0.84/0.77x. The fill is a threshold, not a
  ramp: 0.75 still fills, 0.72 opens, so 0.7 keeps a margin at opsz 8.
- I: slabs on I_INK 380 (+20 at Black) of ink, was 245-313 (theirs 390): 0.79 -> 0.89x; with serifs both sides it is further from l.
- 1: flag stretched ONE_FLAG 1.35 leftward of the stem (`_delims`, points left of the stem only; stem untouched): ink 265 -> 329 wide.
- j: hook radius J_TAIL 1.6x Sans's (depth 1.3x): its tail now reaches under the top slab (was 75-80 units short), ink 0.79 -> 0.81x
  at 400, 0.86 -> 0.89x at Black.
- `/` `\`: pen SLASH_WS 0.66 -> 0.8 (0.63 -> 0.76x at 400, 0.73 -> 0.88x at Black); `a/b` and `//` no longer hairlines.
- `#`: Mono's own, 480 wide, full cap height, pen 1 - HASH_LIGHT 0.18 at Black: 1.20 -> 1.03x at Black, 400 unchanged.
- Bytes, free: the WOFF2 hmtx transform (one advance, every lsb = xMin, so the decoder rebuilds hmtx; -956 B) and Brotli tried the
  engine's BROTLI_TRIES ways (-30..-120 B), both in a `_save_woff2` wrap. Decoded tables are identical to the TTF's (head aside).
  WOFF2 73 380 -> 72 212, Latin slice 28 176 -> 27 832, TTF 210 044 -> 209 908.
- Tests: I and 1 widths, j tail vs slab, `/` stroke, # vs H and { vs ( ink (grid-sampled: AreaPen double-counts the brace's two
  overlapping strokes), hmtx transformed in both WOFF2s. All five fail on the round 7 font.
- Tried and dropped: BRACE_PEN 0.8/0.85 (curls still filled, 1.19-1.31x); HASH_LIGHT 0.3 (0.91x, # thin beside letters); a foot on 1
  (with l's foot slab, `1l` read alike at 12 px). Not done: `~` (0.75x) and `*` at 400 (0.72x) still light; ` at Black 1.36x.
- Sheet caveat: in the grid, Pillow draws m w 1 I # lighter at 700/900 for both fonts (also JetBrains Mono's statics); the code
  sheets show them at weight.

Round 9, visual (`src/family.py`; engine untouched, Sans byte-identical). Judged at 12/14/16/48 px, 100/400/700/900, against
JetBrains Mono's statics; sheets `specimens/round9/` (`python3 -I src/specimen_round9.py <tag> <jetbrains dir> [--ink]`, `--ink` prints
each glyph's ink over JetBrains Mono's, rasterized at 150 px). Remaining weaknesses after round 8: Thin grey (ink 0.45x theirs on
every glyph), `|` over the whole line box (read as the text cursor in `x |= y`, 190 units over the capitals), `*` 0.72x at 400,
`1.26/1.36x at 700/900,`~` 0.7x, 1 0.64-0.73x, r t j 0.72-0.80x, no italic.

- Thin: THIN_UP 0.15 -> 0.5, now on the horizontals and bars as well as the stem (stem alone would invert the contrast). Stem 28 -> 36,
  hyphen 40 thick; ink 0.45 -> 0.55-0.79x JetBrains Mono Thin's (l 0.51 -> 0.74, `-` 0.31 -> 0.56). Fades out by Regular as before.
- `|` and `¦`: -190..850 (BAR_Y0/BAR_Y1, the delimiters' span; JetBrains Mono's -110..830), not the line box. Stacked `|` no longer
  join; U+2502 │ still does. Reverses round 3's choice: decided by the code sheets, where the full-height bar looked like a caret.
- `*`: radius 228 -> 250 and pen 0.82 -> 0.92 of the stem at 100-700 (STAR_R, STAR_PEN); Black's size and pen unchanged (both lerp
  to 254 / 0.64). Width 455 -> 500 at 400; ink 0.72 -> 0.90x.
- `` ` ``: GRAVE_HEAVY 0.1 smaller at Black (stroke and length), none at Regular; ink 1.26/1.36 -> 1.05/1.05x. The spacing grave is a
  composite of gravecomb (à è share it), so `_flatten` draws it out in every master (compatible) before `build_glyf`.
- Bytes: WOFF2 70 456 -> 70 360, TTF 206 240 -> 204 688 (the shorter bar); the Latin slice 27 292 -> 27 344 (+52 B, the grave's own
  outlines and deltas). Budgets unchanged.
- Tests: Thin stem >= 34 and its hyphen >= 32, `|` within -180..900 (not the line box), `*` >= 490 wide at 400, Black's ` under 1.5x
  Regular's width and shorter. All fail on the round 8 font.
- Not done: `~` (0.69-0.73x; at Thin 0.46x), 1 (a foot slab reads as l, round 8), r t j a touch light; Thin still lighter than
  JetBrains Mono's (theirs is closer to an ExtraLight). No italic yet: needs the engine's ITALIC path for this family (needs a decision).

Round 10, visual (`src/family.py`; engine untouched). Judged at 12/16/48/96 px, 100/400/700/900, against JetBrains Mono's statics;
sheets `specimens/round10/` (`python3 -I src/specimen_round10.py <tag> <jetbrains dir> [--ink]`; adds a 96 px sheet of ~ 1 r t j f
O Q A 6 9 0). Ink at 400 before -> after, x JetBrains Mono's: ~ 0.69 -> 0.91, ' 0.78 -> 0.93, " 0.75 -> 0.90, . 0.73 -> 0.84,
: 0.78 -> 0.89, f 0.82 -> 0.85, r 0.72 -> 0.74.

- `~`: TILDE_PEN 1.3x the pen (TILDE_BLACK 0.15 less at Black, where 1.3 swelled into a bow tie). Was a thin wave beside `^ * %`.
- Straight quotes: QUOTE_PEN 1.2x the pen at Thin-Regular, fading to none at Black (Black was already 0.96x).
- Dots: DOT_MIN/DOT_K 110/0.52 -> 126/0.44: Regular's period 142 -> 150 wide, Thin's 129 -> 142, Black's 195 -> 198. Kept linear
  in the stem: a floor that faded out by Black (same sizes) cost 240 B more of WOFF2 in non-linear deltas.
- f: crossbar F_BAR_LEFT 40 units further left (an extra bar from Sans's start to the stem): its arms were 120 / 176 at Regular,
  76 / 144 at Black; now about even, as JetBrains Mono's. The f no longer leans right in `fn`, `if`.
- r: R_WIDE 0.6 -> 0.75 (398 -> 425 wide at Regular): less white after it in `return`, `err`.
- Bytes: WOFF2 70 360 -> 70 652, Latin slice 27 344 -> 27 392 (+48 B), TTF 204 688 -> 205 156. Budgets unchanged; most of it is
  compression noise of the changed deltas (each knob alone moved the slice -50..+110 B).
- Tests (`test_family.py`, round 10 block): ~ at mid-wave >= 0.85 of the stem, ' >= 1.2 stems and " >= 280 at 400, . >= 150 / 136
  at 400 / 100, f's left arm >= 0.8 of its right at 400-900, r >= 420 at 400. All fail on the round 9 font.
- Not done: 1 (0.64x; JetBrains Mono's has a foot, which round 8 rejected as l-like), t 0.72x (T_WIDE folds past 1.6), Thin still
  0.55-0.75x JetBrains Mono Thin's, Black O Q A 6 9 0 squeezed (~0.9), Black : a touch heavy (1.19x). No italic (needs a decision).

Round 13, OpenType features (fonts/COMPARISON-openmono.md cluster B, items B1 and B3; `src/family.py` only, engine untouched,
Sans byte-identical). Ideas from OpenMono's feature list; no OpenMono or Iosevka glyphs or code. Nothing new is drawn.

- B1, character variants, off by default, each with a `cvParameters` UI label: `cv01` slashed zero (Sans's `zero.slash`, as `zero`;
  wins over `ss01` when both are on), `cv02` single-storey a and `cv03` tailed f (the engine's italic drawings, drawn upright),
  `cv04` tailed l (Sans's own l, without Mono's slabs). Accented a and l (á à ä ą ĺ ľ ļ ...) are composites of the alternate,
  built after `mono()` so a caron on `topright` (ľ) keeps the default's place beside the stem. Not covered: ł ŀ (drawn, not
  composites), and the alternates have no `.case` or small-figure forms.
- B3, reposition-only `calt`, on by default: in `== === != !== <= >= => -> <- <-> <=> :: // && || |> <|` the first glyph's ink
  slides right to CALT_EDGE (25) units from its cell's edge (`<name>.nr`) and the last one's left (`.nl`), a middle glyph stays.
  The pair's gap is then 50 units at every weight (`==` 121 -> 50, `->` 201 -> 50, `::` 451 -> 50 at 400). Each output is a
  composite of the plain glyph with an x offset (per master, so the offset varies), advance 600, ink inside the cell; Bold's
  `mid_master` keeps them out of its re-centring. One chaining lookup, longest sequence first; `ignore` rules leave any sequence
  inside a longer run of these characters alone (`==== --> /// ::: <<= https://`). Off: `font-feature-settings: "calt" 0`.
  `<` `>` `&` are nearly cell-wide, so `<= >= => &&` move little; joining them needs B2's drawn shapes.
- GSUB features this font now ships (for C1's allowlist): `calt case ccmp cv01 cv02 cv03 cv04 dnom frac lnum locl numr onum ordn
pnum sinf ss01 ss02 subs sups tnum zero`. On by default in HarfBuzz/browsers/terminals that shape: `ccmp`, `locl`, `calt`. Still
  no `liga` `dlig` `clig` `rlig` and no GPOS `kern`.
- Bytes: WOFF2 73 568 -> 75 944, Latin slice 28 324 -> 29 620 (the cv composites of the accented letters, the nudge composites,
  the GSUB), TTF 210 664 -> 218 284. Budgets unchanged.
- Tests (`test_family.py`, class `MonoFeatures`, shaped with uharfbuzz): every `calt` sequence shapes to N glyphs of advance 600
  with ink in the cell at 4 weights x 3 sizes; ASCII and code lines with `calt` off shape to the cmap's glyphs, with it on only
  `= ! < > - : / & |` change; runs left alone; the gaps close to <= 0.6 of before (>= 30 units); cv01-cv04 named, off by default,
  different outlines, accented a and l follow. `test_no_ligatures` now allows `calt`. All but the runs test fail on the round 11 font.
- Specimen: `specimens/features.png` (`python3 -I src/specimen_features.py`: calt off/on at 100/400/900 with cell ticks, runs,
  cv01-cv04 off/on).
- Later (B2): drawn cell-preserving shapes for `-> => <= >= != ==` (a shaft that reaches into the next cell, joined bars), each
  output still 600 wide; needs a design pass. B5 italic, B6 Armenian/IPA, B7 Nerd family as in the comparison.

v1 score vs JetBrains Mono + Geist Mono: overall 7.78; rhythm 7.25, weight axis 9.04, shape 8.56, colour 6.69,
small sizes 9.84, optical sizes 1.27 (the refs have no opsz axis, so that row is not meaningful).

Known gaps: Black's O Q A 6 9 0 are still squeezed slightly (~0.9); wide non-Latin glyphs (Cyrillic Ш Ж, Georgian, Hebrew) and
the flattened composites (Ǆ Ǉ Ǌ) are squeezed rather than redrawn (round 13 redrew the
tonos capitals, round 16 the polytonic ones, and round 13 Љ Њ № Ĳ Œ љ њ œ ĳ); Ω's legs keep small notches at the join (Ώ's are clean); stacked Vietnamese
capitals reach over the line box (to 1206 at Black; the win metrics hold them); Black is a little darker than JetBrains Mono's; f's
crossbar is short on the left; no italic.

Round 12, QA and build gates (fonts/COMPARISON-openmono.md cluster C; design untouched, VF outlines identical).

- Coverage: 1,773 characters, 2,009 glyphs. Generated at build into `coverage.json` (per Unicode block, from the cmap);
  `test_qa.Coverage` fails when this line or the file drifts from the font (C4).
- Shipped features pinned (C1): `GSUB_FEATURES` / `GPOS_FEATURES` at the top of `test_family.py` must equal the font's feature
  tags. cv01-cv04 and calt (round 13) are listed; `kern` never joins GPOS.
- Statics (C3): `CascivoMono-{Thin,Light,Regular,Medium,Bold,Black}.ttf` (100/300/400/500/700/900 at opsz 14), cut by
  `fontTools.varLib.instancer` in the engine's save step (`STATICS` in `family.py`, `_save_static`), ttfautohint-hinted like Sans's.
  Regular and Bold share the legacy family; the others are `Cascivo Mono <Weight>` / Regular with typographic family 16/17.
  ~150-160 KB each. `test_qa.Statics`: every advance 0 or 600 and identical across statics, names, weight class, outlines match the VF.
- Monospace metadata: `post.isFixedPitch` 1, PANOSE family 2 / proportion 9 (`vf` hook). Font Bakery's only FAIL on Mono.
- Font Bakery 1.1.0 `check-universal` (C2), run on the VF and on the statics separately (together the family checks compare a VF
  with statics and fail on fsSelection and axis ranges): 0 FAIL. Accepted WARNs: `numberOfHMetrics` (296, not 3: marks are 0
  wide), `post` v3 (no glyph names, ~2 KB), no kerning (by design), `alt_caron` (d l L carons are drawn out, not checkable),
  overlapping path segments (stroke-built outlines overlap by design, flagged in glyf), unreachable glyphs (component-only parts),
  contour counts (statics: flattened composites, the dotted 0, slabbed letters).
- FreeType (C5, `test_qa.TerminalCells`): at 11-16 px, hinted (v40) and unhinted, VF, Regular and Bold statics, every ASCII and
  box glyph advances one rounded cell, and ─ │ ┼ ═ ║ ╬ ━ ┃ █ cover the cell (and line box) edge to edge: no seam.
- CI (C6): `cascivo-mono` job in `.github/workflows/fonts.yml`: build, committed fonts must match, unittests, Font Bakery.

Round 13, thin letters (`src/family.py`, `_redraw`; engine untouched, only these 23 characters' outlines differ).

- Ά Έ Ή Ί Ό Ύ Ώ were squeezed with their tonos (Ό's side 0.66 of Ο's at 900, Ή's stem 0.68 of Η's). Redrawn: a narrower tonos, 40 units
  off the letter (30 at Black), over the shoulder of Ά Ό Ώ; the missing width comes out of the counters. Stems >= 0.9 of the plain
  letter's, but Ή and Ύ go down to 0.83 and 0.81 above 400 (were 0.68 and 0.65): at 0.9 Ή's counter was a slit and Ύ a wedge. The oxia duplicates (U+1FBB ...) are now references to them. Ώ is the engine's Ω (one stroke from foot to foot).
- Љ Њ Ĳ Œ carry Ш's stem (57 59 52 51 -> 68 68 69 69 at 400, 107 103 95 100 -> 117 117 119 119 at 900; Ш 68 / 119); №'s N 50 -> 60 and
  93 -> 101, 0.85 of Ш's: kept lighter for the white in N (0.95 not tried). Their ink is 530 wide, 538 at Black.
- љ њ œ ĳ were 0.66-0.79 of n's stem; now 0.78-0.83, as ш and m, which carry three stems in the cell too. At Black љ's bowl takes a tenth of the free white from its left
  counter: at opsz 8 it was 0.21 of b's, now 0.26 as њ's.
- Bytes: VF WOFF2 80 184 -> 80 376, Latin slice 30 668 -> 30 828 (round 13 whole, with the engine). Tests: `test_r13.py`.

Round 16, polytonic capitals and ≤ ≥ (`src/family.py`, `_poly_caps`; engine untouched).

- Capitals with breathing or varia (Ἀ to Ὼ, Ῥ) were squeezed whole with their marks: Ἢ's stem 0.61 of Η's at 400 and 0.52 at 900. One rule
  for all: smaller marks (0.6-0.8 of their width, tops at the tonos's), the letter redrawn beside them out of its counters, TONOS_GAP
  off. Stems >= 0.8 of the plain letter's at every weight. A series (Ἂ Ἃ Ἄ Ἅ) shares one letter. The perispomeni stands over the
  breathing and reaches in over the letter, so Ἦ is as wide as Ἠ. Black's Ω beside two marks turns in less: its feet met.
- With an iota below (ᾈ ...) they are references to the capital without it. Ᾰ Ᾱ Ῐ Ῑ Ῠ Ῡ have breve and macron over the letter, as Ă Ā;
  Sans and the siblings set them before it.
- ≤ ≥ have the flat tip of < > (`glyphs._tip`).
- Bytes: VF WOFF2 81 184 -> 78 668, the Latin slice 30 732 -> 30 840. Tests: `test_r16_mono.py`.

Round 17, terminals (`src/{family,box}.py`; engine untouched).

- `||` is out of `calt`: 50 units apart, two bars were one at 11-14 px. `|>` and `<|` still close up.
- Signs of command-line tools, missing until now (a fallback font broke the grid): ● ○ ◉ ◯ ⏺ ◆ ◇ ■ □ ▶ ◀ ⎿, the spinner's ✢ ✳ ✶ ✻ ✽ and
  braille are in `box.py`, the same at every weight as the box lines; ❯ ❮ ⇒ ⇐ ▸ ✔ ✖ follow the weight (`family.py`). Shapes sit on the
  operators' axis (294), the spinner on `*`'s middle (344), ▸ is ▾ turned.
- Braille is 254 composites of U+2801's dot on a 300 x 325 lattice that runs on across cells: dot graphs stay even. U+2800 is empty.
- ✗ wider with a lighter pen at Black: its arms had filled all but two nicks. ✖ is square and off the baseline, so it is no bold X.
- None of the new signs are in the Latin slice. Tests: `test_r17_mono.py`.
- Bytes: VF WOFF2 80 224 -> 82 048 (budget 120 000), Latin slice 30 896 -> 30 888; static files +22 to +23 KB each.

Major round (`src/{family,box,italic,joined}.py`; engine untouched). Measured against JetBrains Mono, Geist Mono, Fira Code, Cascadia Code.

- Look-alikes: the l has a tail under its top slab and the 1 stands on a foot. Rasterized at 12 px, l and I differed in 13 % of their ink,
  l and i in 13 %; now 28 % and 29 % (the references' l and I: 17-39 %). The slabbed l is `cv05`. This reverses round 8's "no foot on 1":
  its reason was the slabbed l.
- `-` 0.80 -> 0.93x the references' ink at 400, `|` 0.81 -> 0.88x, W 0.86 -> 0.91x.
- `calt` no longer moves `::` `|>` `<|` `!=` `!==`: at 12-13 px they were blots, and `!==` left a hole before it.
- `ss03`, off by default: `-> <- <-> => <=> == === != !== <= >=` as joined signs (`joined.py`), each character still 600 wide.
- New signs (`box.tools`, the same at every weight, and `family._pointers`, on the arrows' pen): ▲ ▼ △ ▽ ◂ ▴ ☐ ☑ ☒ ☆ ✘ ➜ ↳ ↕ ⇥ ⇤ ⏎ ⇧ ⌃ ⌥ ⌫
  ⏵ ⏴ ⏸ ⏹ ◼ ◻ ⌈ ⌉ ⌊ ⌋ and Powerline U+E0A0-E0A2. Not in the Latin slices.
- Italic (`italic.py`): the engine's italic path (leaning pen, single-storey a, descending f) plus i and l with tails. Every cell step runs in
  upright space, so letters are centred as they stand and lean out by at most 75 units (the references: up to 87). Box lines, braille,
  arrows, shapes and operators do not lean. `cv02` and `cv03` are not in the italic: its a and f are those. `coverage.json` counts the upright.

Round 20, ď ť and the signs of bold code (`src/family.py`; engine untouched). Ink is a sign's beside the 5's, over JetBrains Mono's.

- ď ť: the caron lay on the stem at every weight and size, one shape with the letter. They are drawn for the cell (`_beside_caron`): the d
  narrower at its left, a caron 34 units clear of the stem at the right; ť's stands CARON_UP higher and is as short as the crossbar needs.
- { } 0.86 / 0.80 -> 0.97 / 0.95 at 700 / 900 (`BRACE_PEN` 0.7 -> 0.85). The jump to 1.4 that made round 8 go so low was `_delims`: from a pen of
  about 0.75 on, the stem's own edges reached the outer 0.3 of the box and were moved with the hooks. `BRACE_STEM` keeps them out.
- € 0.85 / 0.78 -> 0.96 / 0.92, $ 0.90 / 0.89 -> 0.94 / 0.95. Mono sets its own `EURO_*`, `DOLLAR_LIGHT` and `SEC_PEN`: at the -0.08 planned for the
  other families' $ Black's counters closed in the cell (1,100 square units at opsz 8, now 3,300).
- % drawn for the cell, not squeezed: 0.82 / 0.80 -> 0.90 / 0.89. Heavier rings meet the slash. § wider: 0.64 -> 0.79 at 400; Black keeps its pen.
- Bytes: VF WOFF2 85 960 -> 86 272, Latin slice 33 468 -> 33 524. Tests: `test_r20_mono.py`.

PR #391 merge, Nerd Fonts icons and drawn ligatures (`src/{family,icons,ligatures}.py`).

- 113 Private Use Area icons on the standard Nerd Fonts codepoints, in the full upright and italic fonts but not the Latin web
  slices. `box.py` keeps its newer Powerline branch, line-number and lock at U+E0A0-E0A2; `icons.py` supplies the other codepoints.
- `ss04`, off by default, draws 56 cell-preserving operator sequences. The default `calt` and the earlier opt-in `ss03` keep the
  major round's legibility decisions: `:: |> <| != !== ||` still stay apart unless `ss04` is explicitly enabled.
- Every output keeps the 600 advance. Shifted variants centre the complete base outline, including raw tip contours, before shifting;
  the final ink stays within the 60-unit diagonal allowance (with a 2-unit rounding margin). This fixed older shifted variants that
  had reused uncentred base coordinates outside the original 16-sequence test list.
- `f` keeps PR #391's balanced crossbar (`F_BAR_LEFT = 60`).
- Gates: all 105 tests under `fonts/cascivo-mono/src`, including every `ss04` sequence at 4 weights x 3 optical sizes, the icon cell
  checks, and the upright/italic suites from the major round.

Round 22, ss04, icons and marks (`src/{ligatures,icons,joined,family}.py`).

- `ss04` drew `-> => <-` with their tips backwards, `<= >=` as arrows and `!=` as a loose slash. The 11 sequences it shares with `ss03` now use
  that feature's `op.*` pieces, and `-->` `==>` `--` `---` `->>` `<!--` are built from them (new: `op.one.through`, `op.one.last` for `->>`).
- The other 39 are composites of the plain characters, moved by their ink (`GAP` 35 to the edge) instead of by a fixed step, which had run
  `++ <> && %% www +=` into each other. They lean in the italic as their characters do; before, `www` stood upright there.
- `|>` and `<|` are the two signs set close, not a bar with a shaft: `|->` is another operator.
- Icons: 65 of the 113 were one black square (a badge whose letters were filled in). Removed, so that a terminal's fallback font shows its logo.
  The other signs are redrawn on one 500-unit box around y 365, with real holes. U+E0A3 is the column number, not a globe; U+E0B4-E0B7 are half
  discs that bulge both ways; U+E0C0-E0C1 are gone (no flame). U+E613 E617 E702 E760 share a glyph with U+F07B F015 F418 F120.
- ✓ ✔ read as √: 0.72 of the cap height instead of 1.02, 530 wide. `test_check_and_ballot_marks` had held it at the capital's height.
- ≈ was two of the font's ~ (95 thick at Regular beside ='s 70). Drawn with 1.08 of ='s pen.
- Tests: `test_r22_mono.py` looks at the picture (tips, crossed bars, holes, twins), all 13 fail on round 21's fonts.

Round 30, terminal signs (`src/{family,box,joined,icons}.py`).

- 29 signs command-line tools print and the font lacked, so that a fallback font shifted their columns: ℹ U+FFFD ⇡ ⇣ ⇕ ≡ ◎ ◌ ◐ ◑ ◒ ◓ ✦ ⬢ ⬡ ♥ ⚡ ␣ ↲
  ▪ ▫ ◢ ◣ ◤ ◥ ▰ ▱ ⧉ ☰. `box.status` and `box.BUILT` are the same at every weight; `family._status_signs` follows it. ⚡ is the bolt icon, ↲ is ↵.
- `_sign`: a sign that stands in the italic is the upright's drawing there, one for every optical size. Before, the ends of its level strokes leaned
  back in the italic (= + − still do: they are the engine's). That also pays for the new signs: the Symbols web file has a limit of 18,000 bytes.
- Logic and set signs (∀ ∈ ∧ ℕ ⟨ ...) are drawn but left out: with them the Symbols files are 20,400 and 21,800 bytes. They need a web file of their own.
- ✗ ✘ ✖ are ✕'s square cross with heavier pens, on the capitals' middle. Drawn as diagonals cut on the baseline, `✖ fail` read as `x fail`.
- `calt`: the hyphen of `->` and `<-` grows to its partner instead of moving; it had left 322 units of white after the r of `ptr->next` (218 without).
- `ss03` and `ss04`: the bars of `=>` and `<=>` are those of `=`; they met 9-10 units apart.
- The dot of i and j stands 25 units higher up to opsz 14. ⚠ is a filled triangle with its ! cut out.
- Tests: `test_r30_mono.py`.

Licence: SIL OFL 1.1, see [OFL.txt](./OFL.txt).
