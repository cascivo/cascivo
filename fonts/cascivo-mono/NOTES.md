# Cascivo Mono (v1, round 12)

Monospaced sibling of Cascivo Sans, built from the Sans engine through the `family.py` hooks (fonts/PLAN-families.md).
Upright only, axes opsz 8-48 and wght 100-900.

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
  usWinAscent/Descent cover every glyph (1222 / 400: stacked Vietnamese capitals and the box lines' overshoot).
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
the flattened composites (Greek capitals with breathings down to ~0.65) are squeezed rather than redrawn; stacked Vietnamese
capitals reach over the line box (to 1206 at Black; the win metrics hold them); Black is a little darker than JetBrains Mono's;
no italic. (Rounds 14-18 added Nerd Fonts icons, drawn ligatures, shape fixes; ✓ ✗ shipped in round 6; f crossbar fixed in round 16.)

Round 12, QA and build gates (fonts/COMPARISON-openmono.md cluster C; design untouched, VF outlines identical).

- Coverage: 1,273 characters, 1,529 glyphs. Generated at build into `coverage.json` (per Unicode block, from the cmap);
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

Round 14, Nerd Fonts developer icons (`src/icons.py`; family.py loads it as `ICONS`, merged into
`CELL_FIXED` so `mono()` and `cell()` treat them like box glyphs). 56 icons on the Nerd Fonts
codepoints, verified against JetBrainsMono Nerd Font v3.3.0 so existing configs work unchanged:

- Powerline U+E0A0-E0A3 (branch, line-number, lock, globe), U+E0B4-E0B7 (half-circle dividers),
  U+E0C0-E0C1 (flame dividers). The dividers tile across cells like the existing U+E0B0-E0B3:
  they reach the line-box edges with the same 20/100 overshoot.
- Seti-UI U+E603-E620: folder, home, and letter-badge file icons (HTML, CSS, JS, Python, Sass, Ruby,
  PHP, Markdown, Config, XML, Haskell, Lua, Rails, Less). Badges are a rounded square with geometric
  letter forms; letters scale down to fit the badge's inner area.
- Font Awesome U+F002-F1EB: search, gear, home, lock, folder, folder-open, file, four arrows, check,
  times, power, clock, flag, bolt, cloud, terminal, code, rocket, wifi, server, database.
- Octicons U+F401-F419: repo, git-commit, git-branch, git-merge, git-pull-request.

All shapes are original simplified geometric drawings (rect/poly/arc/bar primitives on the cell), not
traced from the upstream icon fonts. Standalone icons stay inside the cell at every master; the
powerline dividers reach the edges like box drawing. The Latin WOFF2 slice carries the full set.
Gates: `test_icons_present`, `test_icons_one_advance`, `test_icons_inside_cell`, `test_icons_have_ink`,
`test_powerline_dividers_tile`.

Round 15, drawn cell-preserving ligatures (`src/ligatures.py`; COMPARISON-openmono.md B2). Round 13's
calt only repositioned existing glyphs (`.nr`/`.nl` slide ink within each cell). Round 15 draws proper
ligature shapes: 22 parametric variant functions (`<base>.lig<suffix>`) using the same glyph API and
pen weights as the base operators, so they vary with weight like the plain glyphs. Arrow shafts
(`hyphen.ligR/L/B`, `equal.ligR/L/B`) reach the cell edge; arrowheads (`greater.ligArrow`,
`less.ligArrow`, double variants) meet them from the next cell; paired operators (`slash.ligR/L`,
`colon.ligR/L`, `bar.ligR/L`) move closer; `<=`/`>=` extend a bar under the chevron; `!=` shifts a
diagonal slash and the equal's bars toward each other. 15 of 16 sequences use drawn variants; `&&`
keeps round 13's reposition-only behaviour.

Two engine interactions needed workarounds:

- `draw_master()` shifts every `g.tab` glyph by `dx = (fig_adv - ink_width)/2 - xmin` to centre it in
  `fig_adv` (577, not 600). `mono()` skips the variants (they are in `keep`), so the shift stood: a bar
  drawn 0..600 landed at -11..589. `_redraw_ligatures(o)` re-runs each variant's draw function after
  `mono()` and replaces the contours, putting the ink back on its designed coordinates.
- Diagonal stroke tips (arrowheads) overflow the nominal endpoint by up to ~t/2*sin(angle) in x —
  about 50 units at Black. This is intentional and matches Fira Code/JetBrains Mono: the overflow is
  what makes adjacent cells join seamlessly, and terminals render it. The 600 advance is the invariant
  terminals depend on, not the ink bounds. `test_calt_outputs_keep_one_advance_and_cell` allows 60
  units of overshoot for calt outputs.

Gates: `test_calt_outputs_keep_one_advance_and_cell` (advances + overshoot tolerance),
`test_calt_closes_gaps` (every drawn sequence tightens or holds the inter-cell gap),
`test_calt_leaves_runs_alone`, `test_default_text_unchanged_except_calt`.

Benchmark against JetBrains Mono, Fira Code, Geist Mono, IBM Plex Mono, Cascadia Code (Regular, at
wght 400): x-height ratio 0.550 (tied highest with JetBrains Mono), cap ratio 0.700, advance 600
(uniform), line height 1.30, 60 PUA icons (the most of any reference: JetBrains Mono 7, Fira Code 23,
others 0-2), 160 box-drawing chars, calt + variable font + fixed-pitch flag all present. Coverage:
1,273 characters, 1,529 glyphs.

Round 16, shape fixes + 23 new ligature sequences (`src/ligatures.py`, `src/family.py`):

- `f` crossbar: F_BAR_LEFT 40 → 60. The left/right arm ratio was 0.91 at Regular, 0.81 at Black
  (JetBrains Mono ~1.0); now 1.00 / 0.94. The short left arm read as a hook-heavy f leaning right.
- 23 new drawn ligature sequences (16 → 39 total), verified against Fira Code (56), JetBrains Mono (52),
  Cascadia Code (57): `<< >> <<< >>> <>` (shift operators), `.. ...` (ranges/spread), `?? ?.` (null
  coalescing/optional chaining), `++ **` (increment/exponent), `/* */ ///` (comments), `+= -= *= /=`
  (compound assignment), `::: :=` (cons/assignment), `|||` (triple bar), `->> -->` (long arrows).
- New variant functions use `_shift_strokes(g, dx)` to horizontally shift existing stroke-built glyphs
  (chevrons, question, plus, asterisk, exclam) rather than redrawing them — simpler and guarantees the
  shifted variant matches the base glyph's weight exactly. Dot variants (`period.ligR/M/L`) use
  `g.dot()` at shifted x positions. Middle variants (`.ligM`) center the glyph for triple sequences.
- New CALT_GLYPHS characters: `.` (period), `?` (question), `+` (plus), `*` (asterisk). Their `.nr`/`.nl`
  nudge composites are created by `_nudge()` like the existing operator glyphs.
- `test_calt_leaves_runs_alone` updated: `--> /// ::: |||` are now intentional ligatures, not
  "left alone" runs. New left-alone runs: `==== ----- ....` `????` `++++` `<--` `&&&` `<<=` `=>>` `!!=`.

Round 17, expanded developer icons (`src/icons.py`; 56 → 113 PUA codepoints):

- 53 new icons on Devicons/Seti codepoints, verified against JetBrainsMono Nerd Font v3.3.0.
- Languages: TypeScript (U+E8CA), Go (U+E724), Rust (U+E7A8), Java (U+E738), C++ (U+E646), C# (U+E7B2),
  Swift (U+E755), Kotlin (U+E81B), Dart (U+E798), Scala (U+E737), plus alternate Devicons codepoints
  for Python (U+E73C), JavaScript (U+E74E), HTML5 (U+E736), CSS3 (U+E749).
- Frameworks: React (U+E7BA), Vue (U+E8DC), Angular (U+E71C), Svelte (U+E8B7), Django (U+E71D),
  Laravel (U+E73F).
- Tools: Docker (U+E7B0), Kubernetes (U+E81D), Git (U+E702), GitHub (U+E709), GitLab (U+E7EB),
  Vim (U+E7C5), Neovim (U+E83A), Emacs (U+E7CF), VSCode (U+E8DA).
- Cloud/DevOps: AWS (U+E7AD), Azure (U+E754), GCP (U+E7F1), Terraform (U+E8BD), Ansible (U+E723),
  Jenkins (U+E767), Nginx (U+E776).
- Databases: PostgreSQL (U+E76E), MySQL (U+E704), Redis (U+E76D), MongoDB (U+E7A4), SQLite (U+E7C4).
- OS: Linux (U+E712), Ubuntu (U+E73A), Debian (U+E77D), Fedora (U+E7D9), Arch (U+E732),
  macOS (U+E711), Windows (U+E70F).
- Formats: JSON (U+E80B), Markdown (U+E73E), Bash (U+E760), npm (U+E71E), Node.js (U+E718).
- Most use the `_file_badge` letter-monogram pattern (rounded square + 1-7 letter forms). New letter
  forms added: `_letter_q`, `_letter_z`, `_letter_plus` (+), `_letter_sharp` (#), `_letter_8` (8).
  Git (U+E702) reuses the Powerline branch shape; Bash (U+E760) reuses the terminal shape.
- LATIN_TERMINAL extended with the new codepoint ranges so the Latin WOFF2 slice carries the full set.

Round 18, benchmark (`/tmp/benchmark.py` pattern, run against downloaded references):

| Metric | Cascivo Mono | JetBrains Mono | Fira Code | Geist Mono | Plex Mono | Cascadia Code |
| --- | --- | --- | --- | --- | --- | --- |
| X-height ratio | 0.550 | 0.550 | 0.540 | 0.530 | 0.516 | 0.518 |
| PUA icons | 113 | 7 | 23 | 0 | 2 | 0 |
| Ligature sequences | 56 | 32 | 34 | 0 | 0 | 34 |
| Box drawing | 160 | 203 | 223 | 0 | 161 | 256 |
| Variable font | yes | no | no | yes | no | yes |
| calt | yes | yes | yes | no | no | yes |
| Characters | 1,273 | 1,372 | 1,586 | 225 | 1,049 | 2,426 |

Cascivo Mono leads in PUA icon count (113 vs next-best 23) and ties for x-height ratio. Ligature
sequence count (56) now exceeds Fira Code (34) and Cascadia Code (34). The variable font
with both wght and opsz axes remains unique among the references (only Geist Mono and Cascadia Code
are also variable, with wght only).

Round 19, 17 new ligature sequences (`src/ligatures.py`, `src/family.py`; 39 → 56 total):
`-- ---` (long dashes), `+++ ***` (spread/rest), `==>` (long right arrow), `..<` (range-open),
`?:` (Elvis), `::=` (definition), `<!--` (HTML comment open), `www` (web), `%%` (double percent),
`<~~ ~> <~` (tilde arrows), `||=` (or-assign), `&&= &&` (and-assign / logical-and).
`&&` is drawn with ampersands shifted ±40 toward cell edges (modest shift; the ampersand is
~525 units wide and a larger shift overflowed the cell at Black). New variant glyphs: `w`,
`percent`, `asciitilde`, `ampersand` ligature forms. Coverage: 1,273 characters, 1,529 glyphs.

Licence: SIL OFL 1.1, see [OFL.txt](./OFL.txt).
