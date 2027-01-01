# Plan: Cascivo Math

Status: all phases done. The recommended decisions (end of the file) are taken. What to know before changing the font: [NOTES](./cascivo-math/NOTES.md).

## Goal

Formulas on a page set in Cascivo look like Cascivo, scale with its weights, copy and read aloud as
math, and cost nothing on pages without them. The browser lays them out (MathML); the font supplies
the signs and the OpenType `MATH` table.

Not goals: typesetting LaTeX inside the font as [TexFont](https://github.com/theblazehen/texfont)
does (1.7 MB, 60,803 of 65,535 glyphs, widths frozen in substitution rules, so no weight axis), and
matching TeX's coverage in v1.

## Why a separate font

- The browser reads `MATH` from the first font in the stack, so a formula needs its own first font.
- Sans ships 95,244 bytes against a budget of 95,300. The signs do not fit there.
- Today a root sign in MathML set in Cascivo Sans is dropped without a warning, so the formula is wrong.

## What was tested

A throwaway font (space, `√` with three taller cuts, `∫`, a `MATH` table) in Chromium 159, with
Cascivo Sans behind it:

| Question                                                  | Result                                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Can the font hold signs only, letters coming from Sans?   | Yes, with `font-family: 'Cascivo Math', 'Cascivo Sans'`                               |
| Does Sans first, Math second work?                        | No: no root sign, and `MATH` is ignored                                               |
| Can fraction and root bars thicken with `wght`?           | Yes: variation data on the `MATH` constants works in HarfBuzz and Chromium            |
| Does `unicode-range` work?                                | Only if it includes U+0020. Without the space, the browser does not treat it as first |
| Where do the default italic variables (`<mi>`) come from? | U+1D44E and on. Cascivo has none, so the test machine used FreeSans                   |
| Does fontTools merge `MATH` across masters?               | No: `varLib` ignores the table, so the build writes it after the merge                |
| What makes browsers drop the table?                       | The sanitizer (OTS) discards a `MATH` table with no glyph info, with no visible error |

## Phase 0 results

`python3 -I fonts/cascivo-math/src/phase0.py OUT_DIR` writes a page that measures these in any browser. Run on Linux, and on an iPhone for Safari:

| Check                                          | Chromium 159 | Firefox 162 | Safari 27.2 (iPhone) | WebKitGTK 2.48                    |
| ---------------------------------------------- | ------------ | ----------- | -------------------- | --------------------------------- |
| Upright letters come from Sans                 | yes          | yes         | yes                  | yes                               |
| Italic variables come from the math font       | yes          | yes         | yes                  | yes                               |
| Roots, brackets and display integrals grow     | yes          | yes         | yes                  | yes                               |
| `MATH` constants are read                      | yes          | yes         | yes                  | yes                               |
| `MATH` constants vary with weight              | yes          | no          | no                   | no                                |
| Scripts use the small optical size             | yes          | yes         | yes                  | no, and body text does not either |
| Operators missing from the math font are drawn | yes          | yes         | not tested           | **no**: minus and arrows vanish   |

What follows from it:

- **The math font carries every operator**, also those Sans has (`+ − = × ÷ ± < > ≤ ≥ ≠ / | ( ) [ ] { } → ← ↔`). In WebKit
  `−b` became `b`: a wrong formula, with no visible error. A test compares the cmap with this list.
- **Bars keep Regular's thickness at every weight in Firefox and Safari.** Variation data on `MATH` needs HarfBuzz 15; 14.6
  ignores it. Regular's constants must therefore look right from 100 to 900, and the variation is an improvement on top.
- **Taller bracket cuts keep nearly the same width.** Chromium reserves the widest cut's width for every bracket.
- **Fractions come out looser in WebKitGTK only.** Safari places them where Chromium does, so nothing needs to change for it.

## Design

- **Family:** `fonts/cascivo-math/`, Sans extended on the shared engine (`CASCIVO_FAMILY=math`), upright
  only. Strokes come from `_mathy(p)`, so `∈` weighs what `+` weighs.
- **Files:** `CascivoMath[opsz,wght].woff2` for the web (signs, every operator, italic letters, space) and a TTF for
  desktop that also carries Sans's Latin, Greek and figures, because Word has no fallback stack.
- **Letters:** math italic Latin and Greek (U+1D434 and on, and `ℎ`) reuse Cascivo Sans Italic's
  outlines. Upright letters and figures fall back to Sans.
- **Size:** aim for 45 KB for the web file. That is an estimate from Sans's 78 to 95 bytes per
  character plus the taller cuts; set the real budget from the first full build. If it is missed,
  drop `opsz` before dropping signs.

### Characters

| Set         | Content                                                                                     | Count                        |
| ----------- | ------------------------------------------------------------------------------------------- | ---------------------------- |
| Core (v1)   | calculus, sets, logic, relations, arrows, fences, dots, `ℝℕℤℚℂ`, super- and subscript signs | 125, 109 of them new to Sans |
| Italic (v1) | `𝐴`–`𝑧`, `𝛼`–`𝜔` and variants                                                               | about 110                    |
| Later       | the other signs TexFont's commands use; bold, script and Fraktur alphabets                  | 184 signs, plus alphabets    |

Core, new to Sans:

```text
∂∇√∛∜∏∐∫∬∭∮∀∃∄∅∈∉∋∌∧∨∩∪⊂⊃⊆⊇⊄⊅⊈⊉⊊⊋∓∘∙⋅∗∖⊕⊖⊗⊙∼≃≅≡≢≪≫∝∥∣∴∵⊢⊨⊥⊤⟂
⇒⇐⇔⟶⟵⟹⟸⟺↦↘↙↖⇌⟨⟩⌈⌉⌊⌋‖⋯⋮⋱ℓℏℵ∠△□ℝℕℤℚℂ⁺⁻⁼⁽⁾ⁿ₊₋₌₍₎⋃⋂≔≜
```

Serif, Condensed and Mono already draw `√` and map `∂` and `∏` to existing letters
(`symbols.py`, `composites.py`). Math redraws `∑ ∏ ∂`: as operators they are not `Σ П б`.

### Stretching

- Taller cuts plus an assembly for `( ) [ ] { } | ‖ ⟨ ⟩ ⌈ ⌉ ⌊ ⌋ √`. Angle brackets get cuts only.
- One display cut for `∑ ∏ ∐ ∫ ∬ ∭ ∮ ⋃ ⋂`.
- Horizontal: arrows, overline, over- and underbrace, wide hat and tilde.

## Work

Each phase is one PR and ends at its gate.

### Phase 0: browser check (done)

See the results above. **Gate, passed:** Safari on an iPhone draws the grown root, takes the letters from Sans and shows the
leading minus.

### Phase 1: engine and table (done)

- `CASCIVO_FAMILY=math` is Sans with more glyphs, not a design of its own (`family.EXTENDS`). A sibling family gets the engine's
  older drawings (`glyphs.R7` to `R10` are Sans only), so a `+` built that way would not be the `+` beside it.
- `family.WEB`: a family names the code points of its one web file, in place of the full and the Latin one.
- `cascivo-math/src/math_table.py`: constants from `params.P`, one value per master, written as variation data. It runs again on
  the web file, because the subsetter drops variation data that only `MATH` uses.
- **Gate, passed:** the four existing families build byte-identical; every glyph shared with Sans is the same at six places in the
  design space; `MATH` survives OTS; the bars are as thick as the drawn minus, and HarfBuzz 15 reads the same values.

Learned for later phases:

- Browsers reset `font-weight` on `<math>`, so formulas in bold text stay Regular. The `Prose` rule needs `font-weight: inherit`.
- Gaps must not be multiples of the pen, as TeX has them: at Black they pushed a subscript away from its letter.

### Phase 2: core signs, fences and roots (done)

Draw the core set with cuts and assemblies. **Gate:** no missing character in a list of about 40
formulas, rendered by Chromium at 400 and 700, light and dark; masters compatible; Font Bakery clean.

Result: 40 formulas rendered in Chromium (400 and 700, light and dark), Firefox (400 and 700) and WebKitGTK (400). One character came
from another font, the script `ℳ`, whose alphabet is planned for later; the specimen now uses `M`. Font Bakery: no failures.

### Phase 3: italic letters, spacing, budget (done)

Map the italic letters, fit italic corrections and script kerning (`f` before `)`, `V` with a
subscript), compare side by side with New Computer Modern Math and STIX Two. **Gate:** size budget set in
`test_family.py`; the owner judges the specimen.

Result: 45 KB without hints, which the sibling families do not ship either; the budget is 47,000 bytes. No browser adds an italic
correction behind a letter, so the letters' sidebearings leave the room and script kerning was dropped. Next to STIX Two Math, spacing and sizes
agree; `∬` and `∭` lacked the correction that tucks a subscript in, now fixed. New Computer Modern Math was not compared.

### Phase 4: ship (done, except the LaTeX step in `cascivo-web`)

- `fonts.yml` job, `families.ts`, `pnpm fonts:site:sync`, a `/cascivo-math` page with live formulas,
  `fonts/README.md`, licence and changelog.
- Token `--cascivo-font-math`, defaulting to `math` so nobody downloads anything, and one rule in
  `Prose`: `math { font-family: var(--cascivo-font-math); font-weight: inherit }`.
- A guide for writing formulas:
  - JavaScript: [Temml](https://temml.org) (MIT, 169 KB minified) turns LaTeX into MathML at build time.
    No runtime code and no new dependency for cascivo.
  - `cascivo-web` (not done): `pulldown-cmark` can parse `$...$`. The LaTeX to MathML step needs a crate;
    `math-core` and `pulldown-latex` were both updated in 2026. Separate PR, off by default.

### Left out until someone asks

- A `Math` component: `<math>` in `Prose` already works.
- The `\alpha` to `α` ligatures (102 rules, 672 bytes on Sans in a prototype). Independent of this plan. In Mono
  they break column alignment.
- Math in Serif or Condensed.

## Risks

| Risk                                                       | Answer                                                                                  |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| WebKit drops an operator the font lacks                    | The font carries every operator; a test holds the list                                  |
| Browsers drop a malformed `MATH` table silently            | A test runs OTS and checks that the table is still there                                |
| Someone puts Sans first and loses root signs               | The token holds the whole stack; the guide shows only that                              |
| Letter fit in formulas takes several rounds, as Sans's did | v1 is judged at 16 to 32 px only; display sizes come later                              |
| Copied shapes                                              | All signs are drawn by the engine. New Computer Modern and STIX are for comparison only |

## Decisions (the recommended ones are taken)

1. **Scope of v1:** core signs and italic letters (recommended), or the full 361 characters.
2. **Axes:** `opsz` and `wght` like the siblings (recommended: small scripts then get the sturdier
   small-size drawing), or `wght` only for a smaller file.
3. **Look:** plain sans signs that match `+` and `=` (recommended), or `∫` and `∑` with contrast
   closer to textbook math.
