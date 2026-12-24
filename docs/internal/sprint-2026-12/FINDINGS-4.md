# Sprint 2026-12: findings, round 4

Study session 4, 2026-12-24, on `main` at `5db4e60b`. This round verified the earlier plans against
current source, ran the repository gates, and checked current primary-source standards. It does not
repeat the 74 tasks already delivered in rounds 1–3.

## What is already strong

- The component architecture is unusually mature: 152 component directories, generated manifests and
  schemas, signals, layered CSS, native dialog/popover primitives, WCAG/APG guards, visual baselines,
  packed-consumer checks, and a 76-gate `ready` runner.
- Rounds 1–3 delivered the large CLI/MCP response-size, bundle, keyboard, runtime, onboarding and
  gate-wiring fixes. Current source contains the derived registry type enums, tool annotations,
  safe chart extrema, cached formatters, and the gate parity test.
- `@cascivo/render/a2ui/v0_9` already has a React-free store, signal-granular rendering, two-way
  bindings, catalog validation, URL/gesture checks, render limits and error boundaries. This is the
  right base to extend, not replace.

## Confirmed gaps on current `main`

| ID | Sev | Finding | Evidence |
| --- | --- | --- | --- |
| A2 | H | A2UI v1.0 is now the current specification (updated 2026-12-15), but cascivo exports only v0.9. v1 changes envelopes, reserved `@` keys, identifiers, initial surface payloads, mixed catalogs, accessibility and bidirectional function RPC. | `packages/render/src/a2ui-v0_9.ts`; https://a2ui.org/specification/v1.0-a2ui/ |
| S1 | H | Agent/fetched JSON is still cast rather than parsed at several trust boundaries: MCP registry/context/token/variant/icon/template loaders, render's registry loader, and both JSON playgrounds. | `packages/mcp/src/{registry,context,tokens,variants,icons,templates}.ts`; `packages/render/src/registry-data.ts`; `apps/site/src/pages/PlaygroundPage.tsx:48`; `apps/examples/json-playground/src/App.tsx:16,28` |
| S2 | H | `validateView` checks many values but not the complete node envelope (version, props/bind/events/children shapes), and offers no parsing API that returns a validated `ViewConfig` or actionable aggregate errors. | `packages/render/src/validate.ts`; `packages/render/src/cascivo-view.tsx` |
| D1 | M | Fifteen web themes ship, but public source comments, ROADMAP, site metadata and the MCP README still say twelve; the themes README's explicit list omits `night`, `graphite` and `graphite-dark`. Email/TUI subset counts are intentionally different. | `packages/themes/src/all.css`; `packages/mcp/src/cli-args.ts`; `packages/themes/readme.body.md`; `packages/react/src/index.ts`; `packages/mcp/readme.body.md` |
| D2 | M | `code-snippet` still uses `console.error` instead of the shared development-only `devWarn`, the one partial left from round 3. | `packages/components/src/code-snippet/code-snippet.tsx:94-102`; `packages/core/src/dev.ts` |
| G1 | M | The open Agent Skills format now has explicit frontmatter, naming, description and progressive-disclosure rules, but the repo has no gate for them. Some descriptions do not say when to use the skill. | https://agentskills.io/specification; `skills/*/SKILL.md` |
| V1 | M | Fresh-package test behavior still needs an explicit consumer-shaped check; the full monorepo build can hide undeclared task dependencies. | `docs/internal/sprint-2026-12/FINDINGS-3.md` V5; `packages/charts/vite.config.ts` |

## Branch resolution and residual limits

- A2/S1/S2/D1/D2/G1 are implemented on the task branch with focused regression tests. A2UI v0.9 remains unchanged beside the new v1.0 entry.
- V1 reproduced before the fix: removing `packages/core/dist` and `packages/i18n/dist` made `vp run @cascivo/charts#test` fail 52 files on unresolved `@cascivo/core`. The charts test is now a Vite Task with `dependsOn: [{ task: 'build', from: 'dependencies' }]`; the same clean run builds both dependencies and passes 73 files / 613 tests.
- No failing reproduction was obtained for controlled DatePicker updates, RadioCardGroup manifest identity or Modal trigger semantics, so those components were not changed speculatively.
- The full core/components runs exposed a jsdom 31 test-boundary regression: synthetic mouse events have no active pointer, so pointer capture threw before drag listeners attached. Stubbing capture only in the drag test setups restored core 191/191 and components 2817/2817 without changing production drag code.
- A2UI v1.0 is not claimed as exhaustively conformant. Representative actual renderer emissions are checked against official schemas, not a complete official conformance corpus. Arbitrary nested async custom handlers in embedded UI/action pipelines remain incomplete. The regex function uses a simplified safety dialect and a 256-character input cap rather than every advanced v1 backtracking rule and the specification's 4,096-code-point value allowance. These limits are documented in the render/MCP READMEs, generated agent guidance and `cascivo-agent-ui` skill.
- The first full bundle gate measured MCP at 34.3 KB gzip and render at 42.6 KB across nine chunks. MCP's packed artifact already imports AJV externally; an attempted additional Vite external setting produced byte-identical output and was reverted. The ceilings are now 36 KB for MCP's official validation/payload schemas and 45 KB for render's new v1 entry plus shared wire/RPC/composition runtime. Render's figure is a whole-tree ceiling, not per-app cost; its v1 entry alone is 8.8 KB gzip and v0.9 remains separate.

## Current prior art and standards that change the plan

- **A2UI v1.0** is current. Keep v0.9 as a versioned compatibility surface and add v1.0 beside it;
  do not rewrite `ViewConfig`, which remains the human authoring format.
- **W3C WCAG 2.2 and the ARIA APG** remain the accessibility baseline. Native platform behavior is
  preferred, but keyboard focus, accessible names, target size and modal isolation still require
  explicit tests; automation alone is not a conformance claim.
- **MCP (2026-07-28)** calls for validated inputs/outputs, deterministic tool metadata, actionable
  tool execution errors, timeouts and human confirmation for sensitive operations. Tools, resources
  and prompts are complementary discovery surfaces.
- **Agent Skills** uses small metadata, progressive disclosure and focused reference files. Skill
  frontmatter and directory names should be checked mechanically.
- **DTCG Format Module 2025.10** is the stable version to target; the later drafts page explicitly
  says not to implement it. The existing 2025.10 export should be retained and conformance-tested,
  not migrated to a draft.

## Delivery constraint

This session exposes no child-session/subagent tools and neither requested `superpowers` nor
`caveman` is in its available skill catalog. Work therefore stays in one session on the remote
`vibe/state-of-art-ui-c63ff0` branch and results in one PR. No external deployment, paid service,
secret or human-only AT certification is part of the implementation.
