# Cascivo Mono vs OpenMono

Analysis only; no engine change. Ideas only: no OpenMono or Iosevka glyphs or code are copied.
Sources: Cascivo `fonts/README.md`, `cascivo-mono/NOTES.md` + `CHANGELOG.md`, `cascivo-sans/README.md`
(engine, `src/`); OpenMono (github.com/anomalyco/openmono README, FONTLOG.md, releases, openmono.com), read 2026-12-06.
"unverified" = not found in the public pages.

## Comparison

| Area | Cascivo Mono (v1, round 10) | OpenMono 1.001 | Gap |
| --- | --- | --- | --- |
| Weights | wght 100-900, continuous (variable) | 9 static weights 100-900 | none (ours finer) |
| Widths | one cell (600), opsz 8-48 axis | 5 widths (cell 450-600), `font-stretch` 50-100% | they win: widths |
| Italic | none ("needs a decision") | all 9 weights x 5 widths, 11.8 deg | big gap |
| Variable font | yes (`opsz,wght` TTF + WOFF2 + Latin slice) | no, 90 static files | we win |
| Ligatures | none; tested absent (`liga/calt/dlig`) | 55 in `calt`, cell-preserving, on by default; 41 new shapes, 14 reposition | big gap |
| Alternates | `zero` (slashed), `ss01` dotted (Sans); dotted 0 default | `cv01` slashed zero, `cv02` single-storey a, `cv03` tailed f, `cv04` double-storey g; off by default | gap: no mono-specific cv/ss set |
| Stylistic variant family | none | "Kinky" (11 letters with alternate defaults) | optional |
| Coverage | Latin (incl. Vietnamese), Greek, Cyrillic; box, blocks, Powerline E0B0-B3, `<=` `>=` `!=` chars | ~3.5k chars: + Armenian, IPA; box, blocks, geometric | roughly even; they add Armenian/IPA |
| Nerd/icons | none | separate Nerd family, 10.9k icons (patcher v3.5.1), `WWID`/`NWID` | gap: no icon family |
| Wide (2-cell) glyphs | none; every glyph inside one cell (tested) | 341 two-cell glyphs (arrows, ellipsis) | design choice; document |
| Hinting | engine hints TTF (`hinting.py`, tested vs unhinted); mono not separately documented | unverified | even/unknown |
| Metrics/grid docs | NOTES: 600 advance, hhea=typo 1000/-300, USE_TYPO_METRICS, x 550, cap 700, box overshoot rules | FONTLOG: asc 965/desc -285, line 1250, cap 690, x 520, sidebearings per cell | even; ours not user-facing |
| Distribution | `fonts/` TTF + WOFF2 + Latin slice; "not wired into site yet"; no zips, no releases | zips per family (ttf/, woff2/, OFL.txt), tagged GitHub releases, `OpenMonoAll.zip` | gap |
| Setup docs | Sans README has `@font-face`; Mono has none | install per OS, `@font-face` with `font-feature-settings`, VS Code, Zed, Ghostty, WezTerm, kitty, Alacritty, iTerm2, ligature-off snippets | gap |
| Build/test/QA | Python engine, byte-reproducible; `test_family.py` (advances at 4 wght x 3 opsz, ink in cell, line metrics, box edges, blocks, operators axis, OTS, byte budgets); score vs JetBrains/Geist; Font Bakery (Sans) | Iosevka build + Punch; no tests/QA visible (unverified); CI = release + deploy workflows | we win |
| Specimen/website | PNG specimens per round, terminal specimen; no site page | openmono.com: weights, widths, ligatures, alternates, charset, try-it, install, FAQ, 12 languages | gap: no web specimen |
| Licence | Sans has `OFL.txt`; **Mono dir has none**; generator MIT | OFL 1.1, FONTLOG.md, copyright line | gap: Mono lacks OFL + FONTLOG |
| Docs quality | Deep internal logs, little adopter-facing | README + FONTLOG + FAQ (92 shape choices); count mismatch 3,526/3,527 | opposite strengths |

## Notes

- Our edge: variable axes, a test suite that enforces the cell (advance, ink-in-cell, line box, box-drawing edges),
  numeric scoring, byte budgets, reproducible build. OpenMono has no QA we could find.
- Their edge: it ships as a product: ligatures, italics, widths, release zips, per-tool setup docs, specimen site.
- "Cell-preserving" ligature = a `calt` substitution whose output glyphs each keep the 600 advance (N glyphs for N chars,
  context-aware shapes), so cursor, selection and column math stay exact. Fits our one-advance gate.
- Italic for Mono is blocked on an engine decision (Sans has an ITALIC path); a mono italic must keep one advance.
- Ligatures are a taste call; default-on is risky for terminals. Ship them as an opt-in feature (`calt` on, plus a `-NoLiga`
  or documented `font-feature-settings: "calt" 0`) and keep the no-ligature test for the default build, or flip the test to
  "ligature outputs keep one advance".

## Apply to Cascivo: ranked backlog

Value H/M/L; effort S/M/L. Ranked by value/effort inside each cluster. Clusters are independent (disjoint files);
cluster B touches the build/feature code and C's new tests should be written after B lands only for item B2.

### Cluster A: docs, distribution, licensing (no engine code)

