---
name: cascivo-design
description: Build a page or screen that is good on the first try - choose an aesthetic direction and record it as tokens, plan the page from a brief, build it, audit the rendered result with `cascivo design check` and fix until clean. Use for any UI work (React, htmx, static HTML, Rust `.cv`), including projects that do not use cascivo yet.
---

# cascivo-design

Direct, plan, build, measure, fix.
Needs `@cascivo/design` and `playwright` as dev dependencies.

## Steps

1. **Direction.** `DESIGN.md` exists: read it, it is the direction; go to step 2. Else choose
   one before any markup: a type pairing, a palette, a motion rule, one signature element and
   one composition move (asymmetry, scale contrast, broken grid, overlap, full bleed), all
   drawn from the brief's subject, none copied from an example. Use the `frontend-design`
   skill if installed, else `references/direction.md`. Record it:
   `npx cascivo design init --theme <name> --accent <colour> --font-display "<stack>" --font-body "<stack>" --signature "<one sentence>" --composition "<one sentence>"`
   (`--primary --background --surface --text` too). It writes the tokens to `DESIGN.md` front
   matter and prints a `:root` block: paste that into the page stylesheet. More tokens: add them
   to the front matter and to `:root`. Read `DESIGN.md`; it limits everything below.
2. **Plan.** `npx cascivo design plan "<brief>"` (`--format view` for ViewConfig JSON). Its
   slots fix content and reading order, not layout: keep them and their states, then lay them
   out with the composition move. Never stack them as even centred blocks. Only components
   the plan or registry names. Display face on headings, accent where it counts, the
   signature element once.
3. **Measure.** `npx cascivo design check <url|file.html>` from the project root (or
   `--design <path>`): tokens in `DESIGN.md` and on `:root` count as on-scale. Each line is
   `level rule selector - message -> fix`; apply the fix it names. At most 3 rounds. Change
   only what a finding names; never drop the direction to clear a warning, declare the token
   instead. Rules: `references/check-rules.md`.
4. **Critique, once.** At exit 0, start one separate subagent with only the brief, the output
   of `npx cascivo design see <url>` and `references/critique-rubric.md`. Fix each "no",
   re-run check once, stop.

## Native apps (.cv / Blitz)

For a cascivo-blitz / `.cv` app there is no browser: use the Rust binary, same loop.
Install: `cargo install --git https://github.com/cascivo/cascivo cascivo-blitz --features cli`.

- `cascivo-blitz design check app.cv [--design DESIGN.md]` (also `.html`): same output, exit 1
  on any error. `--json` for all findings, `--theme T`, `--scheme dark`.
- `cascivo-blitz design see app.cv -o see.png`: PNG plus a text digest (landmarks, headings, controls).
- Mobile category: off (default, 1280px) unless the app has a narrow window; then `--mobile` or
  `--width N`.
- States (dialog open, tab 2, error shown): the CLI sees only the first render. Write a small
  Rust test/example that builds the `App`, drives `InteractiveDocument` (`click`, `focus`), then
  calls `.audit(&AuditOptions::default())` or `.screenshot(&ShotOptions::default())`.
- a11y is a native subset of axe, not all of it: `Report::skipped` lists what did not run
  (ARIA validity, lists, tables, frames, media). Do not claim those rules pass.
- Without `@title`, the page title is the first heading.

## Report

The final score line, the rounds used, the direction and composition move in one line, any finding left and why.

## Notes

- No cascivo in the project: `references/without-cascivo.md`.
- Still failing after 3 rounds: stop and report. Do not loop.
- Guide: <https://cascivo.com/docs/guides/using-cascivo-design>.
