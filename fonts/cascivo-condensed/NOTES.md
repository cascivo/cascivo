# Cascivo Condensed v2.1

Condensed sibling of Cascivo Sans, built by the Sans engine through the family hooks (`fonts/PLAN-families.md`).

Upright and, since round 24, italic. Build (about 2 min): `cd fonts/cascivo-sans && CASCIVO_FAMILY=condensed python3 -I src/build.py`
Test: `python3 -I -m unittest discover -s fonts/cascivo-condensed/src` (loads, Latin-1 cmap = Sans's, width 0.76-0.84
of Sans at 100, 400 and 900, o e a B d g b p q & 6 8 9 0 counters open at 900 / opsz 14 and 48, OTS, woff2 budget).
Specimen (Regular and Black, plus Black at 12/14/16 px): `python3 -I fonts/cascivo-condensed/src/specimen.py` -> `specimen.png`.

## Round 31 (small figures, fractions, $ and ₩)

Against Roboto Condensed (RC). All in `src/family.py`, gates in `src/test_r31_condensed.py`. Upright, opsz 14, 400 / 700 / 900; strokes are
the outline's area over half its perimeter:

|             | before          | after           | RC              |
| ----------- | --------------- | --------------- | --------------- |
| ² stroke    | 52 / 67 / 77    | 59 / 73 / 83    | 62 / 78 / 84    |
| ² height    | 457             | 421             | 391             |
| ¹ advance   | 281 / 310 / 331 | 225 / 240 / 251 | 330 / 335 / 338 |
| ½ advance   | 813 / 893 / 951 | 638 / 650 / 660 | 678 / 663 / 652 |
| $ stroke    | 69 / 95 / 114   | 69 / 96 / 117   | 79 / 111 / 123  |
| ₩ stroke    | 68 / 74 / 79    | 68 / 82 / 91    |                 |

- Every raised, lowered and fraction figure, and ⁺ ⁻ ⁼ ⁽ ⁾ ⁿ, are `SMALL_K` of the full ones, drawn at `SMALL_WGHT`; Black, which has no heavier
  weight to draw from, takes `SMALL_PEN` on top. `_small_figures` sets these on the engine for this family's build only.
- ¹ no longer stands in the other figures' cell, so `_fractions` sets every fraction on its figures' own advances, as `frac` sets a typed 1/2.
- The fraction slash is shorter and steeper, and tucks in beside its figures (`FRAC_*`). ∕ U+2215 is the same glyph.
- $ gains little: a fuller S closes its two counters at Black, opsz 8. Its bar is thinner instead, and the S a little wider.
- ₩ keeps the figures' advance, so its weight goes into the two outer strokes. Its bar is higher and its middle tip taller at Black.

## Round 30 (quotes, apostrophes, i dots)

Against Roboto Condensed (RC). All in `src/family.py`, gates in `src/test_r30_condensed.py`. At opsz 14, 400 / 700 / 900:

|                       | before          | after           | RC                |
| --------------------- | --------------- | --------------- | ----------------- |
| ’ advance             | 250 / 284 / 308 | 192 / 215 / 232 | 194 / 224 / 237   |
| “ advance             | 431 / 507 / 551 | 340 / 391 / 428 | 333 / 385 / 407   |
| ,” and .” kerning     | 0               | -62 / -73 / -80 | -83 / -137 / -139 |
| white between ’ and s | 80 / 62 / 53    | 39 / 26 / 21    | 36 / -34 / -41    |
| white under the i dot | 68              | 86              | 89                |

- ’ is an outline of its own (`_quote`), no longer the comma raised; ‘ “ ” ‚ „ ʻ ʼ ŉ are built from it (`_quotes`). The comma is as it was.
- The pairs are in `_quote_kerns`, both styles. ’a ’o and “J closed until they all but met (8 to 23 units); they are opened.
- The i and j dots rise by `DOT_LIFT` at every optical size but the upright's Caption, which the engine lifts already. ż ė ċ stay.
- `_own_composites` wraps `build.add_composites` once per build. Wrapped again for each master, it raised the italic's dots by 200 units.
- ( ) take a lighter pen at Black (`PAREN_PEN`). Round 27's `BLACK_PEN` entry for them never reached the stroke, so it is gone.

