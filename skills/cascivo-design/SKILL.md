---
name: cascivo-design
description: Build a page or screen that is good on the first try - plan it from a brief, build it, audit the rendered result with `cascivo design check` and fix until clean. Use for any UI work (React, htmx, static HTML, Rust `.cv`), including projects that do not use cascivo yet.
---

# cascivo-design

Plan, build, measure, fix. The tools are deterministic: same input, same output, no model.
Needs `@cascivo/design` and `playwright` as dev dependencies (`pnpm add -D @cascivo/design playwright`).

## Steps

1. **Constraints.** No `DESIGN.md` in the project root: run `npx cascivo design init`
   (`--theme <name>` to pick a theme). Read `DESIGN.md`. Its tokens and rules are the limits
   for everything below.
2. **Plan.** `npx cascivo design plan "<brief>"` (`--format view` for ViewConfig JSON). Build
   the page from the plan: its slots in its order, its states, its rules. Use only components
   the plan or the registry names. Never invent one.
3. **Direction (optional).** If the `frontend-design` skill is installed, use it to choose
   type, colour and layout character. `DESIGN.md` wins every conflict.
4. **Measure.** Run the app, then `npx cascivo design check <url|file.html>`. Exit code 1 means
   an `error` finding is left. Each line is `level rule selector - message -> fix`: apply the
   fix it names. Repeat, at most 3 rounds. Do not judge by eye in this step, and do not
   regenerate the page; change only what a finding names. Rule list: `references/check-rules.md`.
5. **Critique, once.** When check exits 0, start one separate subagent. Give it only the brief,
   the output of `npx cascivo design see <url>` and `references/critique-rubric.md`. It answers
   each question yes or no with evidence. Fix each "no", re-run check once, stop. No second
   critique and no best-of-N.

## Report

State the final score line, the rounds used, and any finding you left with the reason.

## Notes

- Project without cascivo: skip the registry rule in step 2 and use the project's own
  components. `check` still scores (4px grid, colour count, a11y, contrast, mobile):
  `references/without-cascivo.md`.
- Still failing after 3 rounds: stop and report the remaining findings. Do not loop.
- Agents on MCP: `design_plan` and `design_check` are the same two commands.
- Guide: <https://cascivo.com/docs/guides/using-cascivo-design>.
