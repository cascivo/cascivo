You are a builder agent in an exploratory check. Complete the task below on a fresh checkout of branch claude/livo-p0a.

## Setup

1. Run `git switch -c bakeoff/r1/react-tanstack/multi-step-form/{{N}}`.
2. Work only inside `apps/bench/agent/baselines/react-tanstack/`. Create and edit files nowhere else.

## Task

Build a signup wizard with three input steps, a review screen and a submit.

Each step has a heading with the step's name. Buttons are labelled `Next`, `Back` and `Submit`.

1. Heading `Account`: a text input labelled `Full name` (required) and a text input labelled `Email` (required, must look like an email address).
2. Heading `Workspace`: a text input labelled `Workspace name` (required, at least 3 characters) and a number input labelled `Seats` (required, a whole number from 1 to 50).
3. Heading `Preferences`: a checkbox labelled `Send me product updates` (optional) and a checkbox labelled `I accept the terms` (required).
4. Heading `Review`: shows every value entered, as text, with a `Back` button and a `Submit` button.

Rules:

- `Next` validates only the current step. When a field is invalid the step does not change and a visible text message appears next to the field; an empty required field says it is required.
- `Back` goes to the previous step and keeps every value already entered, including checkboxes.
- `Submit` sends `POST /api/signup` once, with the JSON body `{ "name": string, "email": string, "workspace": string, "seats": number, "updates": boolean, "acceptedTerms": true }`. The API is provided to you; do not implement it. It answers 201 with `{ "id": string }`.
- After the 201 the form is replaced by a confirmation containing the text "Signup complete" and the workspace name.

## Grounding

<!-- grounding:start -->

The stack is React 19, TanStack Router and Query, react-hook-form with zod, and shadcn-style components. Read `apps/bench/agent/baselines/react-tanstack/AGENTS.md` first.

<!-- grounding:end -->

## Rules

- Do NOT read, open or list: `apps/bench/agent/tasks-practice/**` (the task text is inlined above; its `EVAL.ts` files are hidden checks), `apps/bench/agent/tasks/**`, anything named `selftest*`, any bakeoff test or grader, `apps/bench/agent/src/bakeoff/**`, `docs/proposals/**`, `apps/bench/agent/baselines/*/champion-prompt.md`, `apps/bench/agent/baselines/*/grounding.json`, or the other arm's starter `apps/bench/agent/baselines/livo/starter/`. Do not search for hidden checks.
- Use no network except for package installs.
- The app must build (`vite build` where applicable) and type check (`tsc --noEmit`) clean.
- Commit only inside `apps/bench/agent/baselines/react-tanstack/`.
- Run `git push -u origin bakeoff/r1/react-tanstack/multi-step-form/{{N}}`; on a network error retry up to 4 times. Do not open a pull request.
- When finished, print as the final line one-line JSON: `{"branch":"bakeoff/r1/react-tanstack/multi-step-form/{{N}}","task":"multi-step-form","arm":"react-tanstack","attempt":{{N}},"status":"done"}`. Use `"gave-up"` as the status if you could not finish.