## Round 24 (Condensed Italic)

`ITALIC = True`: Sans's italic shapes (one-storey a, f and ß below the line, cursive Cyrillic) on this family's widths. All in
`src/family.py`, gates in `src/test_r24_italic.py`. What the upright's tuning did not fit:

| 900, opsz 48 unless noted              | first build | now       |
| -------------------------------------- | ----------- | --------- |
| ro / rd / ra rc rg rq (units of white) | 4 / 6 / 8   | 12 and up |
| EX / EA / to                           | 4 / 6 / 10  | 13 and up |
| /T, &f, X\\                            | -4, -2, 2   | 11 and up |
| f\\ (opsz 8), &– (opsz 14)             | -8, -8      | 9 and up  |
| B D E F P R bars over the stems        | 2           | 0-1       |

- Black's sidebearing factor is 0.82 (`SPACE_IT`; upright 0.76) and r has 0.2 more on the right (`R_OPEN_IT`). A text line is within 1% of the
  upright's at 400, 700 and 900.
- Signs, E before X and A, and αλ ιλ are kerned by hand (`KERN_OVERRIDES['italic']`). Τᾶ Γᾶ and lì get a little more than the engine gives (`IT_MORE`).
- The backslash runs further (`BACKSLASH_IT`): the slant had set it upright at Regular and leaning forward at Black, a second |.
- The engine corrects the slanted pen in step with `p.heavy`, which stops at 0.75 here (see round 10). Bars stood over the stems; the correction
  now follows `p.sans_heavy`. ẞ: the same, and its diagonal's end no longer stands out past the bar.
- Engine: `build.save_family` gives both styles one clipping extent (usWinAscent), as `save_all` does for Sans. Mono's and Serif's were equal.
- Left: at 900 the legs of л stand 0.17 of a stem apart (Sans Italic 0.19 and up), æ's notch at opsz 48 is 58 units (65), ₹ ₩ have 0.91 of the euro's ink
  (0.92). These gates read `test_r11_shapes.ALL`, which does not list the Condensed Italic.

## Round 23 (dots and raised signs)

Compared by eye and by ink with Roboto Condensed (RC). All in `src/family.py`, gates in `src/test_r23_condensed.py`. At opsz 14, 400 / 700 / 900:

|                       | before             | after              | RC                 |
| --------------------- | ------------------ | ------------------ | ------------------ |
| … dot (units)         | 124 / 166 / 195    | 114 / 148 / 172    | 109 / 152 / 165    |
| • diameter            | 278 / 332 / 372    | 244 / 270 / 290    | 212 / 243 / 252    |
| ™ ink against the 5's | 0.63 / 0.66 / 0.67 | 0.52 / 0.44 / 0.42 | 0.40 / 0.39 / 0.39 |
| ª ink against the 5's | 0.45 / 0.43 / 0.43 | 0.48 / 0.40 / 0.37 | 0.53 / 0.39 / 0.35 |

- … takes the full stop's dot, 10% smaller at Black; • is 0.88 of Sans's at Regular and 0.78 at Black. Both keep their advances.
- ™ ª º are outlines now, drawn at a weight of their own as the engine's small figures (`_raised`). ™ is 0.42 of the capitals, was 0.5, so its
  advance is shorter (622 -> 536 at Regular). ª º move by 2 units at Regular; Black gets 10 more on each side, as ª touched a 1.
- `build.mid_master` composes Bold a second time without `master()`, so a family that replaces an engine composite by an outline must keep
  its advance there: `_keep_raised`.

## Round 21 (signs)

- ẞ: its own drawing (`_eszett_capital`). Bold's foot ran into the stem and Black's diagonal touched it, so it read as a B. The foot and the
  bowl's bar now stand off the stem, the pen is up to 12% lighter, and the diagonal's end no longer shows as a step beside the bar.
