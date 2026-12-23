# Font round 11: work packages

Working file for the round's threads. Delete it in the last commit of the integration branch.

Audited at `5b64e40c`. All four families rebuild to exactly the committed files. Mono, Serif and Condensed tests pass; the Sans suite is
green in CI on the same sources. So every defect below is one that no gate sees.

## Rules for every package

- Branch from `claude/font-round-11`, merge back into it. One PR to `main` at the end, none per package.
- **Commit source, tests and notes only.** Do not commit `fonts/*/fonts/*`, `coverage.json`, `comparison.json`, `apps/site/public/fonts/**` or
  `*.generated.ts`: every engine change rewrites them all, so they would always conflict. The integration step builds them once.
- Build in place to check, then `git restore` the generated files above.
- Each fix gets a test that fails on the current fonts. Never loosen a gate. A WOFF2 budget that has to grow is the owner's decision: stop and ask
  (one exception, for package B, is below).
- Build: `cd fonts/cascivo-sans && [CASCIVO_FAMILY=mono|serif|condensed] python3 -I src/build.py` (alone on 4 cores: Sans 3 min, Serif
  3.5 min, Condensed 1.3 min, Mono 15 s). The Sans test suite takes over 10 min: run the affected test files while working, the suite once at the end.
- Judge shapes by eye too: 12, 16, 48 and 96 px, at 100, 400, 700 and 900.

## Findings, ranked

1. **Mono's opening quotes hang at x-height.** `‘ “` reach 489 units at Thin, 561 at ExtraLight; the closing ones reach 700. The engine places
   them from Sans's comma depth (`lq` in `build.py`), but Mono caps its comma's tail (`COMMA_DEPTH`).
2. **`§` is broken in every family.** It is two overlapping S shapes; its middle counter is a sliver at Regular and gone at 800-900 (Sans, Condensed, Mono).
3. **`€ $ &` go pale in bold text.** Stroke over H's stem at 700 / 900, Sans against Inter: € 0.79 / 0.76 (0.92 / 0.94), $ 0.76 / 0.73
   (0.90 / 0.92), + 0.72 / 0.71 (0.83 / 0.85). The digits beside them hold 0.93, and £ ¥ hold 0.97-1.00, so prices look uneven.
4. **Common characters are missing.** Every family lacks `† ‡ ′ ″ ≈ ∞ ‰ № ₹ ₺ ₽ ₩ ₫ ₴ ₿`, subscript figures, superscript 4-9, `⅓ ⅔ ⅛` and U+2011.
   Sans, Serif and Condensed also lack `≤ ≥ ≠ ✓ ✗`, which Mono has. The site's own pages use `† ≥ ✓`.
5. **Arrows are not in the Latin web file.** `← → ↑ ↓` are drawn, but `LATIN` in `build.py` leaves them out, so the site's many arrows use a fallback font.
6. **Heavy carons are solid wedges.** `Ř Š Ď š č` at 900 carry a filled trapezoid in all four families; the notch is gone.
7. **Heavy Cyrillic clogs.** `я`'s counter at 900 is 0.22x R's in Sans (1,462 against 6,688 px at 500 px), 0.20x in Condensed; Serif's splits in two from 800.
   `π`'s legs nearly touch at 900, and `ζ`'s bar pokes out past its diagonal.
8. **Serif joins break.** At opsz 48, X falls apart at 600 (upright and italic), italic G at 700. Y has a slit at 600-700. m's arches close at 900
   because the feet merge; k has a stray hole at 700-900.
9. **Serif `+ =` are hairlines.** 0.42 of H's stem at 700 (Sans 0.72).
10. **`¶` and `©`.** `¶` has a hole and a notch in its bowl at every weight; `©`'s C is far smaller and thinner than Inter's.
11. **Mono Thin `ł`** is in two pieces at 100.
12. **Serif and Condensed have no CI.** `fonts.yml` builds, tests and path-filters only Sans and Mono. Font Bakery fails on Serif today:
    `family/vertical_metrics`, usWinAscent 1214 upright against 1283 italic.
