# Sprint 2026-12: implementation plan, round 3

Source: [FINDINGS-3.md](./FINDINGS-3.md). There are three workstreams with disjoint file sets, about
1.5h in total, run in parallel. Each ends with `pnpm ready` green. No breaking changes, no
publishing, no secrets. Generated files change only through `pnpm regen`. WS13 and WS14 both
regenerate (`README.md`, llms), so whoever merges second runs `pnpm regen` again.

## WS12: Gate wiring (model: sonnet, ~35 min)

Scope: `.github/workflows/ci.yml`, `scripts/checks/gates-parity.test.ts`, `scripts/gates.mjs`, and
root `package.json` (scripts only).

1. **V1.** Change `ci.yml:315` to `EVAL_SLOW=1 pnpm exec vp run bench-agent#test` and update the
   CI_ONLY key in `gates-parity.test.ts:35`. If the slow suite then fails in CI, record that as a
   finding. Do not revert.
2. **G1.** Add `breakpoint:check`, `screens:check`, `tone:check` and `container-preference:check`
   as `readOnly('pre')` gates with `ready: true`. Leave `fallback:check` out of `ready`, as
   CLAUDE.md says. Add one script that runs the four orphan `scripts/checks` tests
   (media-features, target-size, agent-manifest, css-fallback) and gate it the same way.

Acceptance:

- `node scripts/ready.mjs --list` shows the new gates.
- Each new gate exits 0.
- `gates-parity.test.ts` passes.
- `pnpm ready` passes.

## WS13: MCP and agent entry points (model: sonnet, ~40 min)

Scope: `packages/mcp/src/{server.ts,registry.ts,server.test.ts}`, `packages/mcp/README.md`,
root `readme.body.md` (MCP section only) and the generated `README.md`, `AGENTS.md`, and
`.changeset/mcp-*.md`.

1. **G3.** Derive the `list_components` `type` enum from the registry types, the same way
   `category` already is. Add `editor` (and `section`) to the `Registry` type union. Add a test
   that every distinct `type` in `registry.json` is accepted.
2. **G4.** Make the tool count and list in `readme.body.md` match the 30 registered tools, add
   `search_icons` to the MCP README, then run `pnpm regen`. Optionally, assert in a test that
   the tool count in `readme.body.md` equals the `registerTool` count. Put that test in
   `packages/mcp`, not in `claims.test.ts`, to keep the file sets disjoint.
3. **G6.** Rewrite the MCP block in `AGENTS.md` to lead with `select_component` → `get_context`
   → `validate_view`, and name all 14 skills under `skills/`.
4. Add a changeset (patch, `@cascivo/mcp`).

Acceptance:

- `vp run @cascivo/mcp#test` passes.
- `pnpm ready` passes.
- `pnpm isolated:check` and `pnpm pack:check` pass.

## WS14: Docs truth (model: sonnet, ~30 min)

Scope: `CLAUDE.md` (line 15 only), `packages/cli/src/commands/init.ts:278`,
`docs/TROUBLESHOOTING.md`, `packages/themes/{package.json,readme.body.md}`,
`scripts/llms/generate.ts` (theme-count strings only), `docs/USING-WITH-GHOST.md`,
`docs/internal/CONTRIBUTOR-REFERENCE.md`, `packages/docspack/readme.body.md`, `docs/README.md`,
and `.changeset/docs-*.md`.

1. **G5.** Change "twelve themes" to "thirteen" in web-theme contexts only. Do not edit
   `apps/site/src/seo.ts:43`, `docs/EMAIL-PRIMITIVES.md`, `generate.ts:853`,
   `docs/USING-CASCIVO-TUI.md` or `README.md:165`, because email and TUI have 12.
2. **V2/V3.** Replace `pnpm --filter <pkg> run <task>` with
   `pnpm exec vp run --filter <pkg> <task>` (the form used at `ci.yml:386`) at the cited lines.
   For docspack, use `vp run @cascivo/docspack#build`.
3. **G12.** Link the six unindexed docs from `docs/README.md`.
4. Run `pnpm regen` (site doc mirror, READMEs, llms). Add a changeset (patch) for cli, themes and
   docspack, whose READMEs ship.

Acceptance:

- `rg -i 'twelve themes'` hits only email or TUI contexts.
- `claims:check` and `doc-urls:check` pass.
- `pnpm ready` passes.
- `pnpm isolated:check` and `pnpm pack:check` pass.

## Next (not this sprint)

- G2: `ready.mjs --only/--from/--phase`.
- V7: parsers at the MCP and playground boundaries.
- V5: workspace test tasks that build their own dependencies.
- V6: a clean baseline recapture.
