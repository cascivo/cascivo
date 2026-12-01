You are a builder agent in an exploratory check. Complete the task below on a fresh checkout of branch claude/livo-p0a.

## Setup

1. Run `git switch -c bakeoff/r1/react-tanstack/master-detail/{{N}}`.
2. Work only inside `apps/bench/agent/baselines/react-tanstack/`. Create and edit files nowhere else.

## Task

Build a customer directory with a list and a detail view.

Data comes from a same-origin JSON API that is provided to you; do not implement it, and call it with `fetch`:

- `GET /api/customers` returns `[{ "id": string, "name": string, "email": string }]`, five customers.
- `GET /api/customers/:id` returns `{ "id": string, "name": string, "email": string, "notes": string }`, or status 404 with `{ "error": "not found" }` for an unknown id. `notes` is only in this response, not in the list.

Behaviour:

- The list shows each customer's name as a link.
- Selecting a customer shows a detail pane with the customer's name as a heading, their email and their notes. The list stays visible beside or above it.
- The address bar identifies the selected customer: the last path segment (or the last segment of the hash route) is the customer id, for example `/customers/c2` or `#/customers/c2`.
- Opening that address directly, or reloading the page, shows the same customer's detail.
- The browser's Back button returns to the previously selected customer.
- An unknown id shows the text "Customer not found" instead of a detail.

## Grounding

<!-- grounding:start -->

The stack is React 19, TanStack Router and Query, react-hook-form with zod, and shadcn-style components. Read `apps/bench/agent/baselines/react-tanstack/AGENTS.md` first.

<!-- grounding:end -->

## Rules

- Do NOT read, open or list: `apps/bench/agent/tasks-practice/**` (the task text is inlined above; its `EVAL.ts` files are hidden checks), `apps/bench/agent/tasks/**`, anything named `selftest*`, any bakeoff test or grader, `apps/bench/agent/src/bakeoff/**`, `docs/proposals/**`, `apps/bench/agent/baselines/*/champion-prompt.md`, `apps/bench/agent/baselines/*/grounding.json`, or the other arm's starter `apps/bench/agent/baselines/livo/starter/`. Do not search for hidden checks.
- Use no network except for package installs.
- The app must build (`vite build` where applicable) and type check (`tsc --noEmit`) clean.
- Commit only inside `apps/bench/agent/baselines/react-tanstack/`.
- Run `git push -u origin bakeoff/r1/react-tanstack/master-detail/{{N}}`; on a network error retry up to 4 times. Do not open a pull request.
- When finished, print as the final line one-line JSON: `{"branch":"bakeoff/r1/react-tanstack/master-detail/{{N}}","task":"master-detail","arm":"react-tanstack","attempt":{{N}},"status":"done"}`. Use `"gave-up"` as the status if you could not finish.
