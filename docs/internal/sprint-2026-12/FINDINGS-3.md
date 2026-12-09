# Sprint 2026-12: findings, round 3

Three study rounds: (1) verify that rounds 1–2 delivered and survey the remaining gaps,
(2) adversarially verify and rank the findings, (3) plan ([PLAN-3.md](./PLAN-3.md)).
The checkout had no `node_modules`, so the agents could not run dependency-backed checks.
Those findings come from reading the code plus targeted runs.

## Did rounds 1–2 deliver?

Yes. 71 of the 74 tasks are DONE. B3 (lazy charts toolbox) was skipped, with the reason recorded
in `.changeset/charts-dense-data.md`, as the plan allowed. Two tasks are PARTIAL:

- WS8.2: `code-snippet.tsx:98` still uses `isDev()` and `console.error` instead of `devWarn`.
  This is cosmetic: switching changes the console level.
- WS11.5: `apps/site/src/pages/PlaygroundPage.tsx:48` still has `JSON.parse(raw) as ViewConfig`.

Test runs: cli 797, core 191, mcp 299, i18n 27, theme-kit 24 and charts 613 all pass, including
the 200k-point chart. `pnpm regen` followed by `vp fmt` produces no diff. No public docs link is
broken.

## Confirmed regressions and gaps (kept)

| ID | Sev | Finding | Evidence |
| --- | --- | --- | --- |
| V1 | H | The CI EVAL_SLOW canary runs nothing. WS5 moved bench-agent's `test` script to a vite task, and `pnpm --filter bench-agent test` exits 0 silently. The parity test pins the dead string. | `.github/workflows/ci.yml:315`, `scripts/checks/gates-parity.test.ts:35` |
| G1 | H | Five passing guards run in neither `ready` nor CI: `breakpoint:check`, `screens:check`, `tone:check`, `container-preference:check` and `fallback:check` (the last is intentionally outside `ready`). Four orphan tests have no script at all: media-features, target-size, agent-manifest and css-fallback. CLAUDE.md presents `breakpoint:check` as enforced. | `scripts/gates.mjs`, `scripts/checks/*.test.ts` |
| G3 | M | The MCP `list_components` `type` enum lacks `section`, which 6 registry entries use. The `Registry` type union in the MCP lacks `editor`. | `packages/mcp/src/server.ts:211`, `packages/mcp/src/registry.ts:38` |
| G4 | M | The READMEs say "26 tools", but the server registers 30. The MCP README omits `search_icons`. | `readme.body.md:98`, `packages/mcp/README.md` |
| G5 | M | The phrase "twelve themes" is stale: 13 web themes ship, since night was added. Email and TUI intentionally keep 12. | `CLAUDE.md:15`, `cli/src/commands/init.ts:278`, `docs/TROUBLESHOOTING.md:593,640`, `themes` description and readme body, `scripts/llms/generate.ts:911,950,1202` |
| V2/V3 | M | Documented commands fail with `ERR_PNPM_RECURSIVE_RUN_NO_SCRIPT` because the scripts were moved to vite tasks. | `docs/USING-WITH-GHOST.md:191`, `CONTRIBUTOR-REFERENCE.md:204,219`, `packages/docspack/readme.body.md:69` |
| G6 | M | `AGENTS.md`, the vendor-neutral agent entry point, names 6 of the 30 tools and 6 of the 14 skills. | `AGENTS.md:20-30` |
| G12 | L | `docs/README.md` does not link six existing docs: RECIPE-DASHBOARD, RECIPE-PAYMENTS, USING-WITH-STRICT-ESLINT, COMPARED-TO-STYLEX, STYLING-INTERNALS and CLOUDFLARE-AI-ACCESS. | `docs/README.md` |

## Deferred (real but not this batch)

- **G2: `ready.mjs --only/--from/--phase`.** High value for the dev loop, but at about 40 minutes
  of work on the gate runner it gets its own task.
- **V7: unvalidated `as` on payloads in the MCP loaders and the playground.** The loaders are
  `registry.ts:257`, `context.ts:69`, `templates.ts:86`, `tokens.ts:42`, `variants.ts:39` and
  `icons.ts:43`, plus `PlaygroundPage.tsx:48`. This needs real parsers and gets its own security task.
- **V5: `vp run @cascivo/charts#test` fails on a fresh install** until core and i18n are built. It
  needs a task-graph `dependsOn` change or source aliases. Not verified.
- **V6: visual baselines were churned twice.** One clean `--update-snapshots` run on the final head
  is needed, with a visual check. That needs a browser.
- **G7, G8, G9: features rather than fixes.** These are a generated skills section in `llms.txt`,
  `cascivo init --agents`, and MCP resources and prompts.
- **G10: a SessionStart dependency install for cloud agents.** It changes session behaviour, so it
  is the owner's call.
- **G11: `engines.node` on cli/create/mcp.** It changes the install contract.
- **V4, V8 rest, and the G12 remainder.** Low value: the stale `pnpm build` hints in scripts, the
  bench threshold check, moving internal notes out of `docs/`, and the `dev:docs == dev:landing`
  alias.