13. **The site has no Serif italic.** The italic is built, but the page says "upright only" and only the upright loads, so italic text is slanted by the browser.
14. **`fonts/README.md` is stale:** "Not wired into the site yet", Serif "upright only", v1 scores.

## Packages

### A. Engine shapes: `claude/font-round-11-shapes` (Opus)

Findings 2, 3, 6, 7 (except Serif's split) and 10. Owns the existing glyph functions in `cascivo-sans/src/glyphs.py`, the accent code in
`composites.py`, `cyrillic.py`, `greek.py`, and a new `src/test_r11_shapes.py`.

Done when:

- `§` keeps an open middle counter at 100-900 in all four families;
- `€ $ & +` reach at least 0.85 of H's stem at 700 and 900 in Sans, with their counters open;
- the caron has a visible notch at 900, `я`'s counter is at least 0.4x R's, `π`'s legs are clear, `ζ` has no spur;
- `¶` has a clean bowl, `©`'s C is within 10% of Inter's size;
- Sans advances pinned by `test_advances_at_regular_match_a855b5e0` have not moved, and all four families' suites pass.

### B. Coverage: `claude/font-round-11-coverage` (Opus)

Findings 4 and 5. Owns a new `cascivo-sans/src/symbols.py` (keep new glyphs out of `glyphs.py`, so A and B do not collide), its registration and `LATIN` in `build.py`, and
a new `src/test_r11_coverage.py`.

Done when:

- every character in finding 4 is in all four families, and shapes with the right width (Mono: 600, inside its cell; its own `≤ ≥ ≠ ✓ ✗` stay);
- `frac`, `sups` and `subs` still work, and tabular currency signs match the figures' advance;
- `← ↑ → ↓` are in the Latin file: measured at about +500 bytes (Sans 41,228 -> 41,708, italic 45,052 -> 45,560), inside the budgets
  (43,000 / 46,600). Then `≥ ≤ ≠ † ‡ ′ ″ ✓` in that order, as far as the budgets allow;
- the full Sans file has 3.7 KB of headroom (89,132 of 92,900). If the new glyphs need more, B may raise the full-charset
  Sans budgets by up to 5%, only as far as needed: `CascivoSans[opsz,wght].woff2` to 97,500, `CascivoSans-Italic[opsz,wght].woff2` to 105,900,
  `CascivoSans-Regular.woff2` to 38,400. The Latin budgets stay. This was the project coordinator's call, not Adam's: say so in the test's comment
  and in the PR, so Adam can reverse it.

### C. Serif and Mono: `claude/font-round-11-siblings` (Opus)

Findings 1, 8, 9, 11, Serif's split `я` and the usWinAscent mismatch. Owns `cascivo-serif/**` and `cascivo-mono/**`, no engine files.

Done when:

- Mono's opening and closing quotes reach the same height within 6 units at every weight and optical size;
- a new raster test finds one piece and no stray hole over 4 px (500 px em) for A-Z a-z and `я ł`, at 100-900 and opsz 8, 14 and 48, in Serif and Mono;
- Serif `+ =` reach at least 0.6 of H's stem at 700, and Font Bakery has no FAIL on Serif.

### D. CI, site and docs: `claude/font-round-11-delivery` (Sonnet)

Findings 12-14. Owns `.github/workflows/fonts.yml`, `apps/site/**` (not generated files), `scripts/fonts/**`, `scripts/checks/font-site-sync.test.ts` and `fonts/README.md`.

Done when:

- Serif and Condensed have the same CI job as Mono, the path filters cover all four families and their site copies, and an engine change runs all four;
- the Serif italic is loaded, offered for download and testable on `/cascivo-serif`, and the copy no longer says "upright only" there;
- the README is true. `vp check` and the font site tests pass.

## Order

A, B, C and D can run at the same time. Merge **A, C, B, D**: shapes first, then the families that sit on them, then new glyphs, then CI last, since D's
Serif job only passes once C is in.

Then one integration step on `claude/font-round-11` (Opus): merge, rebuild all four families, regenerate `comparison.json` if Sans moved, `pnpm regen`, run
every font suite and Font Bakery, `pnpm ready`, delete this file, open the PR.
