<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/design-eval.md
  registry v1.12.0 · generated 2026-11-27
-->

# `@cascivo/design` eval: does the loop help?

One run, 2026-12-02. Six briefs, two arms, one page per cell, all built by the same model
(Claude Sonnet subagents) as static HTML on the same stylesheet (cascivo tokens, light theme,
`cv-*` classes).

- **Arm A:** a frontend-design style prompt ("distinctive, production-grade, clear aesthetic point
  of view"), no tools. If `design check` found errors, the findings were handed back, at most 3 times.
- **Arm B:** the [`cascivo-design`](https://github.com/cascivo/cascivo/blob/main/skills/cascivo-design/SKILL.md) skill: `DESIGN.md`, `design
plan`, build, `design check` loop (at most 3 rounds), one rubric critique. Step 3 of the skill
  (aesthetic direction from another skill) was off.

Harness and how to run it again: [`scripts/design/eval`](https://github.com/cascivo/cascivo/blob/main/scripts/design/eval/README.md).

## Results

`first try` is the page before any check. `rounds` is fix rounds until `design check` reports zero
errors. `e` is error findings. Tokens are the whole subagent session.

| Brief         | A first try | A rounds | A final | A tokens | A KB | B first try | B rounds | B final  | B tokens | B KB |
| ------------- | ----------- | -------- | ------- | -------- | ---- | ----------- | -------- | -------- | -------- | ---- |
| landing       | 81 (0e)     | 0        | 81 (0e) | 78k      | 15.2 | 85 (1e)     | 1        | 100 (0e) | 80k      | 6.2  |
| pricing       | 68 (1e)     | 1        | 89 (0e) | 159k     | 17.7 | 98 (0e)     | 0        | 100 (0e) | 85k      | 9.7  |
| dashboard     | 72 (0e)     | 0        | 72 (0e) | 79k      | 17.7 | 100 (0e)    | 0        | 100 (0e) | 84k      | 8.5  |
| settings      | 78 (0e)     | 0        | 78 (0e) | 77k      | 14.3 | 100 (0e)    | 0        | 99 (0e)  | 83k      | 7.0  |
| list-detail   | 96 (0e)     | 0        | 96 (0e) | 80k      | 20.3 | 98 (0e)     | 0        | 100 (0e) | 81k      | 9.2  |
| signup-wizard | 92 (0e)     | 0        | 92 (0e) | 82k      | 24.3 | 100 (0e)    | 0        | 100 (0e) | 83k      | 9.1  |
| **mean**      | 81.2        | 0.17     | 84.7    | 93k      | 18.3 | 96.8        | 0.17     | 99.8     | 83k      | 8.3  |

## What it shows

- **Score:** B ends at 99.8 against 84.7, and is already at 96.8 on the first try against 81.2. The
  first-try gap is the plan and `DESIGN.md` at work, before any check ran.
- **Where A loses points:** warnings, mostly in two categories. `tokens`: A invents a palette and
  type sizes (the landing and dashboard pages score 0 there). `mobile`: touch targets between 24
  and 44px (dashboard 52, settings 60). A never fixes these because nothing tells it to.
- **Page size:** B's pages are less than half the bytes (8.3 KB against 18.3 KB), because they use
  the kit's classes and tokens in place of custom CSS.

## Where B does not win

- **Rounds to zero errors: a tie.** Both arms had errors on one brief of six and cleared them in
  one round. On this metric the loop proves nothing: a capable model on a good stylesheet rarely
  makes error-level mistakes in a static page.
- **Tokens: no saving when A is clean.** A session costs about 75k tokens before the first word
  is written, so B's extra commands add 2k to 7k per brief (about 5%). B is cheaper only when A
  needs a fix round (pricing: 159k against 85k).
- **Looks: A is the more distinctive page.** We looked at the landing pair. A has a serif display
  face, a teal and cream palette, a product mock-up and a wave divider. B is a correct, plain,
  black-on-white page. `design check` cannot see that difference, and its `tokens` category
  counts A's custom palette against it. A reader who prefers A's landing page is not wrong.
- **B once got worse:** the settings page went from 100 to 99 after the critique pass.
- **B is graded by the tool it used.** B optimised for `design check` and was then scored by
  `design check`. The score gap is real as a measure of mobile, a11y, contrast, token and
  hierarchy soundness. It is not a measure of design quality.

## Limits

- One page per cell, one model, one run. No variance estimate; treat differences under about
  10 points as noise.
- Static pages only. No React app, no real data, no interaction states beyond what is in the markup.
- B's first-try snapshot is saved by the builder before its first check; the harness re-checks the
  file but cannot prove the order.
- B did its own critique (a subagent cannot start a subagent in this harness); the skill asks for
  a separate one.
- No human rating and no blind comparison.

## What to take from it

Use the loop for soundness: it gets a page to the token scale, to 44px targets and to a clean
hierarchy at about 5% extra cost, and it shrinks the page. Do not expect it to add character.
For that, give the builder an aesthetic direction (step 3 of the skill) and let `design check`
keep it inside the limits. That combination is the next thing to measure.
