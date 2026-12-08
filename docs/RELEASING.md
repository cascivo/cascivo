# Release Runbook

cascivo uses [Changesets](https://github.com/changesets/changesets) for versioning
and [npm Trusted Publishing](https://docs.npmjs.com/generating-provenance-statements)
(OIDC) for tokenless publishing with automatic provenance.

## Prerequisites (one-time manual setup)

### 1. Configure trusted publishers on npmjs.com

For each published package, you must configure a trusted publisher on npmjs.com
**before** the first automated publish. Go to each package page → Settings → Trusted Publisher:

| Package  | npm name          |
| -------- | ----------------- |
| ai       | @cascivo/ai       |
| core     | @cascivo/core     |
| tokens   | @cascivo/tokens   |
| themes   | @cascivo/themes   |
| icons    | @cascivo/icons    |
| i18n     | @cascivo/i18n     |
| storage  | @cascivo/storage  |
| react    | @cascivo/react    |
| mcp      | @cascivo/mcp      |
| registry | @cascivo/registry |
| cli      | cascivo           |

For each package, add a GitHub Actions trusted publisher with:

- **Organization:** `cascivo`
- **Repository:** `cascivo`
- **Workflow filename:** `release.yml`
- **Environment:** _(leave blank)_

### 2. First-publish bootstrap (completed — kept for reference)

> **Status:** this bootstrap has been done — all packages above are live on npm
> with trusted publishing attached. The steps below only apply again when a
> **new** package name is published for the first time.

npm requires a package to exist before a trusted publisher can be attached, so
the very first publish of a new package name must be done manually with a
short-lived token.

#### Step-by-step

```bash
# 1. Build all packages (dist/ must exist before publishing)
pnpm build

# 2. Bump versions and generate CHANGELOGs from the staged changeset
#    This consumes .changeset/initial-release.md and writes version 0.1.0
#    into each Tier-1 package.json.
pnpm changeset version

# 3. Commit the version bump (do not skip — changesets publish reads
#    package.json versions to determine what to push to the registry)
git add -A
git commit -m "chore: version packages 0.1.0"

# 4. Authenticate with npm (pick one):
#
#    Option A — browser login (simplest, no token management):
npm login
#    This opens a browser window, you approve the login, and credentials
#    are stored in ~/.npmrc. Nothing to create or delete.
#
#    Option B — granular automation token (CI-style, no browser):
#      npmjs.com → Account Settings → Access Tokens → Generate New Token
#      Type: Granular Access Token, Scopes: Read and write, Expiration: 1 day
#    Then pass it inline:
#      NODE_AUTH_TOKEN=<token> pnpm changeset publish
#    Delete the token on npmjs.com immediately after.

# 5. Publish all Tier-1 packages in one command (after Option A login above).
#    changeset publish handles workspace:^ → real version rewriting,
#    publishes in dependency order, and skips private packages.
pnpm changeset publish

# 6. (Only if you used Option B) Delete the token on npmjs.com.

# 7. Push the version-bump commit and the new git tags that changeset publish created.
git push --follow-tags
```

#### After the bootstrap

For each of the ten packages that are now live on npm:

1. Go to `npmjs.com/package/<pkg-name>` → **Settings** → **Trusted Publisher**.
2. Add a GitHub Actions publisher: org `cascivo`, repo `cascivo`, workflow `release.yml`.

From the second release onward the workflow publishes tokenlessly via OIDC — no token needed.

> **Note:** If npmjs.com adds support for pre-creation trusted-publisher configuration
> (where you can attach a publisher before a package exists), you can skip the bootstrap
> entirely. Check the npmjs.com UI before starting.

### Adding a package to the release after the bootstrap

Every **new** package name needs the same one-time manual publish before the workflow
can ever ship it. Until it happens, `changeset publish` fails the whole publish step with
`E404 … PUT https://registry.npmjs.org/<name>` — and because that also skips the version
step, one un-bootstrapped name strands every subsequent release, not just its own package.
`@cascivo/eslint-plugin` landed on `main` on 2026-08-21 and blocked the next three releases
that way.

The release workflow now checks this first, in seconds:

```sh
pnpm npm-bootstrap:check   # every non-private packages/* name exists on npm
```

When it reports a missing name, publish it once by hand from a clean checkout of `main`:

```sh
npm login
pnpm release:bootstrap            # or --dry-run to stop after the dry-run
```

`release:bootstrap` checks you are logged in and the tree is clean, finds exactly the names
npm lacks, orders them dependencies-first (`@cascivo/data` before `@cascivo/app`), refuses if
one would publish against an internal version npm does not have, runs `release:build`, packs
each package with `pnpm pack` (rewriting `workspace:^`), dry-runs every `npm publish`, asks for
confirmation, then publishes the same tarballs. Provenance is off (`--provenance=false`): it is
generated from CI's OIDC token and cannot be produced locally, and `publishConfig` turns it on
for every package — npm lets the command-line flag override that, but not an
`NPM_CONFIG_PROVENANCE` env var. Only the missing names ship; stranded versions of existing
packages stay the workflow's job, where they get provenance.

Then attach the trusted publisher (org `cascivo`, repo `cascivo`, workflow `release.yml`, no
environment):

```sh
pnpm release:trust                 # every published name; or name packages; --dry-run to preview
```

`release:trust` runs `npm trust github --allow-publish` (pinned `npm@12`; npm 10 has no `trust`)
for each name on npm whose latest version was not published through a trusted publisher
(public `_npmUser.trustedPublisher`, so no 2FA for the check; `--force` asks npm anyway). npm
prompts for 2FA per name; a failure such as a 409 (config exists) is listed, not fatal. The
manual path is `npmjs.com/package/<name>` → Settings → Trusted Publisher. Then re-run the Release workflow via **workflow_dispatch** on `main`. The provenance badge
appears from the next CI publish onward.

## Steady-state release flow

1. **Develop** — PRs land on `main` carrying `.changeset/*.md` entries
   (authored via `pnpm changeset` during development).
2. **Version PR** — the release workflow detects staged changesets and opens
   (or updates) a "Version Packages" PR. This PR bumps `version` fields and
   generates `CHANGELOG.md` files via `changeset version`.
3. **Merge** — merging the Version Packages PR triggers the workflow's publish
   path: `changeset publish` runs, packages are published to npm with provenance,
   git tags are created, and GitHub release notes are generated.

## Rust crates (crates.io)

`cascivo-html` and `cascivo-html-cli` release through the same flow, with a zero-dependency
tool (`scripts/rust-release/cli.ts`, `pnpm changeset:rust`) because the `@changesets` CLI rejects
non-npm package names. Changeset files live in `.changeset-rust/` and use the same format.

1. **Record** — `pnpm changeset:rust` (or `add --crate … --bump patch|minor|major --summary "…"`).
   `status` shows pending bumps and the versions they produce.
2. **Version PR** — a push to `main` touching `.changeset-rust/**` runs `rust-release.yml`; its
   `version` job runs `changeset:rust version` (highest bump per crate, fixed groups share one
   version, `Cargo.toml` versions, the sibling dependency requirement, `Cargo.lock` and
   `CHANGELOG.md` updated, changesets deleted) and force-pushes `changeset-release/rust` as the
   "Version Rust crates" PR. Like `changesets/action`, pushes made with `GITHUB_TOKEN` do not start
   other workflows, so CI does not run on that PR by itself.
3. **Publish** — merging it changes `crates/**/Cargo.toml`, re-triggering the workflow. The `plan`
   job runs `publish-plan` (local versions missing from the crates.io sparse index, dependency
   order). If non-empty, the `publish` job (`environment: crates-io`, OIDC) runs fmt/clippy/test,
   `cargo publish -p` per crate waiting for the index between them, then tags `<crate>@<version>`
   and creates a GitHub release from the CHANGELOG section. Nothing to publish is a no-op.

`plan` runs whether or not changesets are staged, for the same reason as the JS flow: a bump that
merged but failed to publish would otherwise be masked by the next changeset. Re-run by hand with
**Actions → Rust release → Run workflow** on `main`; already-published versions are skipped.

The PR gate (`rust-changeset.yml`) fails a PR that changes `crates/*/src/**` or a non-version line
of `crates/*/Cargo.toml` without a `.changeset-rust/*.md`. Add the `no-rust-changeset` label when
the change reaches no adopter. The Version PR is exempt (it deletes changesets).

4. **Prebuilt binaries** — after `releases`, the `binaries-plan` job runs `changeset:rust binaries`
   (released crates with a `[[bin]]` target: `cascivo-html-cli` as `cascivo-html`, `cascivo-web`).
   The `binaries` job builds each for `x86_64`/`aarch64` Linux, `x86_64`/`aarch64` macOS and
   `x86_64` Windows (`cargo build --release --locked`), packs `<bin>-<version>-<target>.tar.gz`
   (`.zip` on Windows) with a `.sha256`, and uploads both to the `<crate>@<version>` release with
   `gh release upload --clobber`. An asset already on the release is skipped, so a re-run only
   fills gaps.

**0.0.0 placeholder rule.** A crate at `version = "0.0.0"` (today `cascivo-web` and `cascivo-blitz`) is unreleased:
`publish-plan`, the `releases` tags and the `binaries` job all skip it, so merging it to `main`
publishes nothing. Its first changeset (`minor` gives `0.1.0`) flows through the normal Version PR;
merging that PR is the release decision. `cascivo-web` depends on `cascivo-html` APIs newer than
the crates.io release, so ship a `cascivo-html` changeset with it: the plan publishes
`cascivo-html` first, then `cascivo-html-cli`, then `cascivo-web`.

**First publish of a brand-new crate is manual.** crates.io trusted publishing can only be
configured for a crate that already exists, so the workflow cannot publish `cascivo-web` 0.1.0 by
itself (same as `cascivo-html` 0.1.0, see `crates/cascivo-html/README.md`). Before merging its
Version PR: publish it once by hand from the merged commit with a `publish-new` token
(`cargo publish -p cascivo-web`, after `cascivo-html` is on the index), add the trusted publisher
(repository `cascivo/cascivo`, workflow `rust-release.yml`, environment `crates-io`), and revoke the
token. Otherwise `publish` fails with an auth error; fix the setup and re-run the workflow. The
already-published version is then skipped and `releases`/`binaries` complete.

`scripts/rust-release/first-publish.sh <crate> [<git-ref>]` does the manual publish from a clean
clone (pass the failed run's head SHA as `<git-ref>`) and prints the follow-up steps. Re-run **all**
jobs afterwards (`gh run rerun <run-id>`), not only the failed ones: a failed-jobs re-run reuses the
old plan, and `publish` would try the crates that are already up again.

crates.io trusts workflow filename `rust-release.yml` and environment `crates-io`; renaming either
breaks publishing until the trusted publisher is reconfigured (the display `name:` is free to change).

## Release cadence is a correctness property, not a preference

A fix that is merged but unpublished does not exist for an adopter. This is not a
theoretical concern — it is [Mechanism G](internal/feedback/README.md), and it is the reason
two adopters on 2026-08-08 re-reported four findings the recurrence ledger listed as closed:

| Date | Event |
| --- | --- |
| 2026-08-05 | `@cascivo/react@0.16.0` / `cascivo@0.7.1` published |
| 2026-08-06 | Report #12's nine workstreams **merged**, not published |
| 2026-08-08 | Two adopters build against `0.16.0` — the newest version that exists — and re-hit four of the fixed findings |
| 2026-08-10 | `0.16.1` / `0.7.2` published, carrying the fixes |

Four days of merged-but-unpublished cost two full adopter reports. Therefore:

1. **A plan whose workstreams are all `merged` triggers a release.** The plan's status header
   may not read `implemented` for more than one business day without either a published
   version or a stated reason in the header itself.
2. **The release PR sets `shippedIn` on every ledger row it publishes**
   (`docs/internal/feedback/recurrence.json`), then `pnpm regen`. Until it does,
   `RECURRENCE.md` lists the row under **"Closed — awaiting release"**, which is where it
   honestly belongs.
3. **Run `pnpm recurrence:shipped` before cutting the release and after publishing.** It is
   expected to be RED between merge and publish — that red *is* the backlog becoming
   visible. It goes green when step 2 is done. It is not part of `pnpm ready` because it
   needs the network and a contributor cannot clear it on their own.

## Verification after a release

```bash
# Check the new version on npm
npm view @cascivo/core version

# Every ledger row claiming to have shipped really has, and nothing is stranded
pnpm recurrence:shipped

# Check provenance (appears on the package page on npmjs.com)
npm view @cascivo/core dist-tags
```

A provenance/attestation badge should appear on each package's npm page after
the first publish with `NPM_CONFIG_PROVENANCE=true`.

## Adding a changeset

```bash
pnpm changeset
# follow the interactive prompt to select changed packages and bump level
```

Commit the generated `.changeset/<random-name>.md` alongside your PR.

`pnpm release:check` fails the PR if a published package changed and no changeset names
it — the work would merge to `main` and never reach npm, which for an adopter is the same
as not shipping it. Two routes implicate a package beyond its own directory, and both are
real, so read the failure rather than pattern-matching on the path it names:

- **Bundled content.** `@cascivo/docs`, `@cascivo/docspack` and `@cascivo/mcp` bake
  `apps/site/public/` and the root `registry.json` into their published artifact at build
  time. Regenerating the docs surface changes their shipped bytes without touching their
  directory — this is what #235 hit, releasing `@cascivo/email` while the docs half stayed
  on `main`.
- **Compiled source.** `@cascivo/react` compiles from `packages/components/src` and
  `packages/layouts/src`, whose packages are private. A component fix ships as
  `@cascivo/react` or it does not ship.

Naming any member of a `fixed` group in `.changeset/config.json` releases the whole group,
so one name covers all of them. The changesets release PR is exempt — it consumes
changesets rather than adding them. If a change genuinely reaches no adopter, add its path
to `NON_SHIPPING` in `scripts/checks/changeset-coverage.test.ts` with a reason.

## Troubleshooting

### Release fails with "Generated docs are stale at release time"

The workflow's first gate regenerates every artifact (`pnpm regen && pnpm exec vp check --fix`)
and refuses to publish if the result differs from what is committed. A real diff means someone
committed a manifest change without regenerating — run those two commands and commit the result.

A diff consisting **only** of `generatedAt` / "generated on \<date\>" stamps is not real drift:
it means a generator read the wall clock, so the artifacts differ from a regen on any later UTC
day. `pnpm regen` must be reproducible for a given checkout — the shared stamp lives in
`scripts/registry/generated-at.ts` and is keyed to the registry **version**, not the clock, so
it only moves when the version does (and `version-packages` regenerates as part of the bump).
`pnpm regen:check` guards this: no generator reachable from the `regen` chain may call
`new Date()` or `Date.now()`.

### A failed release left its changesets unconsumed

`release.yml` only triggers on pushes that touch `.changeset/**`, so fixing the cause of a
failed release does not restart it — the staged changesets sit unreleased until the next one
lands. Re-run it by hand: **Actions → Release → Run workflow** on `main`. With no staged
changesets it no-ops safely.

### Release fails with `Failed to spawn process: Resource temporarily unavailable (os error 11)`

Nothing failed to spawn. `vp` prints that message for **any** `io::Error` from a task,
including a failed *write*: it writes a package's bundle listing into stdout, and when stdout
is a non-blocking pipe whose reader is behind, the write returns `EAGAIN` (os error 11) and
the task dies part-way through its output.

It killed the 0.17.0 release twice on 2026-08-11, leaving the version bump on `main` with
nothing on npm. It is not resource exhaustion: a runner instrumented mid-build showed 180
processes and 365 threads against a 63,838 limit with 14 GB free, and the same commit's CI
job built the same packages fine. What made the release job different was **where** the build
ran — inside `changesets/action`'s publish command, whose stdout is a pipe owned by that
action's Node process. Reproduced on a runner by feeding the build's stdout to a Node pipe:

| Build stdout                             | Result                          |
| ---------------------------------------- | ------------------------------- |
| plain shell step (either concurrency)    | passes                          |
| Node-owned pipe, reader drains promptly  | passes                          |
| Node-owned pipe, reader lags 10ms/chunk  | **fails at ~31 kB of output**   |

The victim is whichever package overruns the pipe buffer first — `@cascivo/react` in the two
real failures (~760 listing lines: `preserveModules` emits a browser chunk, a node-twin chunk
and a stylesheet per component), `@cascivo/icons` in the reproduction. Which one, and whether
it happens at all, is down to how promptly the reader drains — which is why the 0.16.1
release survived the identical command.

So `release.yml` builds in its own step (`pnpm run release:build`), where stdout belongs to
the runner, and leaves `changesets/action` with nothing but `changeset publish` — a few lines
per package. Keep it that way: moving the build back under the action re-arms this.

A release stranded this way has already consumed its changesets, so nothing re-triggers the
workflow — re-run it by hand (**Actions → Release → Run workflow** on `main`).

Re-run it **before** landing another changeset. `changesets/action` publishes only when zero
changesets are staged; with one staged it takes the version path, so the manual re-run opens a
Version Packages PR, publishes nothing, and still reports success — the stranded version stays
off npm indefinitely while `main`, the docs and npm disagree. That is exactly what the 0.17.0
recovery hit: the workflow fix above carried its own changeset, so the re-run on 2026-08-11
went green having published nothing, and the daily `docs-freshness` probe was correctly red
every night after. The `Publish any stranded versions` step now covers this case — it runs
`changeset publish` on the version path, which ships only versions npm does not already have —
but the ordering is still the cheaper habit.

### Release fails with `TypeError: Cannot read properties of undefined (reading 'includes')`

Stack trace points at `isAlreadyPublishedError` / `internalPublish` inside
`@changesets/cli`. This happens during the publish step when `changeset publish`
re-attempts a version that is **already on npm** (its own `npm info` pre-check can
read stale registry data, so it tries to publish a version that already exists).
npm rejects the duplicate with an `E403`, and changesets is supposed to detect
"cannot publish over the previously published version" and skip it — but on the
npm versions used here the `E403` JSON body has no `error.summary`, so the
unguarded `output.includes(...)` throws instead of skipping. One crashed publish
leaves versions half-published, so every subsequent run hits the same
already-published package first and crashes again (a partial-publish loop).

This is an upstream bug in `@changesets/cli` (still present in 2.31.1, the latest
2.x release). We carry a `pnpm patch` (`patches/@changesets__cli@2.31.1.patch`,
wired in `pnpm-workspace.yaml` under `patchedDependencies`) that:

- guards `isAlreadyPublishedError` against a non-string argument,
- detects the "already published" message from `error.summary`, `error.detail`,
  `error.message`, **or** the raw publish `stdout`/`stderr`, and
- accepts pnpm's `ERR_PNPM_FAILED_TO_PUBLISH` error code alongside npm's `E403`.
  changesets shells out to **pnpm** here, and pnpm reports the registry's 403 under
  its own code — so gating the skip on `E403` alone left it dead code for every
  publish this repo actually runs. That gap is what turned the duplicate-publish
  rejections in the next entry into a failed release instead of a skip.

Together these let an already-published version be skipped gracefully so the release
continues publishing the packages that are behind.

`scripts/checks/changeset-publish-idempotence.test.ts` (run by `pnpm release:check`)
asserts both halves of that skip are still in the resolved CLI. When bumping
`@changesets/cli`, re-check whether the upstream `isAlreadyPublishedError` crash is
fixed; if so, drop the patch. Otherwise regenerate it with
`pnpm patch @changesets/cli@<version>`.

### Release fails with "You cannot publish over the previously published versions"

Every publishable package 403s at once, each on the version `main` already carries,
and the log above the errors says `<pkg> is being published because our local version
(X) has not been published on npm` for **all** of them — including packages npm
demonstrably has. changesets is not confused about one package; its published-version
lookup returned nothing for every package.

That lookup is `npm info <pkg> --json`. npm 12 wraps a successful payload in an
**array**; npm 11 and earlier returned the bare packument. `@changesets/cli@2.31.0`
read `.versions` off the parsed object, got `undefined`, and concluded nothing had
ever been published. The workflow installs `npm@latest` (trusted publishing needs
npm >= 11.5.1), so the release broke the moment npm's `latest` tag moved to 12.x —
run 34857463319 on 2026-09-14, with 21 packages 403ing.

Fixed upstream in `@changesets/cli@2.31.1` (`normalizeInfoJson`). If this returns
after a future npm output change, the shape is easy to confirm:

```sh
npm info @cascivo/core --registry=https://registry.npmjs.org --json | head -c 1
# '{' → changesets reads it directly;  '[' → it must unwrap first
```

Nothing is published when this happens — every request is rejected — so recovery is
just re-running the release once the CLI understands the registry output again.
