# Dogfood: the `cascivo-design` flow on the cascivo landing page

2026-12-02. The [`cascivo-design`](../skills/cascivo-design/SKILL.md) skill, followed step by step
on the home page of `apps/site` (the static page built by `cascivo-web` from
`apps/site/web/layouts/sections`). Content and every section were kept. This is one page, worked
on by the people who wrote the tool: read it as a field note, not as a measurement.

## Scores

`cascivo design check http://localhost:4173/` on the built page. One run measures the phone widths
(320 to 414) and the desktop width (1280) together; `design see` was run at 390 and 1280.

| | Total | Mobile | A11y | Contrast | Tokens | Hierarchy | Errors | Warnings |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before | 44 | 40 | 50 | 100 | 0 | 8 | 2 | 19 |
| Check round 1 | 50 | 40 | 75 | 100 | 0 | 8 | 2 | 18 |
| Check round 2 | 49 | 0 | 100 | 100 | 0 | 24 | 2 | 14 |
| Check round 3 | 59 | 40 | 100 | 100 | 0 | 24 | 1 | 13 |
| After the critique | 59 | 40 | 100 | 100 | 0 | 24 | 1 | 13 |

### Follow-up: record the site's own palette in `DESIGN.md`

`apps/site/DESIGN.md` still held the stock `light` theme, so the landing's cream, ink and acid
yellow were hard-coded values to `check`. The front matter now holds the poster theme: colours
(background, surface, text, border, accent and primary), the display font stack, the spacing steps
the page uses (0.1875 to 1.125rem), type sizes (0.65625, 0.7, 2.72 and 5.76rem) and the syntax
colour `#7b4400`. One size was moved onto the scale (`.pg-step-num` 15px to 1rem; one 9px padding to 0.5rem).

| | Total | Mobile | A11y | Contrast | Tokens | Hierarchy | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Before (stock `light` front matter) | 59 | 40 | 100 | 100 | 0 | 24 | 1 |
| After palette, fonts, spacing, sizes (2 rounds) | 59 | 40 | 100 | 100 | 0 | 24 | 1 |
| After check fix (share scoring, `auto` margins, fluid sizes) | 64 | 52 | 50 | 100 | 100 | 24 | 1 |
| After a11y fix (GitHub link name; rebuilt on HEAD) | 73 | 40 | 100 | 100 | 96 | 24 | 0 |
| After mobile + hierarchy fix (2 rounds; 1 warning left) | 98 | 100 | 100 | 100 | 96 | 92 | 0 |

What the mobile + hierarchy fix changed, one sentence per cause (the first run of this fix, before any change, read 64 total, mobile 52, hierarchy 24):

- **Copy button 28px:** the `CodeSnippet` copy button had a fixed 1.75rem box, so it now has a 44px minimum on a coarse pointer (component fix, with a test).
- **Footer links 27 to 34px wide:** short labels ("Docs", "FAQ", "MCP") were narrower than a finger, so the footer links get a 44px minimum width on a coarse pointer.
- **Starter "source" links 14px tall:** they were plain inline links in a flex row, so they join the coarse-pointer target list.
- **Notes at 13.5px and the builder facts at 14px:** both are running sentences, so they are now 1rem (`.pg-note`, `.pg-builder-facts`).
- **Chart caption at 11px:** an uppercase mono label of 41 characters, not running text; `check` now skips `text-transform: uppercase` elements in `hierarchy/body-text` (regression test in `packages/design`).
- **Lines of 116 and 138ch:** the notes had no measure, so `.pg-note` is capped at 65ch, and a note that fills a padded band is capped at 65ch plus the band's padding so the band keeps its width.
- **Left, on purpose:** 21 font sizes. They are the direction (a 92 to 96px fluid display, a 10.5 to 14.5px mono caption scale); merging them would change the page's look.

The `axe/link-in-text-block` error and the a11y 50 did not reproduce on a clean rebuild of this branch (three runs, a11y 100, 0 errors, 6 warnings); no link in running text lacks an underline. The one real axe finding left was `link-name`: the header GitHub link hid its label with `display: none` below 64rem and had no accessible name, so it now has `aria-label="GitHub"`.

The colour findings went away (only the syntax colour was left, now declared), but tokens stayed
at 0. Each rule loses at most 60 points, so two rules with three or more hits each are enough to
reach 0, and declaring the reported values only exposes the next ones (11.2px, then 10.5px, then
13px; 10px, then 3px, then 5px gaps). What is left is rem values from the direction, fluid
`clamp()` sizes the front matter cannot express, and `margin: auto` reported as a value (24.8px,
34px). A real `check` fix, not a landing fix (done, see the last row): list or group off-scale values per rule instead of the most
frequent few, ignore computed `auto` margins, and accept a fluid size as one token.

The `check` fix, rerun on the rebuilt page with `--design apps/site/DESIGN.md`: tokens 0 to 100
(two values left, a 56px size and a 34px padding, 0.2% of what was measured). Mobile and a11y
differ from the earlier rows because the rerun measures the page as it is on this branch, with the
merged main; they were not touched by the fix. Still 1 error (`axe/link-in-text-block`, 6 warnings).

