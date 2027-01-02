# Cascivo Math

Cascivo Sans extended with the signs of formulas and a `MATH` table. Why and how it was planned: [PLAN-math.md](../PLAN-math.md).
How to use it: [Using Cascivo Math](../../docs/USING-CASCIVO-MATH.md).

Build (about 1 min): `cd fonts/cascivo-sans && CASCIVO_FAMILY=math python3 -I src/build.py`
Test: `python3 -I -m unittest discover -s fonts/cascivo-math/src`
Specimen: open `specimens/formulas.html` (40 formulas at 400 and 700; the tests read its characters).

| File                | What it holds                                                                         |
| ------------------- | ------------------------------------------------------------------------------------- |
| `src/family.py`     | the hooks the Sans engine calls                                                       |
| `src/signs.py`      | which characters the web file has                                                     |
| `src/draw.py`       | the drawings: signs, taller cuts, the parts of growing signs, italics from Sans       |
| `src/math_table.py` | the `MATH` table, written after the masters are merged and again after subsetting     |
| `src/phase0.py`     | the page that measures what a browser supports; run it again when a new version ships |

## What is easy to break

- **Everything in `signs.OPERATORS` has to stay.** WebKit does not draw an operator that the first font lacks.
- **The space has to stay in the web file.** Without it a browser does not treat the font as the first one.
- **OTS drops a `MATH` table silently** when it has no glyph info or no variants. `test_browsers_keep_the_math_table` checks.
- **fontTools neither merges nor subsets the variation data of `MATH`**, so `math_table.py` writes it at the end.
- **Nothing kerns a formula.** Each `<mi>` is a box of its own and no browser adds an italic correction behind a letter, so the
  sidebearings of the italic letters leave the room (`ROOM` in `draw.py`).
- **Chromium reserves the widest cut's width for every bracket**, so taller cuts stay nearly as wide as the small ones.
- **Chromium starts a root's bar up to a pixel late.** The sign therefore ends in a short piece of the bar (`SEAM`).

## Known limits

- Firefox and Safari ignore variation data on `MATH`: fraction and root bars keep Regular's thickness.
- In Chromium, pixel rounding can leave faint steps in the stem of a very tall bracket at 1x density.
- `ℝ ℕ ℤ ℚ ℂ` gain little weight towards Black; a double stroke leaves no room for it.
- No script, Fraktur or bold alphabets, no `ϰ` and `ϴ`. `⟦ ⟧`, `↩ ↪` and `⟷` do not grow.