- &: the leg starts a little narrower (`AMP_LEG_START`): its corner stood up to a unit out of the loop's left side from Thin to 800.
- From the engine (`glyphs.R21`): ₩ and ₦ on a lighter pen when heavy, ₺'s lower bar clear of its bowl, ¤ without slivers, → ← ↑ ↓ a little larger and heavier at Regular.
  Gates: `src/test_r21_condensed.py` and `cascivo-sans/src/test_r21_signs.py`.

## Round 18 (ampersand)

- &: the leg starts on the upper loop as drawn (`_ampersand`, gate in `src/test_r18_condensed.py`). The engine places it on an ellipse, and
  this family's squarer loop left a corner of it in the counter: a tooth 5.5 units deep at 100, 3.8 at 400, 1.5-2.4 at 700-900.
- r keeps its extra room before e o s (0.97-1.01 of nn at 400, Sans 0.81-0.86): it holds rn apart from m at 11-12 px, and the gain is too small.

## Round 16 (dieresis and tilde widths)

Both kept Sans's width on letters about 0.8 as wide (`src/family.py`, gates in `src/test_r16_condensed.py`). At opsz 14:

- Dieresis, ink at 400 / 700 / 900: 314 / 410 / 478 -> 284 / 341 / 382. Dot and gap at Black 0.8 of Sans's drawing; at Regular
  0.92 and 0.85, so the dot stays about the i's. White between the dots at Black 112 -> 90.
- Tilde (ĩ ñ õ ã): 336 / 377 / 406 -> 310 / 346 / 372, pen unchanged. No narrower, or Black's wave becomes a slanted bar.
- Breve left: at Black it now matches the dieresis (ĭ 376, ï 382).
- ΐ ΰ keep the full-size dot accent beside their tonos.
- Still closed without a kern pair: їй їб ї? ї) Дї ЇЇ at 700-900, and fä at opsz 8 Black.

## Round 10 (t, slash, guillemets, braces)

Sheets: `specimens/round10/` (`src/specimen_round10.py`): headlines at 48 and 96 px, UI labels at 12 and 16 px (now with
"Read/Write and/or «Oui» ‹non› {name}", "Home / Projects / Settings src\\app\\main"), tables and figures (tnum, 11/25/2026, 1/2)
at 12, 16 and 48 px, each in 100, 400, 700 and 900. No Roboto, Barlow or IBM Plex Sans Condensed on disk, so no refs. No italic
(upright only, see round 9's decision).

Remaining weaknesses carried in from round 9: braces at 0.88-0.93 of Sans, display Black crowded, I/1 and O/0 at 11 px, Black 1's
wide left sidebearing, no italic. A sweep of every Latin advance over Sans's (opsz 14, letters 0.79) found more: / \ 0.98-0.99,
« » ‹ › 0.93-0.96, and the Black t at 1.02, wider than Sans's own.

| opsz 14            | 400 before | 400 after | 900 before | 900 after |
| ------------------ | ---------- | --------- | ---------- | --------- |
| / \ advance / Sans | 0.98       | 0.83      | 0.99       | 0.83      |
| « » advance / Sans | 0.96       | 0.85      | 0.93       | 0.85      |
| { } advance / Sans | 0.93       | 0.79      | 0.88       | 0.74      |
| t ink / n ink      | 0.88       | 0.88      | 0.91       | 0.74      |

- **t (the root cause is family-wide).** The engine fades Black shapes in by `p.heavy`, which it reads off the stem. This family's
  Black stem is 0.87 of Sans's, so `p.heavy` stops at 0.75 at Black. The t kept a foot 0.94 of a stem past its stem (Black's is
  0.55) and inked 379 units, wider than Sans's Black t (376) beside an n 113 units narrower. At 12-16 px Bold and Black white
  opened after it: "start ed", "Set tings", "Project s". `tune` now stores Sans's heaviness (`p.sans_heavy`) and the t is drawn
  with it (`_t_full_heavy`): Black t ink 309, 0.74 of n (Sans 0.71). Its stem sits 1-2 units further left, so `T_LEFT`
  0.4 -> 0.46 keeps round 8's 18-unit gate on st, ct, rt.
