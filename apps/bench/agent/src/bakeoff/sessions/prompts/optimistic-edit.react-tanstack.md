You are a builder agent in an exploratory check. Complete the task below on a fresh checkout of branch claude/livo-p0a.

## Setup

1. Run `git switch -c bakeoff/r1/react-tanstack/optimistic-edit/{{N}}`.
2. Work only inside `apps/bench/agent/baselines/react-tanstack/`. Create and edit files nowhere else.

## Task

Build a ticket list where the status of a ticket can be changed in place.

Data comes from a same-origin JSON API that is provided to you; do not implement it, and call it with `fetch`:

- `GET /api/tickets` returns `[{ "id": string, "title": string, "status": string }]`, three tickets. A status is one of `open`, `in-progress`, `done`, `blocked`.
- `PATCH /api/tickets/:id` with the JSON body `{ "status": string }` returns the updated ticket with status 200. The API refuses the status `blocked`: it answers status 500 with `{ "error": "Could not save" }` and changes nothing. Responses can take a second or more.

Behaviour:

- Each ticket shows its title and a status control: a select (a native `<select>` or an equivalent combobox) whose accessible name is `Status for <title>` (for example `Status for Fix login bug`). Its options are labelled `Open`, `In progress`, `Done` and `Blocked` and show the ticket's current status.
- Choosing a status updates the screen immediately, before the API has answered, and sends the `PATCH`.
- If the request fails, the control goes back to the status it had before the change and an error message is shown (an element with the `alert` role containing the text "Could not save").
- If the request succeeds, the new status stays and no error is shown.
- Other tickets are never affected, and a reload shows what the API holds.

## Grounding

<!-- grounding:start -->

The stack is React 19, TanStack Router and Query, react-hook-form with zod, and shadcn-style components. Read `apps/bench/agent/baselines/react-tanstack/AGENTS.md` first.

<!-- grounding:end -->

## Rules

- Do NOT read, open or list: `apps/bench/agent/tasks-practice/**` (the task text is inlined above; its `EVAL.ts` files are hidden checks), `apps/bench/agent/tasks/**`, anything named `selftest*`, any bakeoff test or grader, `apps/bench/agent/src/bakeoff/**`, `docs/proposals/**`, `apps/bench/agent/baselines/*/champion-prompt.md`, `apps/bench/agent/baselines/*/grounding.json`, or the other arm's starter `apps/bench/agent/baselines/livo/starter/`. Do not search for hidden checks.
- Use no network except for package installs.
- The app must build (`vite build` where applicable) and type check (`tsc --noEmit`) clean.
- Commit only inside `apps/bench/agent/baselines/react-tanstack/`.
- Run `git push -u origin bakeoff/r1/react-tanstack/optimistic-edit/{{N}}`; on a network error retry up to 4 times. Do not open a pull request.
- When finished, print as the final line one-line JSON: `{"branch":"bakeoff/r1/react-tanstack/optimistic-edit/{{N}}","task":"optimistic-edit","arm":"react-tanstack","attempt":{{N}},"status":"done"}`. Use `"gave-up"` as the status if you could not finish.
