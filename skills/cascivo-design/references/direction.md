# Choosing a direction

Use this when no `frontend-design` skill is installed. Decide all five before writing markup,
in about five minutes. The aim: someone who sees the page for two seconds can say what it is
for and would not mistake it for another product.

## 1. Start from the subject, not from "modern"

Write one line: who uses this, where, in what mood. Then name a real-world reference the
subject already has: a ledger, a seed catalogue, a flight strip, a lab notebook, a concert
poster, a transit map, a field guide. Take the palette, type and signature from that
reference. "Clean and minimal" is not a direction; it is the absence of one.

## 2. Type pairing (`--font-display`, `--font-body`)

Pick a display face with character and a quiet body face. No web fonts unless the project
already loads them; these system stacks need no network:

- Old-style serif: `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`
- Transitional serif: `Charter, "Bitstream Charter", Cambria, Georgia, serif`
- Slab: `Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", serif`
- Humanist sans: `Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", sans-serif`
- Geometric sans: `Avenir, Montserrat, Corbel, "URW Gothic", sans-serif`
- Industrial sans: `Bahnschrift, "DIN Alternate", "Franklin Gothic Medium", "Nimbus Sans Narrow", sans-serif`
- Mono: `ui-monospace, "Cascadia Code", Menlo, Consolas, monospace`
- Rounded: `ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, sans-serif`

Contrast the pair (serif display over sans body, mono labels over serif text). Set display
type large and tight (line-height 1.05 to 1.2); weight and size carry hierarchy, not colour.
Stay on the type scale; if the display needs a bigger step, declare it in `DESIGN.md`.

## 3. Palette (`--accent`, `--primary`, `--background`, `--surface`, `--text`)

- One dominant neutral that is not pure white or pure black: tint it toward the accent
  (`oklch(0.98 0.01 <hue>)` paper, `oklch(0.2 0.02 <hue>)` ink).
- One accent, saturated, used on under 10% of the surface: the primary action, one highlight.
- Optionally one secondary for data or status. Stop at three hues.
- Text on background at 4.5:1 or more; text on the accent too. `check` measures it.
- Avoid the defaults: blue-600 on white, purple-to-blue gradients, grey-on-grey cards.

## 4. Motion (write one sentence in `DESIGN.md` under Motion)

One rule, for example "only the thing the user just acted on moves". Use the `fast` / `base`
/ `slow` tokens. No entrance animation on scroll. Everything stops under
`prefers-reduced-motion`.

## 5. One signature element (`--signature`)

One thing a visitor would describe to someone else, built from CSS and tokens, used once or
as one repeated motif. It must come from the subject:

- a ruled ledger line under headings; row numbers in the margin; a ticket-stub notch
- an oversized numeral or initial; a stamp or seal; a hand-drawn underline (SVG)
- a strict visible grid with hairlines; a diagonal cut section; a full-bleed colour band
- data drawn as the subject itself (a plan as a train ticket, a step list as a route)

Not a signature: a gradient blob, a glass card, an emoji, a drop shadow, a rotating badge.

## 6. Composition

Break one default on purpose: an asymmetric hero (text 7 columns, object 5), a left-aligned
page where the genre centres, a dense table where the genre uses cards, one very large thing
next to many small ones. Vary section rhythm: not every section is heading + three columns.

## Record it, then hold it

```sh
npx cascivo design init --theme light \
  --background "oklch(0.975 0.012 85)" --text "oklch(0.22 0.02 60)" \
  --accent "#b4532a" --primary "#b4532a" \
  --font-display '"Iowan Old Style", Palatino, Georgia, serif' \
  --font-body 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, sans-serif' \
  --signature "a double ruled ledger line under every section heading"
```

Paste the printed `:root` block into the page stylesheet. Anything else you invent (a second
hue, a display size, a card radius) goes in both places: the `DESIGN.md` front matter and a
custom property on `:root`. Then `check` treats it as on-scale. A hard-coded value that is in
neither is still a finding, and that is the point: the direction is a system, not decoration.

The `DESIGN.md` ban list still holds. A direction is never a reason for low contrast, a
target under 44px, or sideways scroll at 320px.
