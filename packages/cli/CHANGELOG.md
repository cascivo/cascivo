# cascivo

## 1.11.3

### Patch Changes

- 75409ba: `--cascivo-font-math` sets the font of formulas, `math` (the browser's own) by default. `Prose` sets `<math>` in it, at the weight of the text around it.

## 1.11.2

### Patch Changes

- 98e1d78: Parse ViewConfig, registry, CLI, and MCP payloads at untrusted boundaries with actionable path-specific errors. Wire validation into both JSON playgrounds, add registry index parsing, and reject malformed envelopes, unsafe URLs, excessive depth, and oversized node collections before they reach state.
- Updated dependencies [98e1d78]
  - @cascivo/registry@0.4.0

## 1.11.1

### Patch Changes

- bb9a80e: `cascivo create` starters use the latest stable dependencies: Preact 11, ESLint 10 and `@eslint/js` 10, and current cascivo pins.

## 1.11.0

### Minor Changes

- 6f709df: Graphite theme (#377). New `graphite` and `graphite-dark` themes (`data-theme="graphite"` /
  `"graphite-dark"`): graphite surfaces, Inter, pill controls, a working-blue accent, neutral
  ink primary, and one lime spark. The spark is a new semantic token every theme defines,
  `--cascivo-color-spark` (plus `-fg` and `-edge`), equal to the accent outside graphite. It is
  read only by the new `Status status="new"` unread dot and the new `accent` variant of
  `Button` and `IconButton`. Both also gain a `glass` variant for floating chrome. The CLI and
  MCP theme lists accept the two new names.

## 1.10.1

### Patch Changes

- 3db108d: `cascivo create --example agent` (and the voice example) scaffold `agents@^0.36.0` and `@cloudflare/ai-chat@^0.12.6`. `@cloudflare/ai-chat` 0.12.6 needs `agents` 0.35.2 or later, so the old `^0.35.0` range broke the scaffolded app's build.

## 1.10.0

### Minor Changes

- 8afc626: `cascivo add <name> --dry-run` now previews the bare-name path ("would write …") with no writes, no lock and exit 0. An unknown `add` name exits 1 with "Did you mean: …?". `list` and `search` take `--json`, and `list` truncates descriptions to the terminal width. `list`, `search` and `view` read the registry through a 10-minute disk cache revalidated with ETags (`CASCIVO_CACHE_DIR`, else `$XDG_CACHE_HOME/cascivo`, else `~/.cache/cascivo`); `add` and `update` always fetch fresh. `registry build` defaults to `cascivo-registry.json`, falling back to `cascade-registry.json`.

### Patch Changes

- 8afc626: Docs: say thirteen web themes (night was added) and fix the docspack build command in the README.
- 8afc626: Tag, Notification and Status manifests now list the canonical tone vocabulary (`neutral | info | success | warning | danger` plus the `destructive`/`error`/`default` aliases), matching their `ToneInput` prop types.
- 8afc626: Error paths exit 1: `add` with no component, `update` with neither a component nor `--check`, `search` and `view` with no argument, `audit` without `--ai`, and unknown subcommands. Unknown flags are rejected per command (with the nearest real flag), and `--theme` is checked against the shipped themes for `create` and `init`. A 404 now reads "not found" (with nearest names for `view`) instead of "check your internet connection", and a registry that answers with something other than JSON names the URL and what was expected. `search` suggests the nearest names when nothing matches. `update`'s usage and help now agree, `add`/`update` accept `-y`, and the unimplemented `tokens import` is hidden from `--help` and exits 1.
- 8afc626: `cascivo.lock` now records file keys as project-relative POSIX paths, so a committed lock keeps
  working after a clone or a move (`doctor --drift` no longer reports every file missing). Older
  locks with absolute keys are read and rewritten as relative on the next write. `cascivo update`
  now refreshes the lock hashes of the files it writes, keeps the recorded version when it skips a
  conflicted file, records the lock on the two-way fallback path too, and exits with code 1 for a
  missing or unknown component.
- 8afc626: `theme add night` and `init --theme night` accept the shipped `night` theme; the CLI theme list is now guarded against the themes `@cascivo/themes` actually ships. `theme create` writes an overlay that carries its base surface and text tokens, so it works on a dark base and on `<html>`, and its header names the written file; the `--from` hash is validated and clamped. `eject` prints an import path relative to `src/`. `theme add nope`, `theme add` without a name and `theme create` usage errors exit with code 1.

  `@cascivo/mcp`: `create_app` accepts the `night` theme, matching the CLI.

- 8afc626: `doctor --ci` no longer requires `@cascivo/tokens` as a direct dependency of a hybrid app (a `create` scaffold plus `add`): `@cascivo/themes` brings it, and copied source never imports it. `create → add → doctor --ci` now passes on a fresh scaffold.

## 1.9.1

### Patch Changes

- c893cab: The `cascivo-design` skill covers native `.cv` / Blitz apps: `cascivo-blitz design check|see`,
  auditing states from Rust, and the a11y subset caveat.
- bf7693e: Pastel theme: muted text is a touch darker (oklch L 0.535 → 0.52) so it clears WCAG AA on tinted alert rows. `cascivo create --example agent` scaffolds `agents ^0.35.0` and `@cloudflare/ai-chat ^0.12.4` (ai-chat 0.12.4 needs agents ≥0.35).

## 1.9.0

### Minor Changes

- b6ee70b: `@cascivo/design`: `check()`, `see()` and `theme()` are implemented, and the package is no longer
  a skeleton.

  - `check(target)` audits a rendered page (URL or `.html` file): mobile overflow and touch targets
    at 320 to 414px, WCAG 2.2 AA (axe-core), text contrast, token adherence and hierarchy. It returns
    a 0-100 score per category and findings that each name a fix. Pages without cascivo are scored
    on a 4px grid and a colour count instead of tokens.
  - `see(url)` saves a screenshot of at most 1280px and returns a text digest of at most 40 lines.
  - `theme({ seed, mode, name })` derives a full theme stylesheet from one colour, with every
    text and surface pair adjusted to pass WCAG AA.

  `@cascivo/mcp` adds `design_plan` and `design_check`, which run `cascivo design plan` and
  `cascivo design check` in the project.

  New skill `skills/cascivo-design` and guide `docs/USING-CASCIVO-DESIGN.md`.

- b6ee70b: `@cascivo/design`: a chosen look no longer counts against a page.

  - `check(target, { design })` reads the front matter of the project's `DESIGN.md`: its `colors`,
    `spacing`, `rounded` and `typography.*.fontSize` values count as on-scale. Custom properties a
    page defines on `:root` count too, with or without a `DESIGN.md`. On a page without cascivo,
    declared lengths pass the 4px grid and declared colours do not use the colour budget.
    `cascivo design check` takes `--design <path>` and uses `./DESIGN.md` when it is there.
  - `init({ direction })` writes a chosen direction over the theme's tokens: colours, a display and
    a body font stack, and one signature element. It returns the `:root` block that applies it
    (`directionCss()` gives the same block). `cascivo design init` takes `--accent`, `--primary`,
    `--background`, `--surface`, `--text`, `--font-display`, `--font-body` and `--signature`.
  - `parseDesignMd()` is exported: the declared tokens of a `DESIGN.md`, as text.

- b6ee70b: `@cascivo/design`: `catalogue()`, `plan()` and `init()` are implemented.

  - `catalogue()` lists eleven page archetypes (landing, pricing, dashboard, list, detail, settings,
    auth, onboarding, empty/error/404, article, checkout). Each names its layout, ordered slots with
    the registry components allowed in them, the empty/loading/error states to design, mobile and
    accessibility rules, and anti-patterns, in at most 1 KB.
  - `plan(brief, { format })` scores the brief against the catalogue and the registry by keyword
    (BM25, no model) and returns the archetype, its slots, up to eight components with the props
    that matter, and the brief words it could not place. Output is `.cv` text (default) or a
    ViewConfig, under 1.5k tokens, byte-identical for the same brief.
  - `init({ theme, force })` writes a `DESIGN.md` in Google's DESIGN.md format with the chosen
    theme's tokens and a list of banned AI tells. It never replaces an existing file without `force`.

  `cascivo design init` takes `--theme <name>` and `--force`.

- b6ee70b: Add the `@cascivo/design` package skeleton (deterministic UI planning and auditing for AI agents) and the `cascivo design <check|see|plan|init|theme>` command that calls it. Every function is a typed stub that throws `not implemented` until its module lands.
- 80d85d5: `cascivo design check` and `see` take `--storage-state <file>`, a Playwright storage state (cookies
  and localStorage) loaded into every browser context, so a page behind a login can be audited. The
  file is validated at the boundary and a bad one errors without printing cookie values. `check()`
  and `see()` take `storageState`, and the `design_check` MCP tool takes `storageState`.

  `npx cascivo design skill [--dir <skills-dir>] [--force]` writes the `cascivo-design` agent skill
  to `.claude/skills/` from a copy shipped in the `cascivo` package: offline and version-matched.

## 1.8.3

### Patch Changes

- eaefb56: Component context and the audit contract now carry each component's markup anatomy and contract tier, and badge documents its `info` and `primary` variants.

## 1.8.2

### Patch Changes

- Updated dependencies [9302aa3]
  - @cascivo/registry@0.3.0

## 1.8.1

### Patch Changes

- 1af31ab: `cascivo create --framework astro` wires `@cascivo/astro` into `astro.config.mjs`. The
  integration injects the layer order and the chosen theme ahead of any other CSS on every page,
  and inlines a no-flash theme script that survives `<ClientRouter />` swaps. The scaffold passes
  its theme to both the stylesheet and the script, so a `midnight` app is not repainted light or
  dark. `src/layouts/Layout.astro` no longer imports the theme itself.
- 1af31ab: `cascivo create --framework astro` now pins `@astrojs/react` `^7.1.0` next to `astro` `^7`. The
  previous `^5` pairing installed two Vite majors and printed 21 esbuild deprecation warnings on
  every build.
- 1af31ab: `cascivo init` prints Astro-shaped next steps when an `astro.config.*` exists
  (`npx astro add @cascivo/astro`, compose compound components in a `.tsx` island, hydrate only the
  interactive islands). `cascivo doctor` warns on an Astro project that has neither the
  `@cascivo/astro` integration, `vite.resolve.noExternal`, nor an installed `@cascivo/react` that
  declares `astro-component`. It no longer accepts `ssr.noExternal` there, which Astro ignores.

## 1.8.0

### Minor Changes

- dafb2cc: `cascivo app add page "<title>" [--block <name>]` adds a page to an app made from a blueprint: it updates `cascivo.app.json` and writes the page, its block, and the route and nav entries, merging three ways with any generated file you have edited. Blocks can now bring a package (`dashboard-charts` adds `@cascivo/charts`), so all 19 page blocks are available to blueprints.

  Fixed the three-way merge behind `cascivo update` (and now `app add page`): after a pure insertion it skipped the next base line, so that line disappeared from the result and the other side's later edits could be lost.

- dafb2cc: Every `cascivo create` now writes `cascivo.app.json` (from flags, prompts or `--from`), stamped with the CLI version, so every scaffolded app can use `cascivo app`. `cascivo app add example <name>` adds a cloudflare example to an existing app, and `cascivo app upgrade` regenerates the app with this CLI's templates. Both merge three ways against the app's original files, which are rebuilt with the CLI version the app records.
- dafb2cc: `cascivo create --from cascivo.app.json` compiles a blueprint: the app's name, framework, theme, runtime, examples and auth, plus `pages: [{ title, block? }]`. Each page renders a registry block whose source is written to `src/blocks/` (its imports rewritten to `@cascivo/react`), wired into the routes and the side nav. A blueprint is held to the same rules as the flags, an unknown field or block fails with the list of valid ones, and the blueprint is kept in the app as `cascivo.app.json`. A long `--sections` list no longer fails the React + Vite app's own `format:check`.
- dafb2cc: `cascivo generate` writes code that compiles. Imports point at each component's registry directory (`DataTable` → `./data-table`, not `./datatable/datatable`), and sub-components share their owner's import. `--from @cascivo/react` imports everything from the prebuilt package instead. The input is parsed at the boundary: component, prop and state names must be identifiers, and text or attribute values containing quotes or JSX syntax are emitted as expressions, so a model-written view can no longer produce invalid or injected TSX.
- dafb2cc: `cascivo create --workspace` writes the app into a pnpm workspace: `apps/web`, a `packages/ui` package for the team's own components, Vite+ running each package's scripts, a GitHub Actions workflow, and (React + Vite) Vitest with a smoke test. Every scaffold now also ships `CLAUDE.md` (which includes `AGENTS.md`) and a `.mcp.json` that registers the cascivo MCP server.

### Patch Changes

- dafb2cc: `cascivo create --framework cloudflare` writes the same files as before, but each example now ships as real source files in the package (`recipes/`) instead of being generated from template strings. Nothing changes in a scaffolded app.

## 1.7.1

### Patch Changes

- 80edcc3: The `newsletter` example passes `confirmSubscriptions: true` to `handleSns`, which no longer
  confirms SNS subscriptions unless asked, so the scaffold still confirms its configured topic.

## 1.7.0

### Minor Changes

- aa3967d: The CLI ships a machine-readable description of every command (`dist/cmdspec.json`, in the
  [cmdspec](https://docspack.dev/cmdspec) format), named by a new `"cmdspec"` field in its
  `package.json`. `docspack sync` indexes it for the installed version, so an agent can ask how to
  run a command and learn its flags, effects and exit statuses. `@cascivo/docspack` now carries the
  same descriptions as one chunk per command.

  `cascivo registry build --help` now documents the `--in` and `--out` flags the command reads (it
  listed a `[dir]` argument the command ignores), and `cascivo audit --help` lists `--contract` and
  `--verbose`.

- d0f0e97: `cascivo email lint` also reports links that go nowhere (`checkLinks` from `@cascivo/email`):
  a blocked link fails the command like a blocked feature does. `--check-links` additionally
  requests every http(s) URL (`HEAD`, then `GET`, redirects followed, 10s each) and fails on a
  4xx/5xx or no answer.
- 57dc995: `cascivo create --auth oauth` (and `--auth email,oauth`) offers LinkedIn sign-in beside GitHub
  and Google, once `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` are set.
- 57dc995: `cascivo create --framework cloudflare --auth oauth` scaffolds GitHub and Google sign-in on
  `/account`, and `--auth email,oauth` puts it beside emailed sign-in links. Each provider is
  offered once its client id and secret are set (`.dev.vars` locally, `wrangler secret put`
  deployed); `AUTH_SECRET` seals the sign-in state. A failed sign-in comes back to `/account`
  with the reason. As with `--auth email`, every API write needs a signed-in user, and
  `--example checkout` adds `/billing`; an account without an email gets Stripe's checkout asking
  for one.
- 57dc995: `cascivo create --framework cloudflare --example social`: `/social` connects LinkedIn and
  Mastodon accounts and posts to them now or at a time you pick. Each post is a Workflow that
  waits until it is due, then posts to each account in its own step: Mastodon's retry with an
  idempotency key, LinkedIn's never (an interrupted LinkedIn post is reported, not repeated).
  What a network would refuse shows while you type, and the Worker refuses the same before
  scheduling. It brings `--auth oauth` unless another sign-in is chosen.
- 57dc995: `--example social` connects Bluesky accounts too: people type their handle, the Worker serves
  the client metadata Bluesky reads, and `BLUESKY_PRIVATE_JWK` optionally makes sessions last.
  Bluesky posts retry safely, like Mastodon's.
- 57dc995: `--example social` and Buffer:

  - **"Let Buffer hold it".** A scheduled post can hand its Buffer accounts to Buffer at once,
    with the post's time. They then wait in Buffer's queue, where they can still be edited, and
    show as `queued`. The other networks wait in the Workflow as before.
  - **The request budget is counted.** The app counts its Buffer requests per 15-minute window
    in D1 (Buffer allows 100 for every user of the app together) and shows the count on the page.
    Channel lists stop refreshing when fewer than 20 requests remain, so those are kept for
    posting.

- 57dc995: `--example social` connects Buffer too, once `BUFFER_CLIENT_ID` is set: each channel in a
  connected Buffer is an account in the composer, checked against its network's limit. Channel
  lists are kept for an hour to spare Buffer's request budget, and Buffer posts, like LinkedIn's,
  are never retried.
- 57dc995: `--example social` attaches images. The composer uploads up to 4 (JPEG or PNG, 1 MB each,
  each with a description) through the Worker into an R2 bucket, `SOCIAL_MEDIA`, with each user
  under their own prefix. A post may use only images that user uploaded. Bluesky, LinkedIn and
  Mastodon get the bytes. Threads and Buffer, which fetch images by URL, get a link to
  `/api/social/media/…` signed with `AUTH_SECRET`; it is valid until a day after the post is due.
  The `files` and `social` examples now share one `r2_buckets` list, and the rate-limit comment
  says what it covers for `social`.
- 57dc995: `--example social` emails a reminder to connect LinkedIn again a week before its token
  lapses, once per token, from the daily Cron Trigger after Threads tokens are renewed. It sends
  through Email Service: set `REMINDER_FROM` and `APP_URL` in `wrangler.jsonc`. Until then, no
  reminder is sent.
- 57dc995: `--example social` checks a Mastodon post against its server's own limits, read once a day
  per server and kept in D1. The page checks it while you type, and the Workflow checks it again
  when the post goes out, so a long post for a server that allows one is no longer refused at 500.
- 57dc995: `--example social` connects Threads once `THREADS_APP_ID` and `THREADS_APP_SECRET` are set.
  A daily Cron Trigger (`17 4 * * *`) renews Threads tokens in their last 30 days. It shares
  the Worker's one `scheduled` handler with `--example digest`, which tells the two apart by
  schedule. Threads posts, like Buffer's and LinkedIn's, are never retried.

### Patch Changes

- 57dc995: `--example agent` builds again. `@cloudflare/ai-chat@0.12.1` needs `agents` 0.25 or later, but
  the scaffold pinned `agents: ^0.24.0`, which in 0.x semver stops at 0.24.x, so the build
  failed on missing exports. The agent and voice examples, and the `cloudflare-agent` starter,
  now ask for `agents ^0.26.0` and `@cloudflare/ai-chat ^0.12.1`.
- 57dc995: New guide, `recipe-social`. It covers sign-in with providers, connecting Bluesky, Mastodon,
  LinkedIn, Threads and Buffer, posting now or on a schedule, images, and keeping connections
  alive, plus `ShareMenu` for readers. Read it at `cascivo.com/docs/recipe-social.md` or with
  `npx @cascivo/docs guide recipe-social`; `llms.txt` links it. `cascivo create --help`, the MCP
  `create_app` description and the `@cascivo/app` README now describe the social example and
  its providers as they are, including Threads, images, Mastodon server limits and Bluesky
  display names.
- Updated dependencies [db3f056]
  - @cascivo/registry@0.2.11

## 1.6.0

### Minor Changes

- 60021d3: `cascivo create --framework cloudflare --example checkout` handles refunds and chargebacks: an
  order stores its payment when it is paid, `charge.refunded` records the refunded amount (an
  order refunded in full becomes `refunded`), and a dispute makes it `disputed` until it is won.
  The order page shows each. With `--auth email`, `/billing` gates the plan with
  `isEntitled`/`requireEntitlement` (a `requirePlan` helper for paid features, `past_due` kept
  on while Stripe retries) and emails the customer once per failed renewal attempt, with Stripe's
  page to pay the invoice.

  `--example newsletter` sends through `sendEmail` from `@cascivo/email` with the SES client as
  its sender, and refuses an issue too large to send before it is queued.

## 1.5.0

### Minor Changes

- d258fc9: `cascivo create --framework cloudflare --example checkout --auth email` adds `/billing`: a
  monthly plan on Stripe Checkout, managed in Stripe's Customer Portal. The subscription names its
  user in metadata only the Worker sets; every subscription event is read back from Stripe
  before it is stored, and a late event about an older subscription cannot end a live one.
  Back from checkout, the page syncs the session at once, for the user the subscription names
  only.

  A fresh app with a short name (`cascivo create app`) no longer fails its own `format:check`:
  the shell's `<AppShell>` tag is written on one line when it fits, as Prettier writes it.

- d258fc9: `cascivo create --framework cloudflare --example checkout`: sell a product with Stripe
  Checkout. The Worker prices the order, opens a hosted Checkout page, checks Stripe's webhook
  signature, and settles each order once in D1. The order page updates live through a read-only
  room, and a paid order gets a receipt rendered with `@cascivo/email` and sent through Email
  Service. A Stripe test key is enough in `vite dev`: the order page reads the session back
  before any webhook is set up. With `--auth email`, Stripe's webhook is exempt from the sign-in
  rule, as GitHub's is. The MCP `create_app` tool accepts the new example.
- d258fc9: `cascivo create --framework cloudflare --example newsletter`: a newsletter sent through Amazon
  SES. Readers sign up with double opt-in (a confirmation link, valid a day, resent at most every
  ten minutes). `/newsletter/send` writes an issue in Markdown, previews it as rendered by
  `@cascivo/email`, and queues it for every confirmed reader. A Queue consumer sends each copy
  through `@cascivo/app/ses` with its own unsubscribe link and one-click `List-Unsubscribe`
  headers, and records it, so a retried message never mails anyone twice. Bounces and complaints
  arrive from SNS, are signature-checked, and suppress the address. The composer is guarded by
  `NEWSLETTER_KEY`. In `vite dev` with no AWS credentials, emails are logged and the sign-up page
  shows the confirmation link. With `--example live`, the two queues share one `queues` block and
  one handler. The MCP `create_app` tool accepts the new example.

## 1.4.0

### Minor Changes

- b2a3d94: Agent setup in one command, and `@cascivo/render` on npm.

  - **`@cascivo/render` is published.** Render a JSON view config with real cascivo components,
    and read it back as Markdown from `@cascivo/render/text`. The component is now
    `CascivoView`; `CascadeView` remains as a deprecated alias until 2.0.0. The JSON Schema
    ships as `@cascivo/render/schema/view.v1.json`. It joins the lockstep family.
  - **`cascivo mcp init`** adds the cascivo MCP server to `.mcp.json` (Claude Code),
    `.cursor/mcp.json` or `.vscode/mcp.json` (`--client`), keeping any other servers.
  - **New MCP tool `render_view_as_markdown`:** validate a view config, render it with the
    project's own `@cascivo/render`, and return what it says as Markdown — so an agent can
    check a generated view before showing it.

- a5c3efb: Background jobs with live progress.

  - `@cascivo/app/jobs`:
    - `defineJob({ steps, output })` declares a job, shared by the runner and the page.
    - `watchJob(job, url)` gives the page the job's state as a signal: status, step,
      progress, message, and the parsed output.
  - `@cascivo/app/jobs-server`: `jobReporter(job, env.ROOMS, id)` reports from whatever runs
    the job — a Workflow, a Queue consumer, `ctx.waitUntil`.
  - A job's progress is a room only the server writes:
    - `writeRoom(namespace, name, path, value)` writes into any room from the Worker.
    - `roomResponse(…, { readOnly: true })` lets the browser watch a room but not write to it.
  - When the room refuses a write, its error now names that write, so the client drops it
    instead of resending it forever.
  - `cascivo create --framework cloudflare --example import` scaffolds a CSV import running as
    a Workflow, with its steps and progress live; a reload picks the job back up. The MCP tool
    `create_app` accepts `examples: ['import']`.

- a5c3efb: New package: `@cascivo/app`, the client-app layer. It has three entry points.

  - **`@cascivo/app`** is a router whose state is signals:
    - `createRouter`, `route`/`lazyRoute`, `RouterView`, and `router.Link`. Pass `router.Link`
      to `setLinkComponent`, and `SideNav`, `ShellHeader` and `Breadcrumb` route through it.
    - Params are typed from the pattern: `RouteProps<'/c/:id'>` gives `{ id: string }`, and
      `buildPath` fills a pattern.
    - Matching goes by specificity, a `base` option serves the app under a path prefix, and
      navigations use View Transitions where the browser supports them.
  - **`@cascivo/app/api`** is a typed contract between client and server, with no React.
    `defineApi` declares `endpoint`s and `stream`s, each with a parser.
    - `createHandler` serves the contract from a Worker. It validates input, maps `HttpError`
      to a status, hides unexpected errors behind a 500, and turns an async iterable into SSE.
    - `createClient` calls the contract and validates every response.
  - **`@cascivo/app/vite`** turns `src/routes/**` into a generated `src/routes.gen.ts`, a
    real file. A file-name pattern maps to each route, such as `c/[id].tsx` for `/c/:id`.

  `cascivo create --framework cloudflare` now builds on it:

  - Pages are file routes.
  - The nav uses real `href`s routed client-side.
  - The Worker and the client share one `defineApi` contract.

  This replaces the scaffold's persisted-section switcher and its hand-written protocol file.

- a5c3efb: `cascivo create --framework cloudflare` scaffolds a client-rendered app and its API,
  deployed as one Cloudflare Worker.

  - `vite dev` runs the Worker in workerd through `@cloudflare/vite-plugin`.
  - `wrangler.jsonc` routes `/api/*` to the Worker, and every other path falls back to the SPA.
  - One `src/protocol.ts` holds the types and parsers that both sides import.
  - A live demo streams server-sent events: the Worker writes them with `formatSSE`, and the
    browser reads them with `fetchSSE` from `@cascivo/data`.
  - The active section persists across reloads through `@cascivo/storage`.

  The app runs on Preact by default. `--runtime react` runs the same source on React. The
  source is typed against React either way; in this starter Preact ships about a third of the
  client JS. The deploy step is `<pm> run deploy`, because `pnpm deploy` runs a pnpm built-in
  command instead of the script.

  New package: `create-cascivo`. `npm create cascivo@latest` runs `cascivo create` with the
  same prompts and flags. It has no logic of its own.

  `cascivo create --help` now lists `--framework`, which it did not before.

- a5c3efb: D1 behind a DataTable.

  - `@cascivo/app/db`:
    - `defineTable({ table, key, columns })` lists what may be sorted, searched and filtered.
    - `queryTable(db, table, query, parseRow)` turns `DataTable`'s server-mode `TableQuery`
      into SQL, with identifiers from the definition and every value bound, and returns
      `{ rows, total }`. A query outside the definition is a `TableQueryError`, which is an
      `HttpError(400)`.
    - `parseTableQuery` and `parseTablePage` check what crosses the network.
    - `queryRows` runs any statement through a parser.
    - `migrate(db, migrations)` lets the Worker apply its own schema, once per isolate, each
      migration in one transaction. A fresh deploy needs no migration step.
  - `cascivo create --framework cloudflare --example crud` scaffolds a customers table with
    server-side sorting, search, filters and paging, plus create, edit and delete. It works on
    a temporary account. `starters/cloudflare-crud` has a Deploy button. The MCP tool
    `create_app` accepts `examples: ['crud']`.

- a5c3efb: `cascivo create --framework cloudflare --example digest` emails the report page as a PDF
  every Monday at 08:00 UTC, on a Cron Trigger.

  - The Worker's `scheduled` handler renders `/report` with Browser Run (`exportPage`) and
    sends it through Email Service as an attachment.
  - Every run is recorded in D1, sent, skipped (with what is missing) or failed.
  - `/digest` lists the runs and has "Send now".
  - The digest brings the `export` example along, for its report page.
  - wrangler.jsonc now keeps every plain-text setting in one `vars` object, and one Email
    Service binding, when several examples need them.
  - The MCP tool `create_app` accepts `examples: ['digest']`.

- a5c3efb: Accounts with passwordless sign-in.

  - `@cascivo/app/auth-server`:
    - `handleAuth(db, { sendLink })` answers `/api/auth/start`, `/verify`, `/me` and `/signout`.
    - Users, one-time links and sessions live in D1, stored as SHA-256 hashes.
    - A link works once, for 15 minutes, and opens a page, so a mail scanner cannot use it up.
    - The session is a `__Host-` cookie: HttpOnly, Secure, SameSite=Lax.
    - `requireUser` answers 401 when signed out, and 403 for a write from another site.
  - `@cascivo/app/auth`: `createAuth()` gives `user` as a signal, plus `start`, `verify` and
    `signOut`.
  - `cascivo create --framework cloudflare --auth email` scaffolds an Account page and the link
    page.
    - Every API write needs a signed-in user; reads stay public.
    - Sign-in emails are rate-limited per IP.
    - `vite dev` shows the link instead of sending it.
  - The MCP tool `create_app` accepts `auth: 'email'`.

- a5c3efb: PDF and PNG export through Browser Run.

  - `@cascivo/app/export`:
    - `handleExport(request, { launch })` serves
      `/api/export?page=/reports&format=pdf|png`. It renders a page of the app at its own
      origin, and refuses other origins and `/api/` paths.
    - `exportPage` returns the file directly, for a Cron Trigger or a Workflow.
    - `isExporting()` lets the app drop its shell in the export.
    - `exportUrl()` builds the download link.
    - `@cloudflare/puppeteer`'s `Browser` fits the structural types.
  - `@cascivo/email`: `sendEmail` takes `attachments`. An attachment's filename and type are
    checked for CR/LF like any header.
  - `cascivo create --framework cloudflare --example export` scaffolds a report page with PDF
    and PNG downloads. The MCP tool `create_app` accepts `examples: ['export']`.

- a5c3efb: Generative UI on Cloudflare's Agents SDK.

  - `@cascivo/render/validate` exports `validateView` with no React and no components, so a
    Worker or any other server can check a model's view before it reaches a browser. It also
    rejects inherited object keys such as `toString` as component names, which the old
    `in componentMap` check let through.
  - `cascivo create --framework cloudflare --example agent` scaffolds an `/assistant` page:
    - An `AIChatAgent` Durable Object on Workers AI calls a `show_view` tool.
    - The Worker validates every view against the component manifests and returns errors to
      the model, which fixes them.
    - The page renders the result with `<CascivoView>`.
    - `vite dev` answers from a scripted model, so it runs offline and without an account.
    - The example runs on React, because the Agents SDK's hooks call React 19's `use()`, which
      Preact does not implement. `--runtime preact` with it is refused.
  - Fresh `--framework cloudflare` apps now pass their own `lint` and `format:check`:
    - An empty `Env` no longer trips `no-empty-object-type`.
    - `tsconfig.json`, `wrangler.jsonc` and the generated sources are formatted as Prettier
      prints them.
    - `tsconfig.json` is also fixed for `react-vite` apps.
  - The MCP tool `create_app` accepts `examples: ['agent']`.

- a5c3efb: Who may call the Worker: `@cascivo/app/guard`.

  - `requireAccess(request, { teamDomain, audience })` verifies the JWT Cloudflare Access signs:
    the RS256 signature against the team's published keys, the issuer, the audience and the
    expiry. It refuses a request that reached the Worker around Access with a 403, and every
    request with a 500 until the team domain and audience are set.
  - `verifyTurnstile(token, { secret })` checks a Turnstile token with siteverify (403 on
    failure). `mountTurnstile` from `@cascivo/app/turnstile` renders the widget.
  - `rateLimit(limiter, key)` counts a call against the Rate Limiting binding (429 past the
    limit). `clientIp` and `guardResponse` help at the top of `fetch`.
  - `cascivo create --framework cloudflare --auth access` makes the Worker refuse every request
    Access did not let through. `vite dev` skips the check. The MCP tool `create_app` accepts
    `auth: 'access'`.
  - `--example files` and `--example export` now rate-limit starting an upload or an export:
    20 a minute per IP.

- a5c3efb: Live dashboards fed by Queues.

  - `@cascivo/app/live`: `defineLive({ metrics, window, bucket })` declares the metrics and how
    much per-second history to keep. `watchLive(live, url)` gives the window as a signal for
    the charts, sliding every second with or without events.
  - `@cascivo/app/live-server`: `LiveRoom` is a `SyncRoom` Durable Object that keeps
    per-bucket totals. `recordLive` adds a Queue batch into it, drops malformed events, and
    throws so the Queue retries when the room cannot be reached.
  - `SyncRoom` gains `read`, `write` and `paths` for subclasses. `roomResponse` now strips
    every `x-cascivo-room-*` header a caller sends, not only the two it knew about.
  - `cascivo create --framework cloudflare --example live` scaffolds an `/ops` dashboard:
    - `POST /api/events` sends events to a Queue.
    - The Worker's `queue` handler records them.
    - Every open copy of the page updates each second.
    - The MCP tool `create_app` accepts `examples: ['live']`.

- a5c3efb: Local-first rooms.

  - `connectRoom(url, { storage })` saves the room on the device after every change: its last
    state and every write the room has not confirmed.
    - On start the room renders from storage before the socket opens. Once it connects, the
      room's state replaces the saved copy.
    - Writes made offline survive a reload or a closed tab, and go out on the next connection.
    - The saved copy is parsed on load; another version or a corrupted copy is dropped.
  - `room.unsynced` counts writes still waiting for the room.
  - A write over the room's size limit now throws on the client, instead of being rejected by
    the room after it was queued.
  - `SyncRoom.onWrite({ room, path, value })` is a hook for mirroring writes elsewhere, such as
    D1. It runs after the write is stored and sent, and a throw never reaches the clients.
  - `cascivo create --framework cloudflare --example notes` scaffolds a notes page that keeps
    working when the connection drops. The MCP tool `create_app` accepts `examples: ['notes']`.

- a5c3efb: Multiplayer signals on Durable Objects.

  - `@cascivo/app/sync` adds `connectRoom(url)`:
    - `room.signal(path, initial, parse)` and `room.map(prefix, parse)` are signals shared by
      everyone in a room.
    - `room.presence` and `setPresence` share cursors and similar per-person state.
    - `room.status` reports the connection, which reconnects on its own.
    - A value is last-writer-wins per path, in the order the room receives writes. Your own
      writes show as pending until the room confirms them.
  - `@cascivo/app/sync-server` adds `SyncRoom`, a Durable Object that uses WebSocket
    hibernation and validates every message, and `roomResponse`, which routes a request to it.
  - `cascivo create --framework cloudflare --example board` scaffolds a shared board with
    draggable notes and live cursors. It runs on a temporary account, so you can share it
    with no Cloudflare sign-up.
  - The MCP tool `create_app` takes `examples`.

- a5c3efb: `cascivo create --framework cloudflare --example publish` turns views into pages with no
  deploy step: `/publish` edits a view with a live preview and publishes it to `/p/<slug>`.

  - Each page is checked with `validateView` before the Worker stores it in D1, and again by
    `<CascivoView>` before it renders.
  - A view only arranges the app's own components, so a published page runs no code of its
    author's and needs no sandbox.
  - Publishing is limited to 20 pages a minute per IP; reading is not limited. Files and
    export now share this limiter.
  - It works on a temporary account.
  - The MCP tool `create_app` accepts `examples: ['publish']`.

  The spike behind it is written up in `docs/plans/platform-spike-research.md`. It covers what
  Worker Loaders do and do not enforce locally, and why Workers for Platforms is not needed
  for publishing views.

- a5c3efb: Published pages render on the server.

  - In a `cascivo create --example publish` app, the Worker answers `/p/<slug>` with the app's
    index.html carrying the page:
    - A title, a description and Open Graph tags, so a shared link previews properly.
    - The rendered page in a `<noscript>`, styled by the same stylesheets. The Worker finds them
      in the build manifest, for readers without JavaScript.
    - An unknown slug still gets the app, which says so.
  - With the export example too, `og:image` is a 1200 × 630 preview. Browser Run renders it once
    and D1 keeps it.
  - `exportPage` takes `fullPage: false`, to capture only the viewport: a fixed-size image.

- a5c3efb: `cascivo create --framework cloudflare --example search` finds help articles by meaning.

  - Each article, seeded into D1, is embedded with Workers AI (`@cf/baai/bge-base-en-v1.5`) into
    a Vectorize index. "Index articles" does it, and it is rate-limited.
  - A question is embedded the same way and matched against the index.
  - Neither Workers AI nor Vectorize runs locally, so `vite dev` searches by keyword with SQLite
    full-text search, and the page says so. User input is quoted, so it never reaches the
    full-text query syntax.
  - The model's reply is checked before use.
  - The Workers AI binding no longer implies the Agents SDK wiring (`/agents/*`,
    `nodejs_compat`).
  - The MCP tool `create_app` accepts `examples: ['search']`.

- a5c3efb: Share a running preview without a Cloudflare account.

  - `cascivo create --framework cloudflare` adds a `deploy:preview` script. It builds the app,
    then runs `wrangler deploy --temporary`, which prints a public `workers.dev` URL and a
    claim URL. The deployment is deleted after 60 minutes unless you claim it.
  - The `react-vite` and `astro` scaffolds' READMEs explain how to share a static build. Drop
    `dist/` onto Cloudflare Drop, or run `wrangler deploy --temporary --assets dist`.
  - MCP:
    - `create_app` takes `framework` (`react-vite`, `astro` or `cloudflare`) and `runtime`.
    - The new `deploy_preview` tool runs `deploy:preview` and returns the live URL and claim URL.
  - New skill: `cascivo-share-preview`.

- a5c3efb: Uploads into R2, with progress.

  - `@cascivo/app/uploads`:
    - `defineUploads({ path, maxBytes, types })` is one policy shared by the page and the
      Worker. It refuses SVG and HTML, which would run script from your origin.
    - `startUpload(policy, file)` checks the file, then uploads it with `progress`, `status`
      and `result` signals. Files above 16 MiB go up in parts.
  - `@cascivo/app/uploads-server`:
    - `handleUploads(policy, env.FILES, { images })` stores uploads under keys the Worker
      chooses, enforces the policy, and serves files back with `nosniff` and a sandboxing CSP.
      `?w=` returns a WebP preview through Cloudflare Images.
    - `listUploads(bucket)` lists stored files.
    - R2's and Images' bindings fit the structural types, with no Cloudflare type dependency.
  - `cascivo create --framework cloudflare --example files` scaffolds an upload page on
    `FileUploader`, with previews. The MCP tool `create_app` accepts `examples: ['files']`.

- a5c3efb: Usage analytics on Workers Analytics Engine.

  - `@cascivo/app/analytics`:
    - `defineMetrics({ dataset, blobs, doubles, index })` names Analytics Engine's positional
      columns once.
    - `metrics.write(env.USAGE, { … })` writes by name. Missing values are filled, and each
      blob is cut to Analytics Engine's limits.
    - `metrics.sql()` writes queries against names.
  - `queryAnalytics(credentials, sql, parseRow)` runs a query over the SQL API and parses
    each row. `numberField` and `stringField` accept Analytics Engine's JSON forms.
  - `cascivo create --framework cloudflare --example usage` records every API request and
    charts the last 24 hours: requests per hour, the busiest routes, errors and latency.
    Reading needs `CF_ACCOUNT_ID` and `CF_API_TOKEN` secrets; until they exist, the page says
    what to set. The MCP tool `create_app` accepts `examples: ['usage']`.

- a5c3efb: `cascivo create --framework cloudflare --example voice` scaffolds a `/voice` page: a voice
  assistant on the Agents SDK's voice pipeline (`withVoice` from `agents/voice`).

  - The Worker runs Workers AI speech to text (Flux, which also detects the end of a turn), a
    text model and text to speech, in one Durable Object per conversation.
  - The page drives `VoiceClient` from `agents/voice/client`, which has no React dependency, so
    the example runs on Preact, the default runtime.
  - Typed messages work too. A reload shows the conversation so far.
  - `vite dev` runs the whole call offline with labelled stand-ins, because Workers AI has no
    local mode. `VITE_REAL_AI=1` uses the real models.
  - When the model cannot be reached, the assistant says so aloud instead of staying silent.
  - The MCP tool `create_app` accepts `examples: ['voice']`.

- a5c3efb: Verified inbound webhooks.

  - `verifyWebhook(request, { scheme, secret })` in `@cascivo/app/guard` checks a signature over
    the raw body and returns `{ body, id }`; anything else is a 401.
    - Schemes: GitHub (`X-Hub-Signature-256`), Stripe (`Stripe-Signature`, with a timestamp
      window against replays) and Standard Webhooks (`whsec_` secrets, rotation, a timestamp
      window).
    - Signatures are compared by WebCrypto's HMAC verify, in constant time.
  - `cascivo create --framework cloudflare --example webhooks` scaffolds a `/webhooks` page:
    - GitHub deliveries are verified, stored once each in D1 by delivery id, and pushed live.
    - A "Send a test delivery" button runs a signed sample through the same path.
    - With `--auth email`, webhooks are exempt from the sign-in rule and checked by signature.
  - Fix: the scaffold's `/api/rooms/:name` route opened any room read-write, including the rooms
    only the server writes. A browser could forge an import job's progress. It now refuses those
    names, and it is emitted only with a room clients may write (board, notes).
  - The MCP tool `create_app` accepts `examples: ['webhooks']`.

### Patch Changes

- b2a3d94: `cascivo audit --ai` now signs its summary lines as `cascivo` — "cascivo audit --ai: no
  findings." and "cascivo audit --ai --fix: rewrote N literals to tokens." — instead of the
  project's old name.

## 1.3.0

### Minor Changes

- 265e976: `create` gains `--framework astro`, alongside the default `react-vite`.

  The Astro scaffold is shaped around what Astro is for rather than transliterating the SPA:
  pages are real file routes (no client router to add later), page content is cascivo
  components rendered with no client directive at all — server HTML, zero JS — and the only
  island is the app shell, which needs JS for its mobile nav drawer.

  It also bakes in `vite.resolve.noExternal: [/^@cascivo\//]`, which is the least
  discoverable and most important line in the project: without it Vite externalizes
  `@cascivo/react` in the server build, its module graph is never walked, and Astro — which
  collects a page's CSS from that graph — emits none, so SSR'd islands render unstyled with
  nothing warning. It must be `resolve.noExternal`, not `ssr.noExternal`, which Astro's
  prerender environment does not read.

  The cascade layer order ships as `src/styles/layers.css`, imported before the theme so a
  `vendor` layer cannot end up outranking cascivo.

### Patch Changes

- 265e976: Internal: `pnpm framework:check` builds `cascivo create` output from packed tarballs.

  The Astro CSS fix was verified only against a `workspace:*` example app, which Vite never
  externalizes — so it passed while a real npm install still rendered unstyled. This canary
  packs the tarballs, runs the real scaffolder for each framework, installs outside the
  monorepo, builds, and asserts the emitted HTML's cascivo classes have rules. Each arm also
  breaks its own wiring on purpose and requires the check to fail.

  No user-facing change; it guards the config `create --framework astro` emits.

## 1.2.1

### Patch Changes

- a076a68: Editor: line numbers, the current-line highlight and the left gutter all survive a soft wrap

  Reported from an adopter running `CodeEditor` with `wrap` over markdown, and reproduced in
  Chromium against the shipped CSS: with soft wrap on, a single long line broke the whole left
  edge of the editor.

  - **Line numbers drifted one row per wrap.** The gutter was a separate column whose rows were
    one line box each, while the code column's rows grew with the text. A line that wrapped to two
    visual rows put `6` next to the continuation of line 5, and the last line got no number at all.
    The number and its line are now adjacent cells of **one CSS grid row**, so the row grows once
    and both grow with it — there is nothing left to keep in sync.
  - **The current-line highlight lit only the first visual row** of a wrapped line: it was
    positioned by `caretLine * 1lh` and was `1lh` tall. Under wrap it is now placed on the caret's
    grid row and takes that row's height, so it covers every visual row of the line. Not wrapping,
    where rows are uniform and large documents window to a slice, keeps the arithmetic.
  - **The gap between the border and the code could collapse to nothing.** It was padding on the
    gutter and on the highlight/edit layers, and a host reset — Tailwind Preflight's
    `* { padding: 0 }` is the one that hit — outranks `@layer cascivo.component`. The gutter's
    width is now a grid track, the gap after it a `column-gap`, and the textarea's alignment an
    `inset-inline-start`. A `padding: 0` reset can collapse none of the three, so the editing
    surface also cannot drift off the layer it is overlaid on.

  Two new override points come with it, both documented on `CodeEditor` and `Highlight`:
  `--cascivo-editor-gutter-width` (default: as wide as the widest line number) and
  `--cascivo-editor-gutter-gap`. Line numbers stay `aria-hidden` and unselectable, so they are
  neither announced nor copied with the code, and they now stay visible in forced-colors mode,
  where the highlight layer used to be hidden wholesale.

## 1.2.0

### Minor Changes

- fc01c42: Email: a publishable preview, responsive layout primitives, and `cascivo email lint`

  Reported by the weeklyfoo newsletter after migrating four templates.

  - **`@cascivo/email-preview` is published, with a bin.** `npx @cascivo/email-preview ./emails`
    serves a directory of templates — default export rendered, optional `subject` and
    `previewProps` named exports, hot reload through Vite. The recipe used to document
    `pnpm --filter @cascivo/email-preview dev`, which is a workspace filter and worked only
    inside this monorepo; everyone else got "No projects matched the filters" and wrote their
    own preview server. The package moves from `apps/` to `packages/` so it reaches the drift
    feed and the packaging gates like every other published package.
  - **`Container` is responsive by default** and **`Column` takes `stack`.** A 600px table
    will not lay out below its contents' min-content width, so `max-width: 100%` never
    prevented the sideways scroll every mobile reader was getting. Measured at 320px: 280px of
    overflow before, none after. Both halves are needed — a fluid container does nothing for a
    `Row` until its columns stack, which is why `stack` exists rather than being implied.
  - **`className` on the layout primitives, and a `Style` primitive.** A media query needs
    something to select and somewhere to live; `Style` blocks are hoisted into `<head>` and
    deduplicated. This replaces the `[style*='--flag']` attribute-selector workaround an
    adopter had to invent, which is worse supported than a plain class.
  - **`Button` no longer defaults `align` to `'left'`.** A button is its own table carrying its
    own `align`, so that default beat the `align` of any `Column` around it and
    `<Column align="right"><Button/></Column>` rendered hard left. With no attribute emitted it
    follows the cell, verified in a browser.
  - **`cascivo email lint <file...>`** runs the conformance check on rendered HTML, fetching
    and caching the Can I email matrix so every adopter stops writing the same twelve lines.
    Reads stdin with `-`, takes a local matrix with `--data`, exits non-zero only on a blocked
    finding.
  - A Playwright suite now asserts no shipped template scrolls sideways at 320/360/390/414,
    with a negative control proving the rule is what prevents it. Nothing caught this class of
    bug before: the conformance lint reads CSS feature support, not layout.
  - `@cascivo/docs` and `@cascivo/docspack` carry the rewritten email recipe — the preview
    command that now works outside this repo, the responsive rules, and `simulate()`, which
    was exported and useful but documented nowhere outside the `.d.ts`.

## 1.1.0

### Minor Changes

- 00c1a9e: Enforce the styling contract: a `--cascivo-*` token or `data-cascivo-*` hook that does not
  exist is now reported instead of silently doing nothing.

  CSS drops an unknown custom property without a word, and a selector that matches nothing is
  not an error either — so a misspelled token had no diagnostic anywhere in the toolchain. It
  found `--cascivo-button-bg`, taught as the worked example of the override ladder's first rung
  in four guides and defined by no stylesheet in the repo.

  - **`@cascivo/eslint-plugin`** adds `cascivo/token-values`, which reports an unknown
    `--cascivo-*` custom property in a JSX `style` prop (through the `as CSSProperties` cast
    React forces) and names the token that exists, including when the words are in the wrong
    order (`--cascivo-text-color` → `--cascivo-color-text`).
  - **`@cascivo/eslint-config`** enables it at `warn` as `cascivoTokenValues`.
  - **`@cascivo/tokens`** publishes `./style-contract` and `./style-contract.json`:
    `CascivoComponentToken`, `CascivoAnyToken`, `CascivoStyleHook`, and `CascivoTokenStyle` for
    `satisfies`-checking an inline style before the cast erases the name.
  - **`cascivo`** adds the `unknown-token` and `unknown-style-hook` audit rules at error level,
    covering CSS files as well as TSX.

  All four read one generated name set, so they cannot disagree with each other or with the
  shipped CSS.

  **Button gains the per-variant background tokens the docs had been promising.**
  `--cascivo-button-{primary,secondary,ghost,destructive}-bg`, plus `-bg-hover` for each and
  `-bg-active` for primary, each falling back to the semantic default it replaced — so nothing
  changes until you set one. This is the rung-1 lever for restyling one button family without
  moving `--cascivo-color-primary` under every other primary surface in the subtree. The
  foreground deliberately stays on the semantic tier: a background light enough to need dark
  text still needs `--cascivo-color-primary-fg` set alongside it.

### Patch Changes

- a8292df: Act on the 2026-08-31 deploy-console experience report — a collapsible rail that
  was broken end to end, plus fourteen smaller API and docs fixes.

  **The rail.** `AppShell` and `SideNav` fought over the nav column and `AppShell`
  won. `AppShell` pinned its inner wrapper to `--cascivo-shell-aside-inline-size` and
  stretched the nav back out with `flex: 1 1 auto`, so collapsing to the rail shrank
  the items to icons and left the column at its full width — measured 288px → 288px.
  `AppShellProps`' own docblock promised the two "compose on different axes and never
  fight". The column now follows the nav's `data-state` via `:has()`, full-hide still
  takes precedence over the rail width, and the composition is asserted in a real
  browser by `computed:check`.

  Two defects rode on top of it. Controlling `SideNav.collapsed` — the only workaround
  while the rail was broken — emitted `Cannot update a component while rendering a
different component` on every collapse, with signals or with `useState`, because the
  prop was mirrored into a signal during render. The rail state is read only during
  render, so it now reads the prop directly and the write is gone. And group headings
  kept painting on the 4rem rail, clipped mid-word; they are now hidden there (still
  in the a11y tree) and legible again on hover-expand.

  `SideNav.header` and `SideNav.footer` accept `({ collapsed }) => node`, so a team
  switcher or a "New project" button can shrink to a rail icon — the thing that forced
  the controlled-collapse workaround in the first place.

  **Diagnosability.** The published bundles keep function and class names, so React
  names cascivo components in its warnings instead of `x`. 88.5 KB → 90.5 KB gzip
  across the whole react tree.

  **Linting.** `@cascivo/eslint-config` now ships an oxlint fragment at
  `@cascivo/eslint-config/oxlintrc.json`. `pnpm create vite --template react-ts`
  scaffolds oxlint, not ESLint, and it reports the mandatory `signal.value = next`
  idiom as `react(immutability)` — the documented remedy was ESLint-only and did not
  apply to the most common way to start a project.

  **API.**

  - `FlexItem` (`size`, `basis`, `truncate`) — the counterpart to `GridItem`. Every raw
    `style={}` escape in the reported app was a missing flex item prop.
  - `DataListItem` is a component. The pair shape is now `DataListEntry`;
    `DataListItem` stays as a deprecated type alias so existing annotations compile.
  - `LogLine.timestamp` renders in its own dimmed, column-aligned gutter, excluded from
    the built-in search and from the copy button. Formatting a clock into `text` made
    `08:59` match every line.
  - `SegmentedControl` accepts `ariaLabel` / `label`, like the rest of the catalog.
  - `AreaChart`/`LineChart` thread the `x` accessor's return type into `format`, so a
    `Date` series gets `format: (value: Date) => string` with no `instanceof` guard.
  - `@cascivo/icons` exports the familiar names from other sets — `Rocket`,
    `LayoutDashboard`, `MagnifyingGlass`, `Gear`, `Bolt` and ~35 more — as real
    exports, minus the five that would collide with a component, chart or icon.
  - `cascivo init` / `cascivo add` pin exact versions, in each package manager's own
    spelling of the flag.

  **Docs.** `Search.ariaLabel` no longer claims `label` is visible (on `Search` both
  names are invisible; they differ in mechanism). Every framed chart documents that
  `height` tracks its container. `@cascivo/react`'s `.d.ts` carries `@cascivo/core`'s
  docblocks for the 56 names it re-exports, so it stays grep-complete on the path where
  `node_modules/@cascivo/core` does not exist. The react↔icons collision list is
  generated into `RECIPE-DASHBOARD.md` and enforced. Getting-started opens with the
  docspack index rather than a 2,000-line linear read.

## 1.0.1

### Patch Changes

- 2050fe5: The four packages that build with `vp pack` are minified too. These were not merely
  whitespace-heavy like the rest — they were never minified at all, shipping full identifiers
  and every comment, so they had the most to give:

  ```
  cascivo              36.0 → 25.0 KB gzip   (-31%)
  @cascivo/mcp         19.3 → 13.7           (-29%)
  @cascivo/registry     6.5 →  4.1           (-37%)
  @cascivo/vite-plugin  1.8 →  0.6           (-64%)
  ```

  That is 20.2 KB more, and 49 KB gzip off the published surface across the whole sweep.

  `vp pack` ignores `rollupOptions`, so these take the `--minify` flag in their build script
  rather than the shared rolldown option the other packages use. `scripts/build/minify.ts`
  documents both halves — a package that moves between the two build paths loses this silently
  otherwise.

  None of the four is browser payload, so this is install size rather than runtime cost. The
  reason to do it anyway is that the debuggability argument for leaving them readable does not
  hold: all four already publish sourcemaps with `sourcesContent` embedded, so a stack trace
  out of the minified CLI still resolves to the original TypeScript.

  Exercised after the change, not just built: `cascivo --help`, the MCP server answering
  `initialize` and `tools/list` over stdio (23 tools), both packages keeping their shebang and
  executable bit, and the `cold-adopter`, `npm-bootstrap`, `deps:smoke`, `scaffold-contract`
  and `pack:check` gates that run the packed CLI for real.

- Updated dependencies [2050fe5]
  - @cascivo/registry@0.2.10

## 1.0.0

### Major Changes

- f1c8292: Join the `1.x` line.

  These four carry **no breaking change**. The major is the version-alignment decision recorded
  in [`docs/UPGRADING.md`](../docs/UPGRADING.md#which-packages-are-covered): the packages an
  application depends on at runtime move to `1.x` together, so `@cascivo/*` reads as one system
  in a lockfile instead of the `0.0.4`–`0.18.0` spread an adopter called out in the 2026-07 pair
  report ("everything is pre-1.0 and versions don't align").

  The lockstep family — `core`, `react`, `charts`, `editor`, `flow`, `i18n`, `storage`, `ai` —
  reaches `1.0.0` through the changeset that removes the deprecated surfaces, and the
  `fixed` group in `.changeset/config.json` keeps them on one version.

  Tooling packages stay on `0.x` and say so: `@cascivo/mcp`, `@cascivo/registry`,
  `@cascivo/docs`, `@cascivo/docspack`, `@cascivo/eslint-config`, `@cascivo/eslint-plugin`,
  `@cascivo/vite-plugin` and `@cascivo/platform`. `@cascivo/platform` in particular is an early
  experiment in platform-idiomatic geometry and motion; a 1.0 promise would be wrong for it.

  Upgrading from the last `0.x` of any of these four is a no-op beyond the version number.

### Minor Changes

- 82423c6: One accessible-name spelling that always works, plus foreign component names that resolve.

  `ariaLabel` and `label` are now two spellings of one idea: every component that takes an
  invisible accessible name takes both, enforced by a new guard rather than documented and
  hoped for. `<OverflowMenu label=…>`, `<SideNav label=…>`, `<Switcher ariaLabel=…>` and
  `<CommandMenu ariaLabel=…>` all compile. `Fab` joins `IconButton` in typing its required
  name as an XOR of the two.

  `DataTable` gains `ariaLabel`, so a table without a visible `title` can be named at all; it
  dev-warns when it has neither. `Field` accepts `hint` as an alias of `description` — the name
  the eight form controls already use for the same text — and warns when a Field and its child
  control both supply it.

  `packages/components/aliases.json` maps the names peer systems use onto cascivo components:
  `cascivo add switch` installs `toggle` and says so, the MCP `get_component("Dialog")` returns
  `modal`, `llms.txt` lists the mappings, and `import { Switch } from '@cascivo/react'`
  compiles.

  `PropMeta` gains `nameVisibility`, which every `label`/`ariaLabel` prop must declare — the
  generated prop tables derive "Rendered on screen." / "Not rendered — screen readers only."
  from it, so a description can no longer contradict the behaviour.

### Patch Changes

- 5c89efa: Four silent-output defects fixed, and the guards that let them ship.

  **`Dropdown` separators no longer eat the item.** `{ label, value, separator: true }` renders
  only a rule — the label, value and icon are discarded, with no type error and no warning. An
  adopter lost a "Log out" entry to it and found out only because a smoke test counted rows.
  There is now a `{ kind: 'separator' }` union member that cannot carry data. The legacy flag
  renders exactly as before (no silent behaviour change on a minor) and dev-warns when it is
  combined with a non-empty label, which is the one unambiguous case.

  **`CalendarHeatmap` no longer crops its own grid.** Cell size came from the container width
  while height was a constant that never consulted it, so 119 days in a 1054px card drew 434px
  of grid inside a 160px viewBox and cut off rows 3–7 — output that reads as "this heatmap has
  three rows of data". Cells are clamped to the height budget, which changes the rendering _if
  and only if_ it was already clipping: a year-length range is untouched. New `maxCellSize` caps
  cells further and is opt-in with no default, because a fixed default would have shrunk ranges
  that render correctly today.

  **`Field` now names the control it wraps.** `TagsInput` hardcoded `aria-label="Tags"` on its
  inner input, and `aria-label` outranks a `<label for>` association — so `<Field
label="Production domains">` produced a control named "Tags" with its hint never announced, a
  WCAG 1.3.1/4.1.2 failure in the composition the guides prescribe. `Field` now also passes
  `aria-labelledby` pointing at its own `<Label>`, so a control drops its built-in fallback name
  only when something really is naming it, and a standalone control keeps its name. A new guard
  sweeps every form control through a `Field` and found four more with the same defect:
  `Search` (built-in label concatenated with the Field's), `Combobox` and `DatePicker` (own
  hint/error ids replaced the Field's instead of merging), `ColorPicker` and `Editable` (never
  took the wiring at all — `Editable` put it on a wrapper `div`, not the focusable element).

  **`DataTable` measures its own overflow** and dev-warns with the real `scrollWidth` /
  `clientWidth` and the sized columns to change. The sizing arithmetic depends on a container
  width the adopter cannot see, so a paragraph of rules of thumb could never be enough; three
  passes were reported. In production, where the warning is stripped, pure-CSS scrolling shadows
  mark the cut edge.

  **Line/AreaChart warn on epoch-millisecond x values.** `x` is typed `number | Date` and the
  scale is picked from the runtime type, so returning `Date.now()`-shaped numbers labels the axis
  `1,787,250,000,000`. The warning names the `Date` fix. The scale is deliberately _not_ inferred
  from magnitude: that would break genuinely numeric series with no opt-out, trading a visible
  wrong output for an invisible one.

  **One name, one meaning.** The 14 form controls with a visible `label` now also declare
  `ariaLabel`, so the invisible name is discoverable beside the visible one instead of arriving
  only through an undocumented spread `aria-label`. `Toggle.label` was already documented as
  visible on every surface — source TSDoc, manifest, `registry.json`, `llms.txt`, the site props
  table — and an adopter still got the text twice, because a doc only reaches someone who
  suspects they need it. `Filter` accepts `multiple` alongside `multi`, and `Steps` accepts
  `items` alongside `steps`: you cannot read the doc comment of a prop you do not know exists.

  **`ChartText` replaces `Text` in `@cascivo/charts`** — the last cross-package name collision,
  and the one whose wrong resolution was silent (the SVG primitive renders where a paragraph was
  meant). `Text` remains as a deprecated alias until 1.0.

  **The published `.d.ts` is greppable.** Import and export specifier lists are one name per
  line: the longest line drops from 7190 to 259 characters, `grep ThemeProviderProps` finds it
  (it previously matched nothing despite the name being present), and a component-name grep no
  longer dumps a 7.2 kB export list. `llms.txt`'s "self-contained" claim is corrected to state
  what is actually true — the vocabulary types come from `@cascivo/react/types`, because
  inlining them makes the dts bundler alias every prop to `ToneInput$1`.

  **Quick-starts recommend `@cascivo/themes/light-dark.css`.** They recommended `all.css` while
  describing it as "light & dark", which had been wrong since 0.14.0 — it is all twelve themes —
  so every new adopter was handed roughly twice the CSS they needed.

  `Step`, `ActionSheetAction`, `DateRangePreset`, `ProgressStep` and `SideNavGroup` gain `id`
  and are keyed on it, so reordering or inserting entries no longer re-uses the wrong DOM node.

- a0bb1cf: Release every published package.

  This changeset names all twenty published packages so the next release cuts a version for each
  of them, including the four that no other pending changeset touches (`@cascivo/docs`,
  `@cascivo/docspack`, `@cascivo/eslint-plugin`, `@cascivo/vite-plugin`).

  The bump is `patch` everywhere; where another pending changeset asks for a `minor` or `major`,
  that higher bump still wins.

- f1c8292: Validate registry payloads at the network boundary, and refuse writes outside the project.

  `cascivo add` fetched a registry item and reached it with a bare `as RegistryItem`.
  Nothing between the socket and `writeFileSafe` checked a single field, and two of
  those unchecked fields decide where files land on disk:

  - **`files[].target`** is resolved with `resolve(cwd, target)` for template items.
    `resolve` walks out of the project without complaint, so a registry returning
    `{ "type": "template", "files": [{ "target": "../../.zshrc" }] }` wrote an
    arbitrary file on the machine running `cascivo add`. An absolute target
    (`/etc/cron.d/…`) worked the same way.
  - **`name`** feeds the output directory. `..` survived the `split('/').pop()`
    that was meant to flatten it, escaping the configured components directory.

  Both are reachable from any registry an adopter has configured, including a
  third-party namespace resolved through the cascivo.com directory.

  `validateItem` already existed and was thorough, but it was only ever reached from
  the `cascivo registry validate` authoring command — never on the install path — and
  it did not inspect `files[]` at all. It now checks each file entry and rejects a
  `name` or `target` that is absolute, drive-relative, UNC, or contains a `..`
  segment. The new `parseItem(raw, source)` is the throwing form the install path
  uses, and it names the registry URL in the error.

  Defense in depth: `resolveOutputPath` and `resolveTemplateTarget` now assert the
  resolved destination is inside the directory they are supposed to write into, so a
  future call site that bypasses the parser still cannot escape.

  The other network-JSON boundaries were unchecked the same way and are now parsed
  rather than asserted: the registry directory (a non-http `registryUrl` is dropped
  instead of becoming a fetch base), the audit contract, `eject`'s registry and token
  catalog, `search`'s namespace index, and the HTTP error-body message. Malformed
  input at each now produces an error naming the source instead of a `TypeError`
  somewhere downstream.

- Updated dependencies [a0bb1cf]
- Updated dependencies [f1c8292]
  - @cascivo/registry@0.2.9

## 0.9.0

### Minor Changes

- d009502: Fixes for the 2026-08-14 adopter report (a Vercel-style dashboard on Vite +
  React Router).

  ## New: the vocabulary types are importable on the prebuilt path

  `Status.status` and `Badge.variant` are typed `ToneInput`, and every layout
  `gap` is a `SpaceStep` — but those types live in `@cascivo/core`, which is a
  _transitive_ dependency on the prebuilt path that the docs tell you not to
  install. So the first thing a typed dashboard writes had no supported import.

  ```ts
  import type { Tone } from '@cascivo/react/types'

  const DEPLOY_TONE: Record<DeployState, Tone> = {
    ready: 'success',
    error: 'danger',
  }
  ```

  `@cascivo/react/types` exports `Tone`, `ToneAlias`, `ToneInput`, `Progress`,
  `ProgressAlias`, `ProgressInput`, `SpaceStep` and `RovingOrientation`. On the
  copy-paste path keep importing from `@cascivo/core`. **Do not** add
  `@cascivo/core` to a prebuilt app to reach these — it is transitive there.

  They ship from a subpath rather than the main entry for a mechanical reason:
  component sources already import those names from core, so re-exporting them
  from `@cascivo/react` makes the dts bundler emit `ToneInput as ToneInput$1`
  and every prop switches to the aliased name.

  ## The router guide is now published

  `docs/USING-WITH-A-ROUTER.md` existed and was referenced from `Link`, `Tabs`
  and `setLinkComponent`, but was never published — so those pointers 404'd.
  It is now at <https://cascivo.com/docs/using-with-a-router.md> and in
  `npx @cascivo/docs`, along with three other guides that were also unpublished:
  `testing`, `css-layers-pitfall` and `third-party-css` (the last two cited by
  `@cascivo/react`'s own README and by `cascivo audit`).

  `setLinkComponent` gains a React Router recipe — its `to` is required, so the
  disabled-item case needs a fallback:

  ```tsx
  setLinkComponent(({ href, ...rest }: LinkComponentProps) => <Link to={href ?? '#'} {...rest} />)
  ```

  ## Components
  - `PageHeader.title` and `.description` accept `ReactNode`, not just `string`,
    so a page title can carry a status badge or a linked domain.
  - `CodeSnippet` accepts children as an alias for `code`
    (`<CodeSnippet>npm i foo</CodeSnippet>`). It stays a string — the content is
    tokenized for highlighting and handed to the clipboard.
  - `BreadcrumbItem` and `DockItem` gain the `id` escape hatch the other
    link-shaped item types already had. `Dock` previously keyed on the array
    index.
  - `Sparkline`'s documented default was 80 while the code applied 120; the docs
    now say 120 and that it is **fixed-width**, correcting a dashboard-recipe
    claim that it shrinks to fit.
  - `Stat` and `Kpi` now document the choice between them: `<Stat card>` matches
    `Kpi`'s chrome but **not** its layout, so pick one per app.
  - `label` visibility is now stated per component. It renders on screen for most
    components and is an invisible accessible name for a few (`Sparkline`,
    `Spinner`, `Fab`, …); nothing said which, and `<Toggle label>` duplicating a
    settings row's own heading is what the ambiguity cost.

  ## Charts

  `@cascivo/charts/styles.css` is **not** required on a bundler build — the entry
  imports its own stylesheet. It is required with no bundler, and on an SSR setup
  that externalises dependencies, where the CSS-free `node` twin loads. Several
  docs still called it unconditionally required. Also documents 13 chart and flow
  prop defaults that no generated table had ever shown.

  ## CLI
  - `cascivo create` emits the app shell as its own `src/Shell.tsx` with a
    `children` slot, so adding a router means deleting `App.tsx` and
    `src/sections/` rather than re-deriving the shell wiring.
  - The scaffold no longer imports the ~273 kB aggregate `@cascivo/react/styles.css`;
    per-component CSS auto-includes and tree-shakes on a bundler. A generated app
    now emits **39.65 kB** of entry CSS (6.90 kB gzip).
  - `create` inside an existing workspace detects the package manager from the
    surrounding lock file instead of always reporting npm under `npx`.
  - The browser tab title is title-cased rather than the raw directory name.

### Patch Changes

- 00b74e9: Run the release train so the stranded 0.17.0 reaches npm and the recovery path
  gets exercised on a real release.

  No package source changed in this PR — the fixes are the Tag visual baselines
  and `release.yml`'s new `Publish any stranded versions` step. But `release.yml`
  only triggers on pushes that touch `.changeset/**`, so without a changeset
  merging it would not start a release at all, and the step meant to unstrand
  0.17.0 would sit unverified until some unrelated changeset happened to land.

  Bumping the whole published set matches the 2026-08-11 changeset it lands
  beside: npm is behind `main` on every package, not just the ones whose source
  moved, and a partial bump would leave the rest still disagreeing.

- Updated dependencies [00b74e9]
  - @cascivo/registry@0.2.8

## 0.8.1

### Patch Changes

- 3fcf3f1: Bump every published package so the next release run publishes the whole set.

  The 0.17.0 bump landed on `main` but never reached npm: the release job's build
  died inside `changesets/action` with `Failed to spawn process: Resource
temporarily unavailable (os error 11)` — an `EAGAIN` write to that action's
  stdout pipe, not a build failure. This changeset re-cuts the whole set on top of
  the workflow fix, so every package publishes from a release that runs its build
  in a runner-owned step.

- Updated dependencies [3fcf3f1]
  - @cascivo/registry@0.2.7

## 0.8.0

### Minor Changes

- b59146f: Fixes for the 2026-08-08 adopter pair (two Vercel-style dashboards, TanStack Start and React Router).

  ## ⚠ One behaviour change to check before upgrading

  **`AppShell` now insets its content by default** (`padding` defaults to space step `6`).
  `<main>` shipped with `padding: 0` for three releases, so every adopter wrote the same wrapper
  `<div>` — the reports say so explicitly, and the CLI's own generated dashboard did it too. If
  your app has one, you will now get **double** padding. Remove your wrapper, or pass
  `padding="none"` to keep owning the inset yourself:

  ```tsx
  <AppShell padding="none" header={…}>{…}</AppShell>
  ```

  ## Correctness
  - **`DataTable` controlled selection** no longer logs "Cannot update a component while
    rendering a different component" under React 19. The documented controlled API was unusable
    without console noise, and under concurrent rendering the render-phase write was a real
    hazard, not just a warning. Eleven other components carrying the same shape are migrated.
  - **`timeScale` returns a usable number of ticks for sub-day domains.** A "last 24 hours"
    chart — the canonical dashboard panel — rendered a single date tick and ignored `xTicks`
    entirely. Separately, `TimeScale.tickFormat()` was never called by anything, so a time axis
    fell through to `toLocaleDateString()` and would have repeated the same date on every tick
    even once the ticks were right. Both fixed; `AreaChart`/`LineChart` axes now format
    sub-day ticks as times.

  ## Layout and interaction
  - **`Card` is `position: relative`.** The stretched-link pattern (`<a>` with
    `::after { inset: 0 }`, what every dashboard project grid uses) resolved its overlay against
    the viewport and swallowed every click in the app, with nothing on screen to explain why.
  - **`Checkbox`'s decoration no longer intercepts pointer events**, so
    `getByRole('checkbox').check()` works in Playwright without `{ force: true }`. This affected
    every `DataTable` row-selection test in every adopter's suite.
  - **`DataTable` zebra striping is visible.** It was painted with `--cascivo-color-bg-subtle`,
    which every theme aliases to `--cascivo-color-surface` — so striping a table on a surface
    repainted each row its own colour, in all three themes rather than only dark.
  - **An icon composed next to a label inside a `Button` gets the button's `gap`** instead of
    rendering flush against it.
  - **A `Card` inside a spanning `GridItem` fills the row height** instead of leaving a hole, and
    **`Field`s in a `Grid` row keep their inputs aligned** when one of them has a `description`.

  ## New API
  - **`AppShell.padding`** — `SpaceStep | 'none'`, default `6`. See the note above.
  - **`SwitcherLink.id`** — stable React key. Sibling entries pointing at the same `href` (three
    teams that all link to `/`, placeholder `#` links) produced duplicate-key warnings on every
    render, fixable only by distorting the data.
  - **`AreaChartSeries.type`** — `'area' | 'line'`. A dual-axis requests-vs-errors chart was not
    expressible: two opaque fills hid each other, `fill` is chart-level, and `ComboChart` is
    bar+line rather than area+line.
  - **`BadgeShape` is renamed `BadgeVariant`** (internal type, surfaced in the `.d.ts`). It typed
    the `variant` prop while reading as the type of a `shape` prop that does not exist.

  ## Documentation
  - **39 previously undocumented props and 114 missing type definitions** across `@cascivo/charts`,
    `@cascivo/flow` and `@cascivo/editor` now reach `registry.json`, `llms.txt`, the `.d.ts` and
    the docs site. Both parity guards had been resolving source through the registry's `files[]`,
    which is empty for npm-shipped packages, so 37 entries had never been checked. `AreaChart.format`
    was the visible casualty — real, documented in TSDoc, invisible to every generated surface,
    and the fix for the tick bug above.
  - **A published prop-name vocabulary** (`items` vs `rows`, `variant` vs `shape`, `kind` as the
    discriminated-union tag, and the numeric `gap={4}`) in `AI-RULES.md`, `llms.txt` and
    `CLAUDE.md`. Nine wrong prop-name guesses in one small dashboard was the largest single
    friction reported.
  - Router active-item **prefix matching**, `Card padding="none"` semantics, `DataTable` density
    and column sizing, `Button`'s inner-`<span>` DOM shape, checkbox testing, and the
    sparkline/code-splitting trade-off are documented on every surface that should carry them.

  ## CLI
  - **`cascivo create` scaffolds a project whose `lint` actually inspects TypeScript.** It
    previously exited 0 having checked **zero files**: the flat config registered no TS parser and
    no `files` pattern, so ESLint 9 skipped every `.ts`/`.tsx`.
  - The scaffold now ships Prettier, and its generated pages no longer use the inline styles its
    own `AGENTS.md` forbids — they use `Flex` with a numeric `gap`, modelling the space-scale
    convention instead of contradicting it.

## 0.7.2

### Patch Changes

- 66b251d: Bump every published package so the next release run publishes the whole set.
  Packages that carried no substantive change of their own have fallen behind the
  rest of the workspace; this gives each of them a real new version so the
  published set stays in lockstep.
- Updated dependencies [66b251d]
  - @cascivo/registry@0.2.6

## 0.7.1

### Patch Changes

- 97da94e: Repair the two CI gates failing on `main`, and refresh the generated registry artifacts.

  No package's runtime code changes here — every bump in this release is version-only.

  **`drift`** — `clientJs` reached the component manifests, but the 103 generated
  per-component files under `apps/site/public/r/` came from a branch cut before it, so merging
  the two left every one of them a field short. Regenerated; no other artifact moved.

  **`verify`** — `isolated:check`, the canary that type-checks packed tarballs in a strict,
  non-hoisted consumer workspace, was dying in `pnpm install` rather than in the type check it
  exists to run:

  ```
  ERR_PNPM_NO_MATCHING_VERSION  No matching version found for
  @cascivo/core@^0.15.0 while fetching it from https://registry.npmjs.org/
  ```

  `pnpm pack` rewrites `workspace:^` to `^<version>`, so the packed `@cascivo/react` asked the
  registry for a version that does not exist until release day — the fixture broke on every
  version bump that landed ahead of a publish, which is exactly what happened. Every
  inter-cascivo edge is now pinned to the tarball built from the commit under test, via
  `overrides` in the fixture's `pnpm-workspace.yaml`. The location matters: pnpm 10+ no longer
  reads the `pnpm` field from `package.json` and only warns about it, so the `pnpm.overrides`
  spelling silently does nothing.

  That also closes a quieter hole. Even when the versions did resolve, the fixture type-checked
  the freshly-built `@cascivo/react` against the last **published** `@cascivo/core` rather than
  the one just built — a mix, not the build under test.

  A new guard fails the fixture if any `@cascivo/*` dependency falls outside its `PACKAGES`
  list, since such an edge would slip back to registry resolution unnoticed — the silent-skip
  failure mode a canary must never have.

- Updated dependencies [97da94e]
  - @cascivo/registry@0.2.5

## 0.7.0

### Minor Changes

- 9841d27: `doctor` now reports a duplicated `@cascivo/core`.

  `@cascivo/react` and `@cascivo/charts` each depend on `@cascivo/core`, and the family
  versions independently on 0.x. Non-overlapping ranges resolve a nested second copy — and
  because cascivo's reactivity is a module-level signal registry, two copies means two
  registries: a signal written through one is invisible to components subscribed through the
  other. Nothing errors; handlers fire and the UI does not move, which is the hardest cascivo
  symptom to diagnose. `doctor` now names it, and `doctor --ci` fails on it.

- 9841d27: Add `@cascivo/eslint-config`, and fix the scaffolder + doctor to obey cascivo's own docs.

  **New package `@cascivo/eslint-config`.** `eslint-plugin-react-hooks@7`'s
  `recommended-latest` enables `react-hooks/immutability`, which reports every
  `signal.value = next` — the idiom AI-RULES.md mandates — as
  `Error: This value cannot be modified`. A stock 2026 React app therefore lints the
  documented state idiom as an error on every piece of state the adopter wrote, and the docs
  corpus had zero hits for "immutability". Spread `...cascivo` last in `eslint.config.js`.

  **`cascivo create`** no longer writes `"latest"` for cascivo dependencies (exact pins are
  baked in at build time), no longer declares or imports `@cascivo/core` / `@cascivo/tokens`
  on the prebuilt path, now declares the `@preact/signals-react` peer its own `App.tsx`
  depends on, no longer writes a `cascivo.config.ts` into a prebuilt-path app, declares the
  `cascivo.example` layer its `AGENTS.md` tells agents to use, ships `lint`/`typecheck`
  scripts and a pre-wired `eslint.config.js`, and seeds a short brand instead of the whole
  directory name.

  **`cascivo doctor`** infers the install path from evidence (`detectInstallPath`) instead of
  treating any `cascivo.config.*` as proof of a copy-paste project. It no longer demands
  `@cascivo/core`/`@cascivo/tokens` of a prebuilt app — it now reports them as
  `[forbidden-dependency]` when present — so `doctor --ci` passes on a correctly-installed
  Path B app and the documented CI gate is usable on day one.

## 0.6.2

### Patch Changes

- 3ec6aaf: Minor fixes

## 0.6.1

### Patch Changes

- 6f318dd: Fix the 2026-07-26 adopter pair — two same-day dashboard reports on published 0.12.0.

  **The manifest's prose now reaches the shipped `.d.ts`.** Two agents built the same dashboard
  against the same version; the one who read `llms.txt` was saved by the ⚠ on `Flex`'s
  `direction` default, the one who read `@cascivo/react/dist/index.d.ts` hit it three times.
  `pnpm regen` now republishes every documented default and warning as TSDoc on the TypeScript
  member (124 components), and `tsdoc-parity` fails a PR that lets the two drift.

  **Router links have a supported styling path.** `Link` gains `asChild`, so an in-content
  router link can carry cascivo's styling without a hand-rolled copy of its CSS.
  `Button`/`IconButton`/`Item`/`Tile` set `text-decoration: none` (the UA anchor underline
  survived onto `asChild` buttons) and style `[aria-disabled='true']` like `:disabled` (an `<a>`
  can never match `:disabled`). `--cascivo-link-color` is now a declared, catalogued token.
  New guide: `docs/USING-WITH-A-ROUTER.md`.

  **`cascivo audit --ai` no longer fails correct code.** Four independent root causes: duplicate
  display names collapsing in the contract (`AppShell`, `Calendar`), `children` being looked for
  as an attribute, `required` drift the manifests were never checked for, and aliased imports
  resolving to the pre-`as` name (so a router's `<Link to>` was audited against cascivo's
  contract). A realistic router dashboard is now audited in CI and must report zero errors.

  **Charts: axis chrome and `ComboChart`.** `Axis` gains `orientation="y-right"` — a right axis
  used to draw its labels inside the plot. `rightMarginForLabels` reserves room for a right axis
  and for the final x-label's overhang (`7/26/2026` → `7/26/202`). `ComboChart` now sizes its
  margins, strides crowded category labels, ships a legend, includes the line series in its
  screen-reader table (a WCAG 2.2-AA defect), and warns on index-misaligned or wildly-mismatched
  series. Overlapping `AreaChart` fills drop opacity so the plot stops contradicting its legend.
  Every chart's `width` prop now documents that **omitting it** is the responsive mode.

  **One vocabulary for status and progress.** `Tone` (`neutral | info | success | warning |
danger`) and `Progress` (`pending | active | complete | error`) in `@cascivo/core`; `Badge`,
  `Tag`, `Status`, `Notification`, `Steps` and `Timeline` accept them plus every historical
  spelling. `Filter`/`StructuredList`/`Progress` accept `ariaLabel` alongside `aria-label`;
  `OverflowMenu` items accept `id` alongside `value`. All additive.

  **Also:** `Card padding="none"` no longer strips padding from `CardHeader`/`CardContent`;
  11 field components and the chart frame shrink correctly inside a grid/flex track; `Kpi`'s
  chrome moved from inline styles into a layered stylesheet (it was un-overridable);
  `Stat` gains `card` so it matches `Kpi`; `AppShell` extends `HTMLAttributes` so its documented
  tokens have an application point; `PieChart` gains `tooltip`; `DataTable` only uses a fixed
  layout when every column is sized, and gains `Column.minWidth`; `PageHeader` is exported.

  **Card padding no longer doubles.** A card and its `CardHeader`/`CardContent` both applied the
  padding, so a default `<Card><CardHeader>` sat its title 48px from the border. The
  subcomponents now own the inset when they are present. Found by a new computed-style canary
  that renders the shipped `dist` in headless Chromium — the class of defect (an `asChild`
  button's UA underline, a card's resolved padding) that jsdom cannot see and a stylesheet grep
  cannot prove.

## 0.6.0

### Minor Changes

- 254a1a9: Fix the reactivity contract, SSR ids, and the audit's reachability (2026-07-25 adopter report)

  **`useSignal` / `useComputed` now make your component reactive.** They were raw re-exports of
  `@preact/signals-react`, so without the Babel signals transform — which no consumer app runs
  — a component reading `signal.value` in render never re-rendered. The failure was silent:
  handlers fired, signals updated, the UI froze. `docs/HEADLESS.md` had always promised these
  subscribe for you; now they do, and the promise is machine-checked rather than prose. The
  rule that survives: `useSignals()` is still required for a signal you did **not** get from a
  cascivo hook (a module-level `signal()`, a signal passed as a prop, `currentLocale()`).

  **Every reactivity primitive is now importable from `@cascivo/react`.** The prebuilt path had
  no legal move: the reactivity contract said "use `useSignal`", the SSR guide said never depend
  on `@cascivo/core`, and `useSignal` lived only in core. `useSignal`, `useComputed`,
  `useSignalEffect`, `useSignals`, `signal`, `computed`, `effect`, `batch`,
  `useControllableSignal`, `useEffectPropSignal`, `useDisclosure`, `useMachine`, `useScope`,
  `useId`, `useMediaQuery`, `useRovingFocus`, `useTypeahead`, `useAnchorPosition`,
  `DismissableLayer`, `Presence`, `Slot`, `VisuallyHidden` and more now ship from
  `@cascivo/react`. Import the `Signal`/`ReadonlySignal` **types** from `@preact/signals-react`
  (a declared peer you already have).

  **New `useEffectPropSignal`** for a controlled prop whose signal is read only inside
  `useSignalEffect`. Preact runs effects synchronously on write, so the previously documented
  `s.value = prop` idiom executed effect bodies inside React's render phase — `showModal()`,
  listener registration against a pre-commit ref, parent `setState` calls. Fourteen sites across
  `Modal`, `Sheet`, `Dropdown`, `AlertDialog`, `CommandMenu`, `HeaderPanel`, `Checkbox`,
  `Presence`, `useDraggable`, `useInfiniteScroll`, `useResizeObserver` and flow are migrated.
  `useControllableSignal` keeps its synchronous mirror, which is correct for a signal read in
  render.

  Behavioral note: effect work driven by a controlled prop now lands one microtask after the
  commit, where it always belonged. If you assert on it synchronously in a test, await the
  settle (`await act(async () => …)`).

  **`Search` and `usePopover` no longer break SSR hydration.** Both built DOM identifiers from a
  module-scoped counter that kept incrementing for the life of the server process, so it
  diverged from a freshly-loaded client on essentially every request — a mismatch React does not
  patch up, which can leave `<label for>` pointing at nothing. Both use `useId` now.

  **`cascivo audit --ai` runs in your project.** It previously searched for `apps/site/public/`,
  a directory that only exists in the cascivo monorepo, and died with "token catalog not found"
  everywhere else. The contract now ships inside the CLI (~100 KB), with `--contract <path>`,
  `--verbose`, and a cached network fallback. No setup, no network required.

  **`Kpi` gained `deltaFormat`** (`'number' | 'percent' | (delta) => string`), so a percentage
  delta renders as `+25.6%`; values are locale-formatted. **`CardHeader` gained `actions`** for
  the title-left / menu-right dashboard card, which the column default made awkward.
  **`IconButton` and `Sparkline`** now accept `ariaLabel` as an alias for `label`; exactly one
  remains required.

### Patch Changes

- 4172611: Bump every published package so the next release run publishes the whole set. The
  release drift gate had been failing on non-reproducible `regen` output (see PR #179),
  so packages carrying no substantive change of their own were left behind at versions
  older than the rest of the workspace. This changeset gives each of them a real new
  version, keeping the published set in lockstep.
- Updated dependencies [4172611]
  - @cascivo/registry@0.2.4

## 0.5.4

### Patch Changes

- dfc24e4: Documentation updates
- db4fa0d: Docs
- Updated dependencies [dfc24e4]
- Updated dependencies [db4fa0d]
  - @cascivo/registry@0.2.3

## 0.5.3

### Patch Changes

- 0b6b44e: Force a version bump across every published package to verify the changesets
  publish patch fix (see the release workflow fix in PR #168): several packages
  had been stuck re-publishing their already-released version on every release
  run and failing with a spurious E403, because the "already published" error
  detection missed pnpm's actual error shape. This changeset gives every
  package a real new version so the next release run exercises a genuine
  publish for all of them, not just the ones with substantive changes.
- Updated dependencies [0b6b44e]
  - @cascivo/registry@0.2.2

## 0.5.2

### Patch Changes

- 21e7ddb: `cascivo doctor`: warn when a Vite SSR framework is present without the cascivo
  `ssr.noExternal` config.

  On TanStack Start / vite-ssr / Remix, cascivo's per-component `.css` side-effect
  imports crash a bare server-side ESM loader with `Unknown file extension ".css"`
  unless the packages are marked `ssr.noExternal` (or the `cascivoSsr()` plugin is
  used). `doctor` now detects the framework, checks the vite config, and prints the
  one-line fix + recipe link when it's missing — turning the cryptic runtime crash
  into an up-front diagnosis (2026-07-20 report, blocker #1).

- 21e7ddb: Raise the `@preact/signals-react` peer floor from `>=2.0.0` to `>=3.0.0`.

  React 19 removed the internal export that signals-react 2.x imports, so a 2.x
  runtime fails to load under React 19 (`SyntaxError: … '__SECRET_INTERNALS…'`). The
  old `>=2` floor let a resolver pick that broken build. signals-react 3.x still
  supports React 16.14+/17/18, so the new floor costs React-18 users nothing.

  If a lockfile carried over from an earlier install pins signals-react 2.x, run
  `cascivo doctor` — it now flags the mismatch (error on React 19, warning on React 18)
  with the exact upgrade command.

## 0.5.1

### Patch Changes

- 958fd6f: Every published package now exports `./package.json`, so
  `require.resolve('@cascivo/<pkg>/package.json')` resolves instead of throwing
  `ERR_PACKAGE_PATH_NOT_EXPORTED`. Previously only `@cascivo/react` exposed it, which
  tripped version probes, bundler plugins, and inspection tooling on the other packages.
- Updated dependencies [958fd6f]
  - @cascivo/registry@0.2.1

## 0.5.0

### Minor Changes

- 0a3d756: CLI adopter-friction fixes from the TanStack Start experience report:

  - **Package-manager detection now works in workspaces.** `init`/`add`/`create`
    detect the package manager by `--package-manager`/`--pm` flag,
    `CASCIVO_PACKAGE_MANAGER`, the invoking PM (`npm_config_user_agent`), then an
    upward walk for a lock file or `packageManager` field — so a pnpm/yarn/bun
    monorepo where the lock file lives at the repo root no longer falls back to
    `npm` and crashes. Failed installs print the exact command to run by hand.
  - **`init` installs and states the complete dependency set** —
    `@cascivo/core`, `@cascivo/tokens`, `@cascivo/themes`, the
    `@preact/signals-react` peer, plus `cascivo` as a dev dependency for the
    generated config's type import — and prints a one-line dependency summary.
    `--no-install` writes files and prints the install commands instead.
  - **`cascivo add chart/*` now installs `@cascivo/charts`** (deduped, via the
    detected PM) and prints the import lines, instead of printing instructions and
    adding nothing. `--no-install` restores print-only.
  - **`cascivo add stack`** prints a note clarifying that `Stack` is a z-axis
    card-pile, not a vertical spacing layout (use `Flex`).
  - **`cascivo doctor`** in an adopter project now verifies the runtime
    dependencies copied source needs (including the `@preact/signals-react` peer)
    are declared, turning an opaque "cannot find module" build failure into a
    diagnosed condition with a fix.
  - All install hints now use the detected package manager instead of hardcoded
    `npm install`.

## 0.4.3

### Patch Changes

- Updated dependencies [2945720]
  - @cascivo/registry@0.2.0

## 0.4.2

### Patch Changes

- 6cb3327: Shadcn compat registry, llms-full.txt
- Updated dependencies [6cb3327]
  - @cascivo/registry@0.1.12

## 0.4.1

### Patch Changes

- 62a02e6: DX improvements

## 0.4.0

### Minor Changes

- c335ed5: `cascivo audit` gains two layer-discipline rules (both `warn`, never fail the
  build): `unlayered-css` flags top-level CSS rules outside any `@layer` block
  (accessibility-guarantee media queries like `forced-colors` are exempt), and
  `vendor-css-import` flags bare `*.css` imports from `node_modules` that can't be
  layered — pointing you at the `@import url(…) layer(vendor)` recipe. A new
  `pnpm unlayered:check` guards shipped CSS against the same trap in CI.
- c335ed5: Layer order: add a declared `cascivo.blocks` slot to the canonical `@layer`
  statement (between `cascivo.theme` and `cascivo.override`), and fold the
  `@function` helpers from the undeclared `cascivo.functions` layer into
  `cascivo.tokens`.

  Previously the shipped composite blocks (`@layer cascivo.blocks.<name>`) and the
  `@function` helpers used layer names that no order statement declared, so they were
  appended **above** `cascivo.override` and silently beat the consumer escape hatch.
  They now sit in their intended slots: blocks just above themes, functions with the
  tokens.

  Migration: if you relied on a shipped block's CSS beating your
  `@layer cascivo.override { … }` rules, that was the bug this fixes — move those
  overrides to win as intended. The `cascivo create` scaffold and example apps now
  emit the 7-layer canonical statement.

## 0.3.6

### Patch Changes

- 810b8ba: Minor improvements
- Updated dependencies [810b8ba]
  - @cascivo/registry@0.1.11

## 0.3.5

### Patch Changes

- dd05e9b: Ship one canonical CSS `@layer` order and a real override escape hatch.

  The layer order was previously restated in several places that disagreed on whether
  `theme` or `component` wins, so overriding tokens behaved differently depending on
  which stylesheet loaded first. Now a single authoritative statement —
  `@layer cascivo.reset, cascivo.base, cascivo.tokens, cascivo.component, cascivo.theme, cascivo.override;`
  — ships from `@cascivo/tokens/layers.css` and is emitted first by every entry path
  (`@cascivo/tokens`, `@cascivo/themes/all`, and the `@cascivo/react` aggregate
  `styles.css`).

  - New top-most `cascivo.override` layer: put brand/one-off overrides in
    `@layer cascivo.override { … }` and they beat tokens, components, and themes with
    no `:root:not([data-theme])` specificity fight.
  - New export `@cascivo/tokens/layers.css`.
  - The CLI scaffold (`cascivo create`) now emits the canonical order (adds
    `cascivo.base` and `cascivo.override`).

  Behavior note: the `@cascivo/themes/all` bundle now makes `theme > component`
  explicit (previously implied `component > theme` via import order). This only affects
  a consumer who relied on a component redefining a semantic token in
  `@layer cascivo.component` and winning over the active theme — an anti-pattern under
  cascade's "themes own the semantic tier" model. No token values changed.

- 483e30a: Minor improvements
- Updated dependencies [483e30a]
  - @cascivo/registry@0.1.10

## 0.3.4

### Patch Changes

- e29ad6e: Re-release: publish the packages held back when the previous release run failed its generated-docs gate.
- Updated dependencies [e29ad6e]
  - @cascivo/registry@0.1.9

## 0.3.3

### Patch Changes

- b49e0ba: Fixed red flags.
- 1d7599a: Fix version issues
- 6ee2f91: Experience fixes
- Updated dependencies [b49e0ba]
- Updated dependencies [6ee2f91]
  - @cascivo/registry@0.1.8

## 0.3.2

### Patch Changes

- fc61671: Minor improvements
- Updated dependencies [fc61671]
  - @cascivo/registry@0.1.7

## 0.3.1

### Patch Changes

- fe6e6f2: Improvements

## 0.3.0

### Minor Changes

- 5bafdb6: Adoption-audit fixes (waves 1–2):

  - CLI: per-command `--help` for every command (short-circuits before any prompt, fetch, or install); real `--version` (was hardcoded `0.0.0`); `init --theme <name>` / `--yes` with non-TTY defaulting; theme prompts and `theme add` now offer all 12 themes; `add` prints the `@cascivo/themes` wiring when the project doesn't import tokens yet; `add` is transactional (fetch-all-then-write — a failed fetch never leaves a partial component or a stale lockfile entry) and mixed bare + registry specs install both; registry fetches retry with backoff and fall back to the last cached copy when offline; first-party templates (`dashboard`, `auth`, `landing`) install by bare name; `@cascivo/<name>` namespace added (`@cascade/<name>` remains as a legacy alias); `doctor` no longer false-positives on hook names in comments; lockfile renamed `cascade.lock` → `cascivo.lock` (legacy file read and migrated automatically); HTTP cache moved to `~/.cascivo/cache`.
  - Registry: entries carry the real library version and per-file sha256 hashes; `cascivo update --check` diffs hashes instead of the previously inert version compare.
  - MCP: real server version (was `0.0.0`); `cascivo-mcp` bin added (`cascade-mcp` kept as a legacy alias).
  - i18n/react: `Combobox` search input, `DataTable` pagination buttons, `Dock` nav, and `Steps` list now source their aria-labels from the built-in catalog (with `labels`/`ariaLabel` prop overrides) instead of hardcoded English.

### Patch Changes

- Updated dependencies [5bafdb6]
  - @cascivo/registry@0.1.6

## 0.2.0

### Minor Changes

- f2f1c62: Add an app scaffold generator. The `cascivo create [name]` CLI command scaffolds a complete, ready-to-run app (Vite + React + TypeScript) pre-wired with the cascivo app shell, side navigation, header, and a chosen theme — one page per nav section, with signal-driven section switching. The MCP server exposes the same capability through a new `create_app` tool.

### Patch Changes

- bb3c77e: Templates and further improvements
- Updated dependencies [bb3c77e]
  - @cascivo/registry@0.1.5

## 0.1.6

### Patch Changes

- f0b5654: Fixes
- Updated dependencies [f0b5654]
  - @cascivo/registry@0.1.4

## 0.1.5

### Patch Changes

- 2458391: Improvements
- 52c08b6: Improvements
- Updated dependencies [2458391]
- Updated dependencies [52c08b6]
  - @cascivo/registry@0.1.3

## 0.1.4

### Patch Changes

- fa55081: SideNav improvements
- Updated dependencies [fa55081]
  - @cascivo/registry@0.1.2

## 0.1.3

### Patch Changes

- 5e58e32: Component eject

## 0.1.2

### Patch Changes

- 30b0f20: Fix `cascivo list`/`add` 404s: the default registry index now points at the
  canonical hosted URL `https://cascivo.com/registry.json` instead of a branch's
  GitHub raw URL (which 404s for unauthenticated/private-repo requests). Matches
  the registry URL already documented in `llms.txt`. Override with the
  `registry` field in `cascivo.config.*` or `CASCIVO_REGISTRY` as before.
- 72d0086: New location
- Updated dependencies [72d0086]
  - @cascivo/registry@0.1.1

## 0.1.1

### Patch Changes

- 0903bd6: Cyperpunk theme

## 0.1.0

### Minor Changes

- b23575c: Initial public release of the cascivo design system. Includes:
  - `@cascivo/core` — signal/FSM runtime (Preact Signals integration)
  - `@cascivo/tokens` — CSS design tokens (primitive → semantic → component)
  - `@cascivo/themes` — light, dark, and warm first-party themes
  - `@cascivo/icons` — SVG icon component set
  - `@cascivo/i18n` — signal-driven locale store with typed catalogs
  - `@cascivo/storage` — persisted signals over localStorage/IndexedDB
  - `@cascivo/react` — prebuilt npm distribution of all components
  - `@cascivo/mcp` — MCP server exposing the component registry to AI agents
  - `@cascivo/registry` — component registry runtime (CLI dependency)
  - `cascivo` — CLI for `npx cascivo init / add / list / update`

### Patch Changes

- Updated dependencies [b23575c]
  - @cascivo/registry@0.1.0
