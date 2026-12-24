---
name: cascivo-agent-ui
description: Generate, validate, stream and render agent-declared UI with cascivo ViewConfig or A2UI v1.0, using bound catalogs and path-specific correction loops. Use when an agent or MCP client must produce JSON UI, handle A2UI messages, or render untrusted declarative payloads safely.
---

# cascivo-agent-ui

Use declarative UI for agent output. Never emit executable component code or evaluate expressions from a payload.

## Choose the format

- **ViewConfig**: the app uses `<CascivoView>` or `cascivo generate` and needs owned React source. Use `get_view_grammar`, `scaffold_view`, then `validate_view`.
- **A2UI v1.0**: the agent and renderer exchange versioned protocol messages, including streaming updates and function RPC. Use `@cascivo/render/a2ui/v1_0`.
- **A2UI v0.9**: only for an existing v0.9 integration. Do not mix v0.9 and v1.0 envelopes.

## Generate and correct A2UI

1. Call `get_a2ui_catalog` with `version: "1.0"` and the required `catalog` (`cascivo` or `basic`). Use only components, props and functions in that catalog; do not rely on training-data memory.
2. Emit `createSurface` before updates for each surface. Keep component IDs unique, parent/child relationships valid, and data-model writes ordered after the surfaces they target.
3. Call `validate_a2ui` with one envelope or the complete ordered array. Fix every reported path and validate again. Validation does not execute functions.
4. For a local ViewConfig boundary, call `parseViewConfig(untrusted)` before storing or rendering it. Return `ViewConfigError.errors` to the agent for correction.

## Render A2UI v1.0

```tsx
import {
  A2uiV1Surface,
  createA2uiV1Store,
  defaultCatalogs,
  defaultCatalogSpecs,
} from '@cascivo/render/a2ui/v1_0'

const store = createA2uiV1Store({ catalogs: defaultCatalogSpecs })
const errors = store.apply(untrustedMessage)
const outgoing = store.drainMessages() // transmit these to the agent

;<A2uiV1Surface
  store={store}
  surfaceId="main"
  catalogs={defaultCatalogs}
  onAction={(message) => sendToAgent(message)}
/>
```

Apply incoming `agentFunctionResponse` envelopes with `store.apply`. Drain and transmit outgoing messages after every apply. Keep function authorization in the catalog; never add a default-open handler. URL opening requires a direct trusted user gesture.

For JSONL or SSE, use `parseJsonLines` or `parseJsonSSE` from `@cascivo/data`, then `applyA2uiV1Stream(store, messages)`. Process each result's `errors` and `outgoing` messages. Stop iteration on cancellation; the parsers enforce byte limits and cancel the body reader.

## Safety and current limits

- Treat every payload, catalog and response as untrusted. Preserve path-specific errors and enforce the documented byte/node/depth/pending-call limits.
- Do not claim exhaustive A2UI v1.0 conformance from schema tests alone.
- Arbitrary nested async custom handlers in embedded UI/action pipelines are not fully implemented.
- The current regex function uses a simplified safety dialect and a 256-character input cap, not the full advanced v1 backtracking rules or 4,096-code-point allowance. Reject unsupported cases rather than guessing compatibility.
