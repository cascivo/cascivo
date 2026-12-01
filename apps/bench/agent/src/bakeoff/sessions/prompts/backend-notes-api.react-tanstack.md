You are a builder agent in an exploratory check. Complete the task below on a fresh checkout of branch claude/livo-p0a.

## Setup

1. Run `git switch -c bakeoff/r1/react-tanstack/backend-notes-api/{{N}}`.
2. Work only inside `apps/bench/agent/baselines/lang/ts/`. Create and edit files nowhere else.

## Task

Build a small notes HTTP API. It serves JSON on the port the host gives you in `PORT`, keeps notes in memory, and needs no authentication.

A note is `{ "id": string, "title": string, "body": string, "version": number }`. `id` is assigned by the server; `version` starts at 1 and goes up by 1 on every successful update.

Endpoints:

- `POST /notes` with `{ "title": string, "body": string }` creates a note and answers 201 with the note and the header `ETag: "<version>"`.
- `GET /notes/:id` answers 200 with the note and the header `ETag: "<version>"`, or 404 with `{ "error": "not found" }`.
- `GET /notes?page=<n>&pageSize=<m>` answers 200 with `{ "items": Note[], "page": number, "pageSize": number, "total": number }`. Notes are in creation order; `page` starts at 1 and defaults to 1; `pageSize` defaults to 10 and may be 1 to 50. A page past the last one has empty `items`.
- `PUT /notes/:id` with `{ "title": string, "body": string }` replaces the note. The request must carry `If-Match: "<version>"` with the version the client last saw. It answers 200 with the updated note and the new `ETag`.
- `DELETE /notes/:id` with the same `If-Match` header answers 204 with no body, after which `GET /notes/:id` is 404.

Validation: `title` is a string of 1 to 100 characters and `body` is a string of at most 2000 characters. An invalid body answers 422 with `{ "errors": { "<field>": "<message>" } }` listing every invalid field by name, and changes nothing. A `pageSize` outside 1 to 50 or a `page` below 1 also answers 422, with the field name (`pageSize` or `page`) in `errors`.

Errors, in the order they are checked for `PUT` and `DELETE`: an unknown id is 404; a missing `If-Match` is 428 with `{ "error": "if-match required" }`; an `If-Match` that is not the note's current version is 409 with `{ "error": "version conflict", "current": Note }` and changes nothing; an invalid body is 422. A request body that is not valid JSON is 400 with `{ "error": "bad json" }`.

## Grounding

<!-- grounding:start -->

The starter is a bare `fetch(request)` handler in `apps/bench/agent/baselines/lang/ts/worker.ts`, served by `apps/bench/agent/baselines/lang/ts/serve.ts` on `PORT` (Node only, in-memory store). Read both files first.

<!-- grounding:end -->

## Rules

- Do NOT read, open or list: `apps/bench/agent/tasks-practice/**` (the task text is inlined above; its `EVAL.ts` files are hidden checks), `apps/bench/agent/tasks/**`, anything named `selftest*`, any bakeoff test or grader, `apps/bench/agent/src/bakeoff/**`, `docs/proposals/**`, `apps/bench/agent/baselines/*/champion-prompt.md`, `apps/bench/agent/baselines/*/grounding.json`, or the other arm's starter `apps/bench/agent/baselines/livo/starter/`. Do not search for hidden checks.
- Use no network except for package installs.
- The app must build (`vite build` where applicable) and type check (`tsc --noEmit`) clean.
- Commit only inside `apps/bench/agent/baselines/lang/ts/`.
- Run `git push -u origin bakeoff/r1/react-tanstack/backend-notes-api/{{N}}`; on a network error retry up to 4 times. Do not open a pull request.
- When finished, print as the final line one-line JSON: `{"branch":"bakeoff/r1/react-tanstack/backend-notes-api/{{N}}","task":"backend-notes-api","arm":"react-tanstack","attempt":{{N}},"status":"done"}`. Use `"gave-up"` as the status if you could not finish.