- Slash and backslash: horizontal run at 0.83 of Sans's (`SLASH_RUN`), so it leans like the condensed diagonals; stroke unchanged.
- Guillemets and single guillemets: the chevron's run and the white inside a pair at 0.8 (`GUIL_RUN`); the arm keeps its width.
- Braces: the curls at 0.8 about the stem (`BRACE_W`, with round 9's `_narrowed`, as the parentheses).
- All are `override`s in `src/family.py`; the engine is not edited. New tests: `test_slash_guillemets_braces_condensed`,
  `test_black_t_condensed_like_sans`.

WOFF2: full 73,504 -> **73,776** bytes, Latin 31,104 -> **31,132** (+0.3%). The TTF grows 88 bytes; the rest is brotli noise
on changed outlines: SLASH_RUN 0.75-0.84 and T_LEFT 0.44-0.5 moved the full file between 73,624 and 74,072 with the same glyph set,
and this pair was the smallest that keeps every gate.

Before/after: 16 px Bold and Black "Get started", "Settings", "Projects" lose the hole after t; "Read/Write", "«Oui»",
"{name}" set as tight as the words beside them; at 96 px Black the t's foot is short and square, as Sans's.

Remaining: Regular t still inks 0.88 of n (Sans 0.76): its foot (2.1 stems past the stem) is drawn from the stem, not the counter,
so Bold, which interpolates, sits at 0.81. `* © ® °` stay at 0.92-0.98 (radial shapes; Roboto Condensed keeps them round too).
Display Black crowding, I/1 and O/0 at 11 px and Black "$1" are untouched.

Needs a decision: `p.heavy` at 0.75 affects every Black-only adjustment in the engine (joins, feet, crossbars, kerning floors),
not only the t. Making `heavy` read `p.sans_heavy` for all glyphs would apply Sans's full Black shapes everywhere, but it changes
most Black outlines and needs a full by-eye round; this round fixed the t only.

## Round 9 (punctuation widths)

Sheets: `specimens/round9/` (`src/specimen_round9.py`): headlines at 48 and 96 px, UI labels at 12 and 16 px, tables and figures
(tnum) at 12, 16 and 48 px, each in 300, 400, 700 and 900. No Roboto, Barlow or Plex Sans Condensed on disk, so no refs. No italic:
Condensed builds upright only (`ITALIC = False`), so the italic sheets are deferred (see below).

Remaining weaknesses read off the round 8 notes and the before sheets: Black brackets and parentheses at Sans's width, the
straight double quote wide at Black, display Black crowded, I/1 and O/0 at 11 px, Black 1's wide left sidebearing ("$1").
This round takes the first two and the hyphen, the punctuation that never condensed. At opsz 14, advance over Sans's
(letters 0.79):

|        | 400 before | 400 after | 900 before | 900 after |
| ------ | ---------- | --------- | ---------- | --------- |
| ( )    | 0.91       | 0.80      | 0.85       | 0.77      |
| [ ]    | 0.91       | 0.83      | 0.85       | 0.79      |
| "      | 0.90       | 0.83      | 0.89       | 0.81      |
| hyphen | 0.95       | 0.83      | 0.95       | 0.81      |

- Parentheses: the bow (Sans 123 units deep) at 0.75 (`PAREN_BOW`), the centreline scaled about the arc's ends, so the stroke
  keeps its weight. Ink at Regular 170 units (n 458): still a curve, not a bracket.
- Brackets: the arms at 0.85 from the stem's centre (`BRACKET_ARM`); the stem is untouched.
- Straight double quote: mark pitch at 0.82 (`QUOTEDBL_GAP`). The single quote and the curly quotes (round 3) are unchanged.
- Hyphen: bar at 0.84 of Sans's (`HYPHEN_W`), as the en dash. "2026-11-25" stops reading as long bars between narrow figures.
- All four are `override`s in `src/family.py`; the engine is not edited, so Sans, Serif and Mono build as before.

WOFF2: full 73,704 -> **73,504** bytes, Latin 31,060 -> **31,104** (+44, brotli noise on changed outlines; total -156).

Before/after: `(Mobile) [Beta] "Quoted"` at 48-96 px sets as tight as the words around it at every weight; 12 px "Email (required)
Name [optional]" loses the hole inside the brackets; table rows "[n/a]" and dates tighten. Letters and figures unchanged.

Checked and left: braces (0.88-0.93 of Sans) are rare in UI text; left for a later round. `$` and `#` already sit at 0.79-0.82.

Needs a decision: a Condensed italic (`ITALIC = True` is an engine switch, but it adds a second set of files (roughly
doubling the woff2 bytes), and every gate would need an italic pass).

## Round 8 (rhythm, rounds, figures; bytes)

Sheets: `specimens/round8/` (`src/specimen_round8.py`): UI labels (headline, buttons, tabs, tracked eyebrow, table header) at
12, 16 and 48 px in 400, 700 and 900; figures (proportional, tabular, prices, dates, 0/O, 1l1I, 3568 9696); rhythm
(nnnonono, nOnCnGnQ, HHOHHCHHGHHQ ooccee aass). No Roboto or Barlow Condensed on disk this round, so no refs.

- t: +0.4 S on the left at Black (by `p.heavy`, `T_LEFT`). Black t sat 11 units from its left neighbour's ink (n 35), and
  st, ct, rt touched at 12-16 px Bold and Black ("Get started", "Activity"). Now 21 at 900 / opsz 14, 23 at 700.
- c and e: +0.2 S on the right at Black (`CE_OPEN`): 14 and 16 units against o's 30, so cc, ce, ee clumped at 12-14 px. Now 19 and 21.
- Tabular 3: drawn at 0.97 of Sans's width (`THREE_W`, an `override('three')` that narrows `fw`): at Black display it inked
  475 units in a 493 cell (2: 445, 0: 459), 9 units from each edge. Now 461, the 0's width, 16 from the edge. Its bowls stay open.
- Bytes, same outlines: the WOFF2s transform hmtx too (left sidebearings rebuilt from xMin by the decoder) and take Sans's
  brotli tries. New engine hooks, no-ops for Sans: `family.woff2(font)` and `BROTLI_TRIES`.

WOFF2: full 75,700 -> **74,772** bytes, Latin 31,764 -> **31,496** (the design changes alone: 75,372 / 31,684).

Before/after: Black 12-16 px words with t (started, Activity, Hits) and runs of c/e no longer close up; 48 px headlines
and nnnonono rhythm unchanged by eye; Black table figures 3 and 0 now share a width. Regular is unchanged (all three fixes
fade in with weight).

Checked and left: Black i's sidebearings (21 against n's 35) are measured to its dot, which is wider than the thinned stem;
stem to stem it sits 34 units off, as n. o's sidebearings at Black are 25/30, as in Sans (engine). Tabular 6 and 9 at Black
display are 6 units off centre (18/12), as the engine centres control boxes.

