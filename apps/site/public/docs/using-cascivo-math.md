<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/using-cascivo-math.md
  registry v1.17.0 · generated 2027-01-01
-->

# Using Cascivo Math

Cascivo Math is the font for formulas on a page set in Cascivo Sans. You write the formula as
[MathML](https://developer.mozilla.org/docs/Web/MathML), the browser lays it out, and the font supplies
the signs, the italic letters and the measurements. No script runs on the page, and the formula stays
text: it can be selected, copied and read by a screen reader.

See it at [cascivo.com/cascivo-math](https://cascivo.com/cascivo-math).

## Load the font

Copy `CascivoMath[opsz,wght].woff2` from
[`fonts/cascivo-math/fonts`](https://github.com/cascivo/cascivo/tree/main/fonts/cascivo-math/fonts) next
to your CSS. It is not on npm. Load [Cascivo Sans](https://cascivo.com/cascivo-sans) too: the web file
of Cascivo Math has no upright letters and no figures, they come from Sans.

```css
@font-face {
  font-family: 'Cascivo Math';
  src: url('CascivoMath[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-display: swap;
}

:root {
  --cascivo-font-math: 'Cascivo Math', 'Cascivo Sans', math;
}
```

The `Prose` component sets `<math>` in `--cascivo-font-math`. Without `Prose`, add the rule yourself:

```css
math {
  font-family: var(--cascivo-font-math);
  font-weight: inherit;
}
```

- **Cascivo Math has to come first.** Browsers read the layout measurements from the first font only.
  With Cascivo Sans first, root signs disappear and brackets do not grow.
- **Do not add a `unicode-range`.** A font without the space character does not count as the first one.
  The file is downloaded only on pages that contain a formula anyway.
- **Keep `font-weight: inherit`.** Browsers reset the weight of `<math>`, so a formula in a heading would
  stay regular.

If you set nothing, `--cascivo-font-math` is `math`, the formula font of the browser, and nothing is
downloaded.

## Write a formula

Short formulas are easy to write by hand:

```html
<p>
  The area is
  <math
    ><mi>A</mi><mo>=</mo><mi>π</mi><msup><mi>r</mi><mn>2</mn></msup></math
  >.
</p>
```

Variables go in `<mi>`, numbers in `<mn>`, and operators, brackets and arrows in `<mo>`. A single letter
in `<mi>` is italic by itself. Add `display="block"` to `<math>` for a formula on its own line.

For longer ones, write LaTeX and convert it when you build the page. [Temml](https://temml.org) does
this, in Node and without a browser:

```js
import temml from 'temml'

const html = temml.renderToString('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', {
  displayMode: true,
})
```

Put the result into your HTML as it is. We test the font without Temml's own stylesheet, which sets
other fonts on `math`. Convert only LaTeX that you trust, or keep Temml's `trust` option off.

A long formula does not wrap. Put it in an element with `overflow-x: auto`.

## What is in the font

- calculus, sets, logic, relations, arrows, brackets, dots, `ℝ ℕ ℤ ℚ ℂ`, `ℏ ℓ ℵ`
- italic Latin and Greek letters
- larger forms of `∑ ∏ ∐ ∫ ∬ ∭ ∮ ⋃ ⋂ ⋀ ⋁ ⨁ ⨂ ⨀ ⨆ ⨄`, and roots, brackets, arrows, braces and lines of any length
- weights 100 to 900 and optical sizes 8 to 48, as in Cascivo Sans

Not in the font: script, Fraktur and bold alphabets (`\mathcal`, `\mathfrak`, `\mathbf` for Greek). The
browser takes those letters from another font.

The raised and lowered signs `⁺ ⁻ ⁼ ⁽ ⁾ ⁿ ₊ ₋ ₌ ₍ ₎` are not in the web file. They come from Cascivo Sans. In a
formula, use `<msup>` and `<msub>` instead.

## Browser differences

| Browser  | What to expect                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------------- |
| Chromium | Everything, including fraction and root bars that follow the weight                                   |
| Firefox  | Fraction and root bars stay at the regular thickness                                                  |
| Safari   | As Firefox. An operator missing from the first font is not drawn at all, so stay with the signs above |

## On the desktop

`CascivoMath[opsz,wght].ttf` also contains the letters and figures of Cascivo Sans, because a word
processor uses one font for the whole formula.
