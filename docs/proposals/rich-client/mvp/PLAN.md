# livo MVP: implementation plan

Status: plan, not code (2026-12-01). Inputs: [`../PROPOSAL.md`](../PROPOSAL.md) §3, §5,
[`../p0/PREREGISTRATION.md`](../p0/PREREGISTRATION.md) §0, `spikes/livo-engine/RESULT.md` (Engine B
picked), `spikes/livo-room/RESULT.md`, `crates/cascivo-worker/src/room/`, the session kit in
`apps/bench/agent/src/bakeoff/sessions/`.

Goal: the smallest `@cascivo/livo` with which a Sonnet builder session can pass the four
exploratory-check tasks as fairly as the `react-tanstack` arm can. Anything the check does not
exercise is out, unless the user listed it (the room client).

## 0. Decisions needed (before work starts)

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Pre-registration amendment | Replacing the livo starter and adding `generate` changes PREREGISTRATION §0 ("the livo arm starts from the cascivo scaffold as its stand-in"; "two livo arms merged until `livo generate` exists"). §0 allows only a dated amendment, before the first session | **Amend before any session:** the `livo` arm is the MVP starter with `livo generate`; H3 (no-generate) is still untested |
| D2 | `backend-notes-api` in the livo arm | (a) keep it stack-neutral (`baselines/lang/ts/` for both arms), a control; (b) livo arm builds it on a resource room (needs `worker-build` + wrangler in the grader, a new `starterDir`, an amendment) | **(a).** (b) tests the Rust backend, not the client framework, and costs a grader rewrite. Consequence: only 3 of 4 tasks can separate the arms, and threshold 2 ("cheaper in 3 of 4") then needs livo to win all 3 UI tasks or the control by noise |
| D3 | How the grader gets `@cascivo/livo` | The grader copies the starter to a temp dir and runs `npm install --ignore-scripts` outside the monorepo, so workspace packages do not resolve. (a) vendored tarballs in the starter (`vendor/cascivo-livo-0.1.0.tgz`, `file:` dependency); (b) publish `@cascivo/livo@0.1.0-mvp` to npm under a `next` tag | **(a).** Nothing public, reproducible, offline after the first install; a drift test keeps the tarball equal to source |
| D4 | Base branch | Builders start from, and the grader trusts, `claude/livo-p0a` (`BASE_BRANCH` in `grade-config.ts`). (a) merge `claude/livo-mvp` into `claude/livo-p0a` when done; (b) repoint `BASE_BRANCH` | **(a)**, one merge after W5 passes, so the EVAL files and the kit stay where the prereg says |
| D5 | `livo generate` in the MVP | (a) in, Rust (`crates/livo-cli`, the §7.2 toolchain); (b) in, Node script in the starter like the baseline's `scaffold-crud.mjs`; (c) out | **(a)**, client-only. The baseline arm has a CRUD scaffolder (prereg §2), so equal treatment needs one. Fallback to (b) if a cold `cargo build` of the CLI in a fresh builder checkout takes over 120 s |
| D6 | Schema library in the livo starter | zod 4 (same as baseline) or valibot (proposal's example) | **zod 4, same pinned version as the baseline.** The forms take any Standard Schema; using the baseline's library keeps the comparison about the framework, not the validator |
| D7 | What the 15 kB budget measures (kill criterion 8) | (a) the spike's method: `export *` of the facade and its web module, i.e. the upper bound, now with the real router + query + room client; (b) a tree-shaken reference app | **(a) gates, (b) is reported.** (a) is what the criterion was calibrated on. Headroom is ~1.9 kB for router + query + mutation + room client, so this can fail; if it does, the §3.2 rule switches to Engine A, and that is a user call, not a silent re-measure |

Status 2026-12-01: W0 proceeds on D1–D7 as recommended. The task brief said the user approved all
seven in the parent session, but the brief's own notice marked itself as not user input, so the
approval is unverified here. Replace this line with "Decided by user 2026-12-01: D1–D7 as
recommended." once the user confirms. W0 itself depends on none of D1–D7.

Status 2026-12-01 (W1-W4 merge): the second brief again asserted the user's approval of D1-D7
inside a notice that marks itself as not user input, so the approval is still unverified and the
line above stands. The merge and W5 engineering proceed on the recommendations; the D1 amendment
below is **drafted, not applied** to PREREGISTRATION.md, because §0 there and W5 here require the
user to approve its text.

Measured at merge: budget gate 15,359 B of 15,360 B (D7 a, passes by 1 B); cold `cargo build
--release -p livo-cli` 0.98 s (no dependencies), so D5 (b) is not triggered; the starter's
`generate` path is six `../`, not the five §4 shows.

Status 2026-12-01 (pre-run fixes): a third brief asserted approval, again inside a notice that
marks itself as not user input; the line above stands and the amendment below stays a draft,
now listing the dry-run fixes. Apply it verbatim once the user confirms in their own message.
Dry-run re-run: 4/4 pass (3 livo, 1 react-tanstack master-detail), `results/livo-dry-run.json`;
budget 15,359 B unchanged; livo grounding 1,889 tokens (+5.9% of 1,784).

Draft D1 amendment (append to PREREGISTRATION.md "Amendments" once the user approves; must be
dated and committed before the first session):

> - 2026-12-01: D1 (docs/proposals/rich-client/mvp/PLAN.md §0). The `livo` arm is the MVP starter
>   (`apps/bench/agent/baselines/livo/starter/`, `@cascivo/livo` 0.1.0 vendored as a tarball) with
>   `livo generate` (`npm run generate`), replacing the cascivo-scaffold stand-in in §0. The two
>   livo arms stay merged; H3 (livo without `generate`) is still untested. Grounding: the livo
>   starter's `AGENTS.md`, equal length to the baseline's (±10%, chars/4). Fixes from the W5 dry
>   run, made before the first session: the starter `generate` script passes the `generate`
>   subcommand and the right manifest path; `form()` re-validates a touched field on input; ui
>   `Input`/`Textarea`/`Checkbox`/`Select` show the error of a spread `form.field(x).input`
>   (Checkbox also `description`); the starter imports `@cascivo/livo/ui.css`; `/` is a
>   placeholder that `AGENTS.md` says to replace with the task's main page; generated forms show
>   non-422 save failures instead of reporting them submitted; `form()` sets `submitted` only
>   after a successful save; `ui.css` overlays the native checkbox on its control so automation
>   can check it. Made before any session.

Assumptions (state, not ask): the MVP package is `private` (not on npm); the form store lives in
`@cascivo/livo` for now, and its extraction to `@cascivo/core/pure` is P1, so no published package
changes and `isolated:check`/`pack:check` are not triggered; `livo check` is out (§8); components
live in `packages/livo/src/ui/`, and the `<name>.livo.tsx`-next-to-React layout and
`cascivo add --target livo` wait for P1 registry targets.

## 1. What the four tasks need

| Task | Needs from livo |
|---|---|
| master-detail | history router with `:id` params, `<Link>`, Back button, deep link and reload (the grader serves with `vite preview`, which falls back to `index.html`), `query` on a plain endpoint, 404 → `HttpError` with `status` |
| optimistic-edit | list `query`, `mutation` with an optimistic patch and automatic rollback on error, error state for `role="alert"`, a native `<select>` with an `aria-label` |
| multi-step-form | one form store across steps, validate a subset of fields, Back keeps values, number and checkbox fields, submit once via `fetch`, `<Switch>`/`<Show>` for steps |
| backend-notes-api | nothing (D2 (a)) |

Not exercised: the room client, live queries, 409 conflict UI. They are in scope because the user
listed them; they are built and tested against a fake room, kept out of the grounding, and are the
first thing to cut if the budget (D7) or the schedule binds.

## 2. Package layout and frozen API

One package, `packages/livo` (`@cascivo/livo`, private, `type: module`, deps `solid-js@1.9.x`
pinned exact; dev: `vite-plugin-solid`, `babel-preset-solid`). Subpaths:

| Export | File(s) | Owner |
|---|---|---|
| `@cascivo/livo` | `src/index.ts`: runtime + router + data re-exports | W0 / W1 |
| `@cascivo/livo/jsx-runtime` | `src/jsx.d.ts`: the `JSX` namespace (Solid's, without `className` and `htmlFor`), so `tsconfig` uses `jsxImportSource: "@cascivo/livo"` and app code never names `solid-js` | W1 |
| `@cascivo/livo/vite` | `src/vite.ts`: `livo()` = `vite-plugin-solid` with `moduleName: 'solid-js/web'`, plus the `@cascivo/css` class inliner | W1 |
| `@cascivo/livo/ui` + `ui.css` | `src/ui/*.tsx`, CSS bundled from `@cascivo/css` (not on npm, so it ships inside the tarball) | W3 |
| `@cascivo/livo/form` | `src/form.ts` | W2 |
| `@cascivo/livo/testing` | `src/testing.ts`: `renderRoute(path, { routes, fetch })`, `flush()` | W1 (W2 adds `fakeRoom`) |

**Frozen API (W0 writes these as types in `src/api.ts` on day 1; workstreams implement against
them and may not change a signature without an Opus review):**

```ts
// runtime (from spikes/livo-engine/src/b/livo.ts)
signal<T>(v: T): State<T>            // .value get/set, .peek()
computed<T>(fn: () => T): Derived<T> // .value
batch, untrack, onMount(fn), onCleanup(fn)
render(app: () => JSX.Element, el: Element): () => void
Show, For, Switch, Match, ErrorBoundary
shared<T>(s: PreactSignal<T>): Derived<T>  // fromSignal bridge, for @cascivo/core interop

// router
route<P extends string>(path: P, opts: { component: (p: { params: PathParams<P> }) => JSX.Element }): Route
createRouter(routes: Route[], opts?: { base?: string; notFound?: Component }): Router
Router(props: { router: Router }), Outlet, Link(props: { to: string; replace?: boolean; children })
navigate(to: string, opts?: { replace?: boolean }): void
location: Derived<{ path: string; search: URLSearchParams }>

// data
class HttpError extends Error { status: number; body: unknown }
endpoint<I, O>(spec: { method: 'GET'|'POST'|'PUT'|'PATCH'|'DELETE'; path: string; output?: StandardSchemaV1<O> }): Endpoint<I, O>
query<I, O>(ep: Endpoint<I, O>, input: () => I): Query<O>  // .data .error .status ('pending'|'success'|'error') .refetch()
mutation<I, O>(ep: Endpoint<I, O>, opts?: { optimistic?: (cache: Cache, input: I) => void; invalidates?: Endpoint<any, any>[] }): Mutation<I, O>
                                                          // .run(input): Promise<O>, .pending, .error, .reset()
Cache: { update<I, O>(ep: Endpoint<I, O>, input: I, fn: (old: O) => O): void }

// live (room client; protocol = crates/cascivo-worker/src/room)
resource<T>(name: string, spec: { url: string; schema: StandardSchemaV1<T> }): Resource<T>
query(res.list)  // snapshot then patches over a WebSocket; reconnect with backoff
res.write(record, { version }): Promise<T>   // rejects ConflictError { current } on 409, ValidationError { errors } on 422

// form
form<S extends StandardSchemaV1>(opts: { schema: S; initial: Input<S>; onSubmit: (v: Output<S>) => Promise<void> }): Form<S>
  .field(name)  // { value, error, touched, input: { name, id, value, onInput, onBlur, 'aria-invalid', 'aria-describedby' } }
  .validate(names?: (keyof Input<S>)[]): boolean   // a step validates only its fields
  .submit(e?), .submitting, .submitted, .errors, .dirty, .reset(), .setServerErrors(body422)
```

Path params reuse `PathParams` from `packages/app/src/path.ts` (copied, since `@cascivo/app` drags
React). Optimistic rollback is automatic: `mutation` snapshots every cache entry the `optimistic`
function touches and restores it on error, so the optimistic-edit task is one `mutation` call,
against six `onMutate`/`onError`/`onSettled` lines in TanStack. That difference is the thesis
(PROPOSAL B4 plus less glue); it is in the API on purpose.

## 3. The 15 kB budget

- **Gate (D7 a):** `packages/livo/bench/budget.ts` builds `export * from '../src/index.ts'` plus
  `export * from 'solid-js/web'` with Rolldown, minified, and gzips it. `budget.test.ts` fails above
  15,360 B. It runs in `vp run @cascivo/livo#test`, so in `pnpm ready`.
- **Allocation:** spike runtime 13.12 kB measured; router ≤ 0.9 kB, query + mutation + http ≤ 0.6
  kB, room client ≤ 0.4 kB. Form and ui are outside the criterion and reported only.
- **Reported:** the tree-shaken size of each W5 reference solution, in `bench/results.json`.
- **If it fails:** stop and ask (D7). Do not move code to subpaths to pass the gate.

## 4. `livo generate` (D5 a)

`crates/livo-cli`, binary `livo`, run as `npm run generate -- <resource> <field:type>…` (the
starter script calls `cargo run -q --release --manifest-path ../../../../../crates/livo-cli/Cargo.toml --`).
Field grammar identical to `scaffold-crud.mjs` (`string`, `email`, `number`, `boolean`, `date`,
`enum(a|b)`, trailing `?`), so the two scaffolders have the same power. It writes owned files and
never overwrites without `--force`:

`src/resources/<name>/{schema.ts, api.ts (endpoints), list.tsx, detail.tsx, form.tsx, routes.ts}`
and registers the routes in `src/routes.ts`. Client only: no Rust server, no migration (the tasks'
APIs are provided). The Rust room server generation (PROPOSAL B1) is P1.

## 5. Grounding (equal length)

- Livo grounding = `baselines/livo/starter/AGENTS.md`. Target: the baseline's total, 1,784 tokens
  by `chars/4` ±10% (1,606 to 1,962 tokens, about 6.4k to 7.8k characters). Same sections as the
  baseline: layout, scaffolder, conventions, patterns (optimistic mutation, master-detail with the
  URL, a step that validates a subset, a 409), common mistakes (React habits: `useState`,
  `useEffect`, `className`, destructured props, `onChange` for typing), commands, definition of done.
- The docs channel: the tarball ships `.d.ts` with TSDoc on every export, as TanStack does in the
  baseline's `node_modules`. No livo MCP server and no web docs in the MVP; the baseline keeps its
  Context7 and `llms.txt` (prereg §2, already counted in its 153 tool tokens).
- `baseline.test.ts` and `grounding.json` change their `cascivoSide` source from
  `packages/cli` `agentsMd()` + MCP tools to the livo starter `AGENTS.md`; the ±10% check stays.
- `kit.ts` livo grounding sentence becomes "The stack is livo (`@cascivo/livo`): TSX components
  that run once, signals, a router, queries and forms, no React. Read
  `apps/bench/agent/baselines/livo/starter/AGENTS.md` first." Prompts regenerated.
- Leakage rule: AGENTS.md is written from the task texts in `prompts/` and generic failures, never
  from `tasks-practice/*/EVAL.ts`. Its author does not open EVAL files.

## 6. Workstreams

W0 is a half-day prerequisite in one session; W1-W4 then run in parallel; W5 starts in parallel
(grounding, kit, generator templates review) and integrates last. Each workstream is one branch
off `claude/livo-mvp` (`claude/livo-mvp-w<n>`), merged back by the reviewer.

**Models:** every implementer is a Sonnet session; every merge needs an Opus review session that
reads the diff against this plan and runs the gates. Opus also owns any change to §2's API.

### W0. Skeleton (0.5 day, Sonnet; Opus review)

- Scope: `packages/livo` package (package.json, tsconfig, vite.config with vite-plugin-solid and
  vitest), `src/api.ts` with §2's types, empty `index.ts` re-exports, `crates/livo-cli` crate stub,
  workspace wiring, `app-package-names` and host-lint passing.
- Accept: `pnpm ready` green; `vp run @cascivo/livo#test` runs one smoke test.

### W1. Runtime, router, vite preset, testing, budget (2-3 days)

- Files: `packages/livo/src/{runtime.ts, jsx.d.ts, router/{match.ts, history.ts, router.tsx, link.tsx}, vite.ts, testing.ts}`, `bench/{budget.ts, budget.test.ts}`.
- Start from `spikes/livo-engine/src/b/livo.ts` and `packages/solid/src/signals.ts`.
- Accept:
  - runtime: the spike's semantics suite ported (TodoMVC, keyed table, disposal, Show,
    ErrorBoundary, batch, untrack) passes; `shared` round-trips a Preact signal.
  - router: match with params and precedence; `Link` click is `pushState` and keeps modifier
    clicks and `target` native; Back restores the previous route (popstate); deep link renders;
    unknown path renders `notFound`; `base` works; no leak after 100 navigations (owner disposed).
  - types: a `tsc` fixture proves `className` and `import 'react'` are errors under
    `jsxImportSource: "@cascivo/livo"`.
  - budget test ≤ 15,360 B with the W2 stubs, re-run on merge of W2.

### W2. Data, forms, room client (3-4 days)

- Files: `packages/livo/src/{http.ts, query.ts, mutation.ts, cache.ts, live.ts, form.ts}`, `testing.ts` (`fakeRoom`).
- Accept:
  - query: dedupe of equal keys, refetch on input change aborts the old request
    (`AbortSignal`), `HttpError` with `status` and parsed `body`, Standard Schema output parsing
    (a body that fails the schema is an error, never cast: the `as` rule).
  - mutation: optimistic patch visible before the response; on 500 every touched entry restores
    and `error` is set; other entries never change; on success `invalidates` refetches; two
    overlapping mutations on different ids roll back independently.
  - form: `validate(['name','email'])` touches only those fields; values survive step changes;
    number and boolean fields; one submit while `submitting`; 422 `{ errors }` maps to fields.
  - live: against `fakeRoom` and against JSON fixtures emitted by a native test in
    `crates/cascivo-worker` (`room/core.rs` `Patch`, snapshot, 409 and 422 bodies) so both sides
    share one protocol file; newer-version-only upserts; reconnect resubscribes and replaces the
    snapshot; `write` rejects with `ConflictError { current }` and `ValidationError { errors }`.
  - Optional, not in `ready`: `node e2e` against `spikes/livo-room` under `wrangler dev`.

### W3. Components and the contract gate (2-3 days)

- Ten components, the tasks' need plus margin: `Button`, `Input`, `Textarea`, `Checkbox`,
  `Select` (native), `Field` (label, description, error with `role="alert"`), `Alert`, `Card`,
  `Badge`, `Stack`. Eight are ports of `packages/solid/src/components.tsx`; `Checkbox` and
  `Stack` are new. Files: `packages/livo/src/ui/*.tsx`, `ui/index.ts`, `ui.css` build step.
- Each takes props by the repo vocabulary (`variant`, `options`, `description`, `onValueChange`)
  and spreads `form.field(x).input`.
- Accept:
  - contract gate: every fixture's DOM validates against `@cascivo/css/contract.json` (unit,
    classes, `data-*` values, ARIA), the same contract `packages/solid` meets.
  - a11y: label association, `aria-invalid`/`aria-describedby` from the form, keyboard on
    Checkbox and Select, axe clean in the test DOM; RTL via logical properties (contract CSS).
  - no prop destructuring (reactivity), checked by a test that renders with changing props.

