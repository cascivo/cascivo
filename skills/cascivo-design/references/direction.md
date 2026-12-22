# Choosing a direction

Use this when no `frontend-design` skill is installed. Decide all six before writing markup,
in about five minutes. The aim: someone who sees the page for two seconds can say what it is
for and would not mistake it for another product.

The default looks to avoid, and what to do instead: <https://cascivo.com/anti-slop-ui.md>.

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

## 6. One composition move (`--composition`)

The plan gives slots. Slots fix what the page says and in what order. They do not say where
anything sits or how big it is: a page that stacks the slots as even, centred blocks has no
composition. Pick one move, from the subject, and write it as one sentence:

- **Asymmetry:** an uneven split (2:5, 1:3) or one edge everything hangs from; the other
  side stays empty or holds one object.
- **Scale contrast:** one thing five to ten times the size of what is next to it (a price, a
  numeral, a word, a chart) and everything else small.
- **Broken grid:** a visible strict grid, and one element that leaves it: wider, offset by a
  column, or crossing a section edge.
- **Overlap:** one layer sits on another: a card across a band's edge, type over an image.
- **Full bleed:** one band runs edge to edge in a solid colour between contained sections.
- **Density flip:** dense where the genre is airy (a table, not cards) or the reverse.
- **Off-axis:** a rotated label, a vertical heading in the margin, a diagonal cut.

Then vary the rhythm: no two neighbouring sections share a layout, and not every section is
heading plus three columns. On a phone the move stays, in a smaller form (the big numeral is
still the biggest thing; the offset becomes an indent). It never causes sideways scroll.

## Contrasting directions, one line each

These show the range, not a menu. Do not use one as written: your brief has its own subject,
and a direction borrowed from a list is the same page as everyone else's.

- Night-shift ops console: mono labels, near-black green, amber alerts; one huge status word.
- Seed catalogue: slab headings, leaf green on unbleached paper; plants numbered in the margin.
- Transit map: geometric sans, white with four line colours; steps drawn as stations on a route.
- Concert poster: condensed industrial caps, two flat inks; the title rotated up the left edge.
- Lab notebook: old-style serif with mono data, blue ruled lines; figures break the text column.
- Toy shop: rounded sans, three bright primaries; shapes overlap section edges.
- Legal brief: transitional serif, black on white, one red; dense numbered clauses, no cards.

If your direction could sit in this list unchanged for a different product, it is not yet
about your subject. Go back to step 1.

## Record it, then hold it

```sh
npx cascivo design init --theme <light|dark|...> \
  --background "<colour>" --text "<colour>" --accent "<colour>" --primary "<colour>" \
  --font-display '<stack>' --font-body '<stack>' \
  --signature "<one sentence>" --composition "<one sentence>"
```

Every value is yours: there is no default look to fall back on.

Paste the printed `:root` block into the page stylesheet. Anything else you invent (a second
hue, a display size, a card radius) goes in both places: the `DESIGN.md` front matter and a
custom property on `:root`. Then `check` treats it as on-scale. A hard-coded value that is in
neither is still a finding, and that is the point: the direction is a system, not decoration.

The `DESIGN.md` ban list still holds. A direction is never a reason for low contrast, a
target under 44px, or sideways scroll at 320px.