The page did **not** reach exit 0. The skill says to stop after three rounds and one critique, so
the flow stopped at 59 with one error left. Round 2 went down: a fix for 44px header targets made
the header 1px too wide at 320px, and `check` caught it.

## What the flow did

1. **Direction.** The page already had one (a ruled poster grid in cream, ink and acid yellow),
   so it was recorded, not invented: `design init --signature ... --composition ...` wrote
   [`apps/site/DESIGN.md`](../apps/site/DESIGN.md). Composition move: "broken grid: no two
   neighbouring bands share a column split, and one cell in each band is several times the size
   of its neighbours".
2. **Plan.** `design plan` matched the `landing` archetype. Its list of things to avoid named the
   real fault: "generic three-card feature grid". Four neighbouring sections (design, beyond,
   terminal, dynamic) were the same row of four equal tiles.
3. **Build.** Three of those four sections were laid out again, with the same copy:

   | Section | Before | After |
   | --- | --- | --- |
   | Design tool | four equal tiles, then two columns | 5/7 split: a numbered route (1 to 4) beside one large report with the score at 96px |
   | Beyond components | 4 x 2 equal tiles | three columns; the first tile spans two, in acid yellow, title at 48px |
   | Beyond React | four equal tiles, code below | the one ink band between cream ones; code left (4), crates 2 x 2 right (8) |

   ![Design section before](assets/design-dogfood/before-1280-design.png)
   ![Design section after](assets/design-dogfood/after-1280-design.png)
   ![Beyond section before](assets/design-dogfood/before-1280-beyond.png)
   ![Beyond section after](assets/design-dogfood/after-1280-beyond.png)
   ![Terminal section before](assets/design-dogfood/before-1280-terminal.png)
   ![Terminal section after](assets/design-dogfood/after-1280-terminal.png)

   The route at 390px: ![Design section at 390px](assets/design-dogfood/after-390-design.png)

   First two screens at 1280, as `design see` gives them (the hero did not change):
   ![Before](assets/design-dogfood/before-1280.png) ![After](assets/design-dogfood/after-1280.png)

4. **Check loop.** Real defects it found, all fixed:
   - `SkipNav` link 35px tall and the `ShellHeader` menu button 40px on a coarse pointer. Both are
     component bugs, fixed in `packages/components` for every adopter.
   - Code blocks and the app builder's file tree scroll sideways with no keyboard access
     (`tabindex="0"` added in the landing markup).
   - Header toggles 36px wide, the brand link 18px tall, the copy button of the install command
     40px wide.
   - Body text at 15.5px, a 96ch comparison lede, and a dozen sizes one or two pixels off the
     scale (34, 22, 26, 18, 13px; 15, 17, 19, 26px type).
5. **Critique** (one subagent, brief + `see` + rubric): 8 yes, 2 no. "Density": more sections than
   the brief lists; not acted on, the task was to keep every section. "Consistency": off-scale
   values; three more were put on the scale.

## What is left

- One error: the copy button of the `CodeSnippet` component is 28 x 28px on a coarse pointer. A
  component bug, not fixed here.
- Tokens 0, hierarchy 24. Most of what remains is the direction itself: display type from a fluid
  `clamp()` (92px hero), a mono caption scale from 10.5 to 13.5px, 21 font sizes.
- `CodeSnippet`'s own `<pre>` has no `tabindex`; only the landing's static copy was fixed.
- `apps/site/test/mobile.spec.ts`: the overflow sweep passes at 320, 375, 390 and 414. Its three
  drawer tests fail against the merged static home, which has no `data-drawer`; this change does
  not touch that code, and it was not checked against the page before the change.

## What the tool missed or got wrong

- **It could not see the main fault.** Four identical tile rows in a row scored the same as the
  new layout: no category measures it, and no finding named it. Only the `plan` anti-pattern
  line and a person looking found it. `check` has no rule for repeated section layouts.
- **One touch-target finding at a time.** Every round fixed the reported target and the next run
  reported a different one (skip link, menu button, brand link, copy button, snippet button).
  Five rounds for one rule; the three-round cap ran out. `check` should list all distinct
  selectors of a rule, not the first.
- **Counts are not elements.** `kbd` "x180" and a logo gap "x89" on a page with one of each. What
  the number counts was not looked into.
- **`margin: auto` is reported as off-scale** (`a.pg-diff-tag` "margin 34px", "24.8px"): a
  computed auto margin is not a chosen value.
- **A fluid size cannot be declared.** `DESIGN.md` takes one value per token, so a `clamp()`
  display size is off-scale at every width, and the skill's advice ("declare the token") does not
  apply. Tokens stayed at 0 for a page that uses tokens for every colour.
- **Mono captions count as running text** ("11px running text, needs 16px", x26): labels and
  chart captions are not paragraphs.
- **`see` shows two screens.** The critic judged a 14,500px page from its first 1,600px, so its
  "order" and "consistency" answers cover the hero only.
- **The rubric does not ask about composition**, so the critique could not confirm the change
  that mattered most.
- **Line length on a padded band** (`#showcase > p.pg-pad`, 138ch): the fix it names
  (`max-inline-size`) would shrink the band, not the text.