### W4. `livo generate` (2-3 days)

- Files: `crates/livo-cli/{Cargo.toml, src/{main.rs, fields.rs, templates/*.tsx.tmpl}}`, starter
  `package.json` script.
- Accept:
  - native tests: field-grammar parsing with errors and "did you mean" for bad types; refuses to
    overwrite without `--force`; path safety (`isSafeRelativePath` equivalent: no `..`, no absolute).
  - golden test: `generate tickets title:string 'status:enum(open|done)' due:date?` into a temp
    copy of the starter, then `vite build` and `tsc --noEmit` pass (CI job; skipped locally only
    if the starter deps are absent, never silently: it prints the reason).
  - cold `cargo build --release -p livo-cli` time recorded; over 120 s triggers D5 (b).
- Depends on §2 types only; rebases on W1/W2 before the golden test can pass.

### W5. Starter, grounding, kit, dry run (2-3 days; integrates W1-W4)

- Files: `apps/bench/agent/baselines/livo/starter/**` (replaced: `package.json` with pinned
  versions and `file:vendor/*.tgz`, `vite.config.ts` with `livo()`, `index.html`, `src/{main.tsx,
  routes.ts, lib/http.ts}`, `AGENTS.md`, `vendor/`), `scripts/livo/pack-starter.mjs`,
  `src/bakeoff/{baseline.test.ts, sessions/kit.ts, sessions/prompts/*}`, `baselines/react-tanstack/grounding.json`,
  `PREREGISTRATION.md` amendment (D1, only after the user approves its text), sessions `README.md`.
