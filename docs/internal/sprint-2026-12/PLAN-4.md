# Sprint 2026-12: implementation plan, round 4

Source: [FINDINGS-4.md](./FINDINGS-4.md). Goal: make cascivo the strongest verifiable UI system for
both people and agents, without destabilizing the mature component architecture or breaking v0.9
consumers. One remote branch and one PR; focused commits per workstream. No publishing, deployments,
secrets, breaking removals or unrelated refactoring.

## WS15 — Current agent-protocol interoperability

Scope: `packages/render/**`, `packages/data/**`, `packages/mcp/**`, schema generators/fixtures,
agent docs/skills and generated artifacts.

1. **Versioned v1.0 catalog.** Extend the schema generator to emit
   `schema/a2ui/v1_0/catalog.json` with `protocolVersion: "1.0"`, v1 common-type refs, reserved
   envelope keys, function caller/activation metadata and composition constraints where the
   protocol-neutral catalog can express them. Vendor the official v1 common/message/basic-catalog
   schemas as Apache-2.0 fixtures and test generated catalogs offline.
2. **Wire-compatible v1.0 store and surface.** Add `@cascivo/render/a2ui/v1_0` beside v0.9. Parse
   `unknown` at the boundary; validate envelopes, UAX #31 identifiers, reserved/escaped `@` keys,
   catalog resolution and limits. Support initial `dataModel` + `components` (data first), explicit
   `null` deletion, unknown-delete no-op, per-component `@catalogId`, progressive placeholders,
   two-way writes, and v1 action/error/data-model envelopes. Reuse the existing signal store and
   adapters; retain per-component catalog identity through validation and rendering.
3. **Current basic catalog.** Map v1 basic components onto cascivo, including Markdown heading text,
   TextField `value`/`placeholder` and `@checks`, Slider `steps`, Video `posterUrl`, and
   `@accessibility` label/description/live/hidden. Do not nest interactive triggers inside another
   interactive wrapper. Keep v0.9 behavior unchanged.
4. **Function RPC with fail-closed authorization.** Implement `callRendererFunction`,
   `rendererFunctionResponse`, `callAgentFunction` and `agentFunctionResponse` with call IDs,
   catalog `allowedCallers`/`requiresUserActivation`, argument and nesting limits, isolated empty
   context when no surface is named, and exactly one response per call. Unknown or unauthorized
   functions fail with actionable errors; no `eval` or network `$ref` resolution.
5. **Streaming transport.** Add bounded JSONL and SSE-to-A2UI async iterators with chunk-boundary,
   multi-line SSE, malformed-message, cancellation and size-limit tests. Use the official
   `application/a2ui+json` MIME type in docs/examples.
6. **Agent discovery and correction loop.** Add MCP `get_a2ui_catalog` and `validate_a2ui` with
   `version` (`1.0` default, `0.9` compatibility), scoped catalog output and path-specific errors.
   Expose catalogs/schemas as MCP resources and the bound-vocabulary generation instructions as an
   MCP prompt where the installed SDK supports them. Update `get_view_grammar`, llms, READMEs and
   the relevant skills; keep tool responses agent-sized and annotations accurate.

Acceptance: official v0.9 and v1.0 conformance fixtures pass; hostile payload tests pass; existing
v0.9 tests are unchanged and green; `render`, `data` and `mcp` tests, `schema:check`, `llms:check`,
`pnpm ready`, `isolated:check` and `pack:check` pass. Changesets for every published package changed.

## WS16 — Validate every untrusted boundary

Scope: MCP loaders, render validation/registry loading, CLI registry search/build, both playgrounds.

1. Replace MCP payload casts with Zod schemas that preserve forward-compatible fields and report the
   source/path. Cover local files, fetched JSON and environment JSON; malformed input must not
   silently become a valid empty catalog.
2. Harden `validateView` for the complete node/root envelope and add `parseViewConfig`, which returns
   a validated config or throws an error containing all path-specific issues. Keep host-component
   and TranslationRef behavior intact. Use it in the site and standalone playgrounds and show the
   errors instead of rendering unchecked JSON.
3. Parse render's registry loader and remove the remaining CLI registry search/build casts by using
   the existing registry validators and structural parameter types. Add regression fixtures for
   malformed entries, unsafe paths and wrong nested types.

Acceptance: malicious and malformed fixtures fail closed with actionable messages; valid current
registry/context/token/marketplace files still load; render/CLI/MCP/site/example tests and type
checks pass; no new payload `as` assertions remain on the covered paths.

## WS17 — Conformance, truth and remaining corrections

1. Add an Agent Skills gate for directory/name equality, frontmatter constraints, descriptions that
   explain both purpose and usage timing, and focused progressive disclosure. Fix current violations
   and wire the gate into `scripts/gates.mjs` plus CI parity.
2. Derive theme counts and explicit theme lists from `packages/themes/src` and the shared CLI list.
   Correct web-facing twelve-theme claims and the incomplete themes README while preserving the
   intentional email/TUI subsets. Extend claims guards to cover the stale source-comment surface.
3. Move `code-snippet` to `devWarn` with a regression test. Reproduce the fresh-package charts test
   issue in a clean consumer-shaped run and fix task dependencies/source aliases if it reproduces.
4. Resolve any v0.9 follow-ups reproduced by the new conformance tests (controlled DatePicker
   updates, RadioCardGroup manifest identity, Modal trigger semantics) with focused regression tests;
   do not speculate or rewrite working components without a failing case.
5. Document the verified charts task dependency and the residual A2UI limits honestly. Update render,
   MCP, root and generated agent guidance plus a focused `cascivo-agent-ui` skill with the actual v1
   store/surface, RPC, JSONL/SSE and untrusted-payload APIs; do not claim exhaustive conformance.

Acceptance: the new gates fail on fixtures and pass on the repo; `claims:check`, component/core/charts
tests, clean package tests and `pnpm ready` pass. Generated docs name every MCP tool and all 15 web
themes while retaining the intentional email/TUI subsets.

## WS18 — Integration and proof

1. Run focused tests after each workstream, then `pnpm regen` and inspect generated diffs.
2. Run `pnpm ready`, `pnpm isolated:check`, `pnpm pack:check`, relevant framework/consumer checks,
   and Rust workspace checks if shared generated Rust inputs change. Record any unrelated or
   environment-blocked check exactly rather than hiding it.
3. Review the complete diff for secrets, unrelated files and generated drift. Commit only task files,
   push the existing remote task branch, and open one draft PR using `.github/pull_request_template.md`.
4. Report the PR link and ask whether to monitor CI. Do not claim universal “best” status or human
   AT certification; report measured conformance and any remaining external validation honestly.

## Explicitly not in this PR

- Removing or rewriting the v0.9 A2UI API or replacing `ViewConfig` with a wire format.
- A new styling engine, Tailwind migration, React-state rewrite or broad component renaming.
- Public preview deployments, package publishing, paid testing, load tests or credential changes.
- Draft DTCG specifications, unverified market statistics, and manual JAWS/NVDA/VoiceOver certification.