| Id | OpenMono does | Change for Cascivo | Effort | Value |
| --- | --- | --- | --- | --- |
| A1 | OFL.txt in every zip | Add `fonts/cascivo-mono/OFL.txt` (copy Sans's, same RFN policy); same for serif, condensed; mention in each NOTES. | S | H |
| A2 | Install/`@font-face`/editor/terminal docs | New `fonts/cascivo-mono/README.md`: install per OS, `@font-face` (variable, `font-weight: 100 900`, Latin slice + `unicode-range`), `font-variation-settings` opsz, VS Code / Zed / Ghostty / WezTerm / kitty / Alacritty / iTerm2 snippets (variable-font support caveats per terminal). | M | H |
| A3 | Grid/metrics in FONTLOG | Add a "Metrics" table to the Mono README (UPM, 600 cell, asc/desc 1000/-300, x 550, cap 700, box overshoot, line-height advice) lifted from NOTES. | S | M |
| A4 | FONTLOG.md (design notes + history) | `fonts/cascivo-mono/FONTLOG.md` from CHANGELOG rounds (OFL convention). | S | M |
| A5 | Release zips (ttf, woff2, OFL) | `scripts/` zip task `fonts:release` -> `CascivoMono-<ver>.zip` (ttf/, woff2/, OFL.txt); static instances are item C3. Attach to GitHub releases by tag. | M | H |
| A6 | Specimen site | Page in `apps/site` driven by the font files: weight slider, opsz, charset, terminal sample, install block. Needs site wiring ("not wired yet"). | L | H (later) |
| A7 | npm/CDN style delivery | Publish `@cascivo/font-mono` (woff2 + css) - package, `isolated:check`, `pack:check`. | L | M (later) |

### Cluster B: OpenType features and shapes (engine/family code)

| Id | OpenMono does | Change for Cascivo | Effort | Value |
| --- | --- | --- | --- | --- |
| B1 | `cv01-04` off by default, named | `cascivo-mono/src/family.py`: add `cv01` slashed zero (already drawn), `cv02` single-storey a (Sans has it), `cv03` plain f, `cv04` single-storey g/serif-free alt; `featureNames`. Verify `ss01`/`zero` interplay in Mono. Tests in `test_family.py`. | M | M |
| B2 | 55 cell-preserving `calt` ligatures, on by default | Opt-in `calt` set (start with `==`, `!=`, `===`, `->`, `=>`, `<=`, `>=`, `::`, `//`, `&&`, `\|\|`, `...`): each sequence maps to N glyphs, each at advance 600 and inside its cell; contextual `calt` in the `.fea` emitted by the family hook. Update the "no ligatures" test to "default features unchanged + calt outputs keep one advance". Needs a design pass on new glyph shapes. | L | H |
| B3 | Reposition-only calt (14 of 55) | Subset of B2 with no new drawing: shift `:`/`*`/`-`/`~` vertically or nudge pairs; ship first as the small B2 slice. | M | M |
| B4 | `font-stretch` widths | Condensed already shares the engine; adding a `wdth` axis to Mono changes the one-advance contract. Do not. Instead document Condensed as the narrow sibling. | - | skip |
| B5 | Italic | Mono italic via engine ITALIC path, one advance, slanted-roman first (no cursive alternates). Needs engine decision + tests + new specimen. | L | H (later) |
| B6 | Armenian/IPA coverage | Not wanted for v1; Armenian draft exists in Sans (traced from Noto). Wide glyphs need the squeeze path. | L | L (later) |
| B7 | Nerd family (icons) | Separate patched build via an external patcher step, SIL-compatible licences listed. Packaging only. | L | M (later) |

### Cluster C: QA and build gates

Status: C1-C6 done (round 12, `cascivo-mono/NOTES.md`).

| Id | OpenMono does | Change for Cascivo | Effort | Value |
| --- | --- | --- | --- | --- |
| C1 | Documented ligature-off recipes imply a verifiable default | Add a check that the shipped `GSUB` features equal an allowlist (`kern` absent, `calt` only when B2 ships); fails on drift. `test_family.py`. | S | M |
| C2 | Font Bakery for Sans only | Run `fontbakery check-universal` (+ `check-fontbureau`/monospace profile checks) on Mono; record accepted warnings in `NOTES.md`; optional CI job. | S | M |
| C3 | 90 static files | Static instances of Mono (Regular, Bold, plus 100/300/500/700/900) via `fontTools.varLib.instancer` in `build.py` save step; needed for A5 and apps that ignore variable fonts. Test: advance identical across statics. | M | H |
| C4 | Count/discrepancy trap (3,526 vs 3,527) | Generate a `coverage.json` from the cmap at build; docs quote it; a test asserts docs counts match. | S | L |
| C5 | Terminal verification across terminals | Scripted render check (FreeType, existing `hinting.py` path) at 11-16 px: cell width equals rounded advance, no seam in box drawing. Extends round-3 tests. | M | M |
| C6 | CI on tag | Workflow: build, unittest, Bakery, zip (A5), attach to release. Cascivo's CI is the repo's; add a `fonts` job gated on `fonts/**` paths. | M | M |

## Suggested order

1. Cluster A: A1, A3, A2, A4, A5 (one PR, docs + zip script).
2. Cluster C: C1, C2, C3, C4 (one PR; C3 unblocks A5 statics).
3. Cluster B: B1, B3 (one PR), then B2; B5/B6/B7 and A6/A7 are later.