Tried and dropped: `T_LEFT` 0.3 (+8 units; st still touched at 14 px Black). fontTools GPOS compaction (levels 1-9):
+300 to +2,600 bytes under brotli.

## v2.1 (round 3: by eye, against Roboto and Barlow Condensed)

Specimens: `specimens/round-next/` (before/after: labels tracked 0.2em, display, text, digits, zoom, 11 px caps).
Score 8.15 -> **8.20** (rhythm 8.97, weight axis 8.27, shape 8.84, colour 8.74, small sizes 7.97 -> 8.18).

- The 1: v2 shifted its outline, and the proportional 1 (the default figure) overhung its right side by 7 units at Regular
  and 44 at Black, so 12, 1l and 1/2 collided. Now the proportional 1 gets extra left sidebearing through a new engine hook,
  `glyphs.pnum_left`, and the tabular 1 is centred as in Sans.
- Black figures are narrower (tabular advance 0.82 -> 0.786 at Black) and looser (`SFIG`): the ink of Black 0 was 495 units,
  against Roboto Condensed's 427, and 0123 sat 30 units apart.
- Black word space +20 units (170 -> 204; RC 230): Black words ran together.
- The em dash is 0.72 of Sans's and the en dash 0.84: the em dash set as a double-width bar.
- The middle dot is 0.8 of the full stop's dot: between tracked caps it was a blob at Bold and Black.
- Black's double quotes are tighter (`glyphs.QUOTE_GAP_HEAVY`, a new engine constant; 572 -> 516 units, RC 408).