- Accept:
  - isolated install: copy the starter to a temp dir outside the repo, `npm install
    --ignore-scripts`, `vite build`, `tsc --noEmit` pass (the grader's exact path).
  - drift: a test packs `packages/livo` and compares its content hash with `vendor/`.
  - grounding: `baseline.test.ts` ±10% passes; kit prompt test passes after regeneration.
  - dry run: for each UI task, a reference solution written from the task text only (author does
    not read EVAL) on a scratch branch `bakeoff/dry/livo/<task>`, graded by `grade-cli.ts`: all
    three pass. Same for one baseline reference if none exists, so the harness is shown fair.
  - tree-shaken bundle sizes of the three references reported.
- Not done here: the 24 sessions themselves (operator step after D4's merge).

## 7. Gates

- `pnpm ready` on every commit; it includes `@cascivo/livo` tests (runtime, router, data, form,
  ui contract, budget) and the `bench/agent` tests (grounding, kit, drift).
- `cargo test -p livo-cli -p cascivo-worker` (room fixtures) and clippy, as the crates' CI does.
- Host lint and the two type worlds do not apply: livo app code is not copied into React adopters.
- Nothing publishes, so `isolated:check` and `pack:check` are not needed (D3, assumption above).

## 8. Out of the MVP

`livo check` and MCP `app_check` (types catch `className` and React imports; destructured props
are the known gap and are named in AGENTS.md); the Rust server half of `generate`; Access auth;
`DataTable`; `toReact` and `<ReactIsland>`; devtools; registry `targets`; the Oxc transform;
the form store in `@cascivo/core/pure`; `@cascivo/i18n` wiring beyond what the ten components need.

## 9. Effort and risk (honest)

| | Sonnet session-days | Risk | Main risk |
|---|---|---|---|
| W0 | 0.5 | low | |
| W1 | 2-3 | medium | budget headroom (D7); history edge cases in `vite preview` |
| W2 | 3-4 | medium-high | rollback semantics with overlapping mutations; protocol drift with the Rust room |
| W3 | 2-3 | low-medium | the contract may not cover `native-select`/`checkbox` states the tasks need |
| W4 | 2-3 | medium | cold cargo build in a builder session; templates break when W1/W2 move |
| W5 | 2-3 | high | grounding quality decides the result; isolated `npm install` of tarballs |

Total about 12-16 session-days plus about 5 Opus review sessions; 1.5 to 2 weeks wall-clock with
W1-W4 in parallel. The PROPOSAL's P0b was 8 weeks for a larger scope (Rust server, `livo check`,
MCP); this MVP is only what the check needs.

Risks to the check itself, not the code:

1. **Cold start is the experiment.** Sonnet knows React and TanStack from training and livo only
   from ~1.8k tokens of AGENTS.md plus `.d.ts`. That is the fair test the proposal asked for, and
   livo may lose it. Solid's training-data presence helps only if the facade stays Solid-shaped.
2. **Three tasks decide.** With D2 (a), threshold 2 needs livo cheaper on all three UI tasks, or
   on the control by noise.
3. **Shared confound** (prereg §0): the root `CLAUDE.md` tells both arms "no `useState`, no
   `useEffect`", which helps livo's habits more than React's.
4. **Budget** (D7) can fail on the upper-bound method; that is kill criterion 8 and a stop.
5. **Room client** is built but unmeasured by the check; it proves nothing about B2 yet.
