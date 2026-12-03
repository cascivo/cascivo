Deterministic UI planning and auditing for AI agents: turn a brief into a page plan, then audit what was
actually rendered. Same input, same output; no model in the loop.

> **Docs offline?** The full cascivo reference ships as an npm package — `npx -y @cascivo/docs`, no website needed.

## Install

```sh
pnpm add @cascivo/design
```

`check` and `see` drive a browser through [Playwright](https://playwright.dev), an optional peer. Install it
only if you use them:

```sh
pnpm add -D playwright
```

## Modules

| Export        | Does                                           | CLI                             |
| ------------- | ---------------------------------------------- | ------------------------------- |
| `check()`     | Audit a rendered page (URL or file)            | `cascivo design check <target>` |
| `see()`       | Small screenshot of a page plus a text digest  | `cascivo design see <target>`   |
| `plan()`      | Turn a brief into a page plan (`cv` or `view`) | `cascivo design plan "<brief>"` |
| `catalogue()` | List the page archetypes `plan()` chooses from | (none)                          |
| `init()`      | Write a `DESIGN.md` for the project            | `cascivo design init`           |
| `theme()`     | Derive a theme from one seed colour            | `cascivo design theme`          |

```ts
import { plan } from '@cascivo/design'

const page = plan('a pricing page with three tiers', { format: 'cv' })
```

## `check`: audit what was rendered

```sh
cascivo design check http://localhost:5173/pricing   # or ./out/page.html
```

```text
score 67/100 — mobile 50 · a11y 75 · contrast 75 · tokens 92 · hierarchy 43 — 5 errors, 5 warnings
error overflow div.wide — scrolls sideways at 320/360/390/414px (280px too wide at 320px) → let it shrink or wrap: min-inline-size: 0, max-inline-size: 100%, flex-wrap: wrap
error contrast div.wide > p.faint — 2.11:1, needs 4.5:1 (#aaaaaa on #f4f4f4) → color: #6f6f6f or stronger
warn token/spacing main > div.card ×4 — padding 13px is off the spacing scale → var(--cascivo-space-3) (12px)
```

One line per finding: `level rule selector ×N — message → fix`. Findings with the same rule and fix are
merged. `--max N` caps the list (default 20), `--json` prints everything, and the exit code is 1 when any
finding is an `error`.

| Rule                                                 | Category  | Checks                                                                                                 |
| ---------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------ |
| `overflow`                                           | mobile    | No sideways scroll at 320, 360, 390 and 414px                                                          |
| `touch-target`                                       | mobile    | Interactive elements are 44×44px on a touch device (error under 24)                                    |
| `axe/<id>`                                           | a11y      | axe-core, WCAG 2.2 AA                                                                                  |
| `contrast`                                           | contrast  | Computed text colour against its background, 4.5:1 (3:1 large)                                         |
| `token/spacing`, `/font-size`, `/radius`, `/color`   | tokens    | Computed values sit on the page's cascivo scales; `auto` margins and fluid `clamp()` sizes are skipped |
| `scale/spacing`, `scale/colors`                      | tokens    | A page without cascivo: 4px grid, at most 12 colours                                                   |
| `hierarchy/h1`, `/heading-order`                     | hierarchy | One `<h1>`, levels descend one step at a time                                                          |
| `hierarchy/body-text`, `/line-length`, `/font-sizes` | hierarchy | Running text ≥16px, lines ≤80ch, at most 6 font sizes                                                  |

A token rule is scored by the share of the values it measured that are off-scale. Each rule is one
finding listing every distinct off-scale value with its count (text shows the first eight; `--json`
has them all).

The run is deterministic: fixed viewports, reduced motion, animations off. Each category scores 0-100 and
the total is their weighted mean (weights in `src/check/score.ts`).

### The project's own tokens

A value is on-scale when it matches a cascivo token, a custom property the page defines on
`:root`, or a token in the front matter of the project's `DESIGN.md` (`colors`, `spacing`,
`rounded`, `typography.*.fontSize`):

```sh
cascivo design check ./out/page.html --design ./DESIGN.md   # ./DESIGN.md is the default
```

```ts
await check('./out/page.html', { design: './DESIGN.md' })
```

`init({ direction })` writes such tokens for a chosen look (colours, a display and a body font
stack, one signature element, one composition move) and returns the `:root` block that applies them:

```sh
cascivo design init --accent "#b4532a" --font-display "Georgia, serif" \
  --signature "a ruled double line under the title"
```

### Pages behind a login

`--storage-state auth.json` (library: `{ storageState: 'auth.json' }`, also on `see`) loads a
Playwright storage state into every browser context. Create it once with
`npx playwright codegen --save-storage=auth.json <url>`. Gitignore it: it holds live session
cookies. Screenshots and findings of a logged-in page go to the model, so prefer a mock or demo
mode for the improvement loop and use the live app for a final check.

## `see`: look at the page cheaply

```sh
cascivo design see http://localhost:5173/pricing --width 390
```

Saves a PNG whose long edge is at most 1280px (about 1.3k vision tokens) and prints its path, then a digest
of at most 40 lines: landmarks with their boxes, the heading outline, and the most common off-scale values.

## `theme`: one seed colour, a whole theme

```sh
cascivo design theme --seed "#0079bf" --mode dark --name brand > brand.css
```

Prints a stylesheet in `@layer cascivo.theme` that defines every semantic token the shipped themes define.
Lightness is adjusted until every text/surface pair passes WCAG AA, whatever the seed.