Tried and dropped: Black sidebearings 0.72 -> 0.76 or 0.80, and Black stems 0.92 -> 0.89. Display Black opened only a
little, and rhythm fell 0.1-0.2.

## v2 (round 2)

Mean a-zA-Z advance vs Sans (opsz 14): **0.80 at 100, 0.79 at 400, 0.80 at 900** (v1: 0.85, 0.89, 0.93).
Refs at 400: Roboto Condensed 0.84, Inter Tight 0.94 of Sans; at 900 RC 0.78.

Score (`score.run`, refs Inter Tight + Roboto Condensed, variable woff2 from @fontsource-variable 5.2.6):

|     | overall  | rhythm | weight axis | shape | colour | small sizes | optical sizes |
| --- | -------- | ------ | ----------- | ----- | ------ | ----------- | ------------- |
| v1  | 8.08     | 9.16   | 8.20        | 8.88  | 8.71   | 7.15        | 1.17          |
| v2  | **8.15** | 8.97   | 8.26        | 8.75  | 8.73   | 7.97        | 1.19          |

(v1's 8.06 in round 1 was against a slightly different download of the refs; 8.08 is v1 re-measured with these.)

What changed (`src/family.py`, no engine edits):

- `tune` factors per weight (Thin, Regular, Black): counters `WIDTH` (0.76, 0.70, 0.58), sidebearings `SPACE`
  (0.86, 0.78, 0.72), stems `STEM` (1.0, 0.95, 0.92); Black's horizontals and bars -8% (`BLACK_H`). Above Regular the
  factor is set so the product stays linear in the stem (`by_weight`, `R_*`): a plain linear factor times Sans's linear
  counter bent the Bold master off the Regular-Black line (a width kink at 700, the score's wstep). Thin keeps more white,
  as narrow hairline counters closed (score counter z -2 at 200-300).
- Rounds: superellipse `k` +0.08 (v1 +0.03): O C S s G read straighter-sided.
- Black joins: `glyphs.BLACK_JOIN` 0.45 -> 0.36 for this build only (module attribute set from family.py), so the bowl and
  arch joins of d b p q a g 6 9 thin more where they meet the stem. Together with the thinner Black stems and horizontals,
  e a s $ 8 & 6 9 stay open at 12-16 px (specimen bottom lines); v1's Black at Sans's stem weight crowded them.
- Small sizes: c gets +0.35 S on its right at Thin (fading to 0 at Regular; tight hairline cl read as d at 11 px),
  the 1's ink shift is per weight (0.10, 0.12, 0.16 of the figure advance; v1 0.07) as I/1 and l/1 overlapped at 11 px.
- Figures 0.82 of Sans's tabular advance (v1 0.85). r's +0.25 S right sidebearing kept.

Known gaps:

- Rhythm and shape dropped a little (9.16 -> 8.97, 8.88 -> 8.75): v2 is narrower than both refs at Regular, so its
  gap/counter and counter/ink ratios sit at the refs' edge. Counters at 500-900 read +0.7-0.8 z (open), at 200-300 -1.2 z.
- I/1 still overlaps more than the refs at 11-12 px (z 2-3.6), O/0 at 11 px Black (z 3.2): the 0 is narrower than O.
- Display Black (opsz 33-48) still looks crowded next to Roboto Condensed Black (mb, rg, bu). Looser sidebearings alone do
  not fix it (see v2.1). It needs wider Black counters or a lighter Black, so the score's rhythm will have to give.
- Black parentheses and brackets keep Sans's width (( 397 against RC 325, [ 352 against 268), and so does the straight
  double quote at Black (457 against 317).
- The 1 at Black still has a wide left sidebearing (it carries the 11 px I/1 gate), so "$1" opens a little.
- Optical-sizes score stays low (1.19), as for Sans against these refs. No italic; no glyph redraws; no site wiring.

Licence: SIL OFL 1.1, see [OFL.txt](./OFL.txt).
