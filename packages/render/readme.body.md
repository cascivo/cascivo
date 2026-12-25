A runtime that turns a plain **JSON config into live cascivo UI**. `CascivoView` takes a `ViewConfig` object and renders the real components — so AI agents (and no-code tooling) can emit data instead of writing TSX.

## Usage

A `ViewConfig` is named regions of component nodes; each node names a component (`component`), plus optional `props`, `children`, data bindings, and event wiring:

```tsx
import { CascivoView, type ViewConfig } from '@cascivo/render'

const view: ViewConfig = {
  view: {
    regions: {
      main: [
        {
          component: 'Card',
          children: [
            {
              component: 'Badge',
              props: { variant: 'secondary' },
              bind: { children: '$data.count' },
            },
            {
              component: 'Button',
              props: { variant: 'primary' },
              children: 'Invite',
              events: { onClick: '$actions.invite' },
            },
          ],
        },
      ],
    },
  },
}

export function App() {
  return (
    <CascivoView
      config={view}
      data={{ count: 42 }}
      actions={{ invite: () => console.log('invite') }}
    />
  )
}
```

The JSON stays fully serializable: live values come from the host via `bind` (`"$data.users.active"` resolves a dot-path into the `data` prop) and handlers via `events` (`"$actions.invite"` looks up the `actions` prop) — never from the config itself. Strings can be i18n refs (`{ "$t": "catalog.key" }`), resolved through `@cascivo/i18n`. `config` also accepts a `Signal<ViewConfig>`, so a view can be swapped live.

Nodes resolve against a built-in component map of 74 cascivo components (Button, Card, Badge, Input, Select, Modal, Tabs, DataTable, Form, …) — see `component-map.ts` for the full list.

### Your own components, and charts

Pass `components` to render names beyond the built-in set: charts, or your app's own components. They are looked up before the built-ins, the validator accepts them, and their props are passed through unchecked:

```tsx
import { Kpi, LineChart } from '@cascivo/charts'

;<CascivoView config={view} data={data} components={{ Kpi, LineChart }} />
```

`@cascivo/render` does not depend on `@cascivo/charts`, so only an app that renders charts installs it. Validate such a view with the same names: `validateView(view, { components: ['Kpi', 'LineChart'] })`, and read it as Markdown with `viewToMarkdown(view, { components: { Kpi, LineChart } })`.

## Validation

Every render validates first. Invalid configs **throw** by default with exact paths; pass `onInvalid="render"` to show errors inline instead (playground mode). `validateView` is exported for validating before rendering:

```ts
import { parseViewConfig, validateView } from '@cascivo/render'

const { valid, errors } = validateView(view) // errors: { path, message }[]
const checked = parseViewConfig(untrustedJson) // returns ViewConfig or throws ViewConfigError
```

Use `parseViewConfig` at an untrusted JSON boundary, before storing or rendering the result. `ViewConfigError.errors` contains every path-specific problem. Unknown components (with a did-you-mean hint), malformed nodes, unsafe URLs and prop values that don't match the generated per-component prop schemas are reported with exact paths, so generated views fail loudly rather than rendering garbage.

On a server, import it from `@cascivo/render/validate`. That entry has no React and no components, only the validator and the prop schemas it checks against, so it runs in a Cloudflare Worker, an edge function or a Node script:

```ts
import { validateView } from '@cascivo/render/validate'

// In an AI tool: hand the errors back to the model, which fixes them and calls again.
const { valid, errors } = validateView(modelOutput)
```

`cascivo create --framework cloudflare --example agent` builds an assistant around exactly this: the Worker validates each view the model produces, and the page renders it with `<CascivoView>`.

Pair it with the MCP server's bound-vocabulary grammar (`get_view_grammar`) and `scaffold_view` for the full anti-hallucination loop: the model can only emit components and props that exist, and `validateView` is the enforcement backstop. `cascivo generate <config.json>` converts a validated `ViewConfig` into owned TSX when you want to graduate from JSON to source.

## Component catalog

The renderable vocabulary is also published as data, generated from the same manifests the validator uses, so other tools can target cascivo without importing React:

```ts
import catalog from '@cascivo/render/schema/catalog.v1.json' with { type: 'json' }
import a2uiV1 from '@cascivo/render/schema/a2ui/v1_0/catalog.json' with { type: 'json' }
import a2uiV09 from '@cascivo/render/schema/a2ui/v0_9/catalog.json' with { type: 'json' }
```

- `schema/catalog.v1.json` is the protocol-neutral catalog: one entry per renderable component.
- `schema/a2ui/v1_0/catalog.json` is the current [A2UI](https://a2ui.org) v1.0 custom catalog. Its ID is `https://cascivo.com/a2ui/v1_0/catalog.json`.
- `schema/a2ui/v0_9/catalog.json` retains the v0.9 compatibility catalog at `https://cascivo.com/a2ui/v0_9/catalog.json`.

Every prop of a component is sorted into one of four kinds:

| Kind      | Meaning                                                                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `props`   | Data props, each with a JSON Schema                                                                                                                  |
| `slots`   | Child content, with arity `one` or `many` (`text: true` when it also takes a string, as `children` does; `implicit: true` when inferred from source) |
| `events`  | Callbacks an agent can wire to an action                                                                                                             |
| `omitted` | Props that cannot cross the wire (functions, DOM refs), with the reason                                                                              |

`validateView` also checks the shape of object and array props, such as `DataTable` `columns`: nested fields by presence and type, so an unknown nested field is allowed.

Regenerate all three files with `pnpm regen` (or `pnpm schema:generate && vp check --fix`); CI fails when the committed files drift from the manifests. `pnpm schema:check` runs the generator unit tests.

## Render A2UI

Both protocol entries render [A2UI](https://a2ui.org) messages with cascivo components and hold state in signals, so a data change re-renders only the nodes bound to it. Use v1.0 for new integrations; v0.9 remains available for existing agents.

### A2UI v1.0

```tsx
import {
  A2uiV1Surface,
  createA2uiV1Store,
  defaultCatalogs,
  defaultCatalogSpecs,
} from '@cascivo/render/a2ui/v1_0'

const store = createA2uiV1Store({ catalogs: defaultCatalogSpecs })
const errors = store.apply(untrustedMessage) // validates before changing state
// Transmit store.drainMessages() to the agent after every apply; apply its
// agentFunctionResponse envelopes with store.apply(response).

export function Agent({ send }: { send: (message: unknown) => void }) {
  return <A2uiV1Surface store={store} surfaceId="main" catalogs={defaultCatalogs} onAction={send} />
}
```

The v1 entry supports mixed catalogs, initial data plus components, explicit-null deletion, composition constraints, accessibility metadata, checks, and correlated bidirectional function RPC. Function calls are authorized by the catalog; `openUrl` additionally requires a direct trusted user gesture. Pending calls and cached results are bounded, and `DEFAULT_A2UI_V1_LIMITS` exposes the transport, traversal and expression limits.

For JSONL or SSE transports, parse the byte stream with `parseJsonLines` or `parseJsonSSE` from `@cascivo/data`, then pass the resulting `AsyncIterable` to `applyA2uiV1Stream(store, messages)`. Each yielded result contains the validation errors and outgoing renderer messages for that input message. The parsers enforce byte limits and cancel their reader when iteration stops early. The v1 wire MIME type is `application/a2ui+json`.

### A2UI v0.9 compatibility

`@cascivo/render/a2ui/v0_9` retains the earlier envelope and API. It is our own renderer, not `@a2ui/react`: that package brings lit, zod, a second signals store and custom elements.

```tsx
import {
  A2uiSurface,
  createA2uiStore,
  defaultCatalogs,
  defaultCatalogSpecs,
} from '@cascivo/render/a2ui/v0_9'

const store = createA2uiStore({ catalogs: defaultCatalogSpecs })

// Feed it each message the agent sends, already parsed from JSON. `apply` never throws and
// returns the errors to send back to the agent.
export const feed = (raw: unknown) => store.apply(raw)

export function Agent({ send }: { send: (action: unknown) => void }) {
  return <A2uiSurface store={store} surfaceId="main" catalogs={defaultCatalogs} onAction={send} />
}
```

The entry has no `'use client'`; in React Server Components apps import `A2uiSurface` from a client module.

#### v0.9 catalogs

- The **cascivo catalog** (`cascivoCatalog`, spec `cascivoCatalogSpec`, id `A2UI_CATALOG_ID`) lets an agent target real cascivo components, the same vocabulary `validateView` checks.
- The **basic catalog** (`basicCatalog`, spec `basicCatalogSpec`, id `BASIC_CATALOG_ID`) is A2UI's standard set, drawn with cascivo components.

A surface uses the catalog its `createSurface` message names; the store only knows the catalogs passed to `createA2uiStore`, so inline catalogs are refused.

#### v0.9 WebMCP

`registerViewTools(store, { allow, onAction? })` from `@cascivo/render/a2ui/v0_9` registers `view_snapshot` and
`view_act` on `document.modelContext` for the store's surfaces and returns an unregister function (`undefined` when
WebMCP is absent). `allow` is required and runs per call: there is no default-open mode.

#### v0.9 security and limits

- Every message is validated against the catalog spec before it reaches state; a bad one becomes an `A2uiErrorMessage`, never an exception.
- URLs that reach `href`, `src` or `window.open` are checked, and unsafe ones are dropped.
- A value bound in from the data model, or computed by a function, is checked against the prop's schema when it renders; one that does not fit is dropped and reported as `RENDER_ERROR`. `{$t}` translation refs are refused: an agent cannot know the host's i18n keys.
- `openUrl` runs only as an action's top-level `functionCall`, and only when its handler gets a trusted click, key or pointerup event on the control (and, where the browser has `navigator.userActivation`, while it is active). An action the agent triggers, such as closing a Modal by writing its `open`, cannot open a page, and nor can an `openUrl` nested in another call or an event's context; the spec refuses it anywhere else. A custom adapter passes `action(prop)` as the handler itself, so the event reaches it.
- Each component renders inside an error boundary: one that throws (an adapter of your own too) renders nothing and reports `RENDER_ERROR` once, and the rest of the surface and the host keep rendering. The next data-model write retries it. A cascivo component whose required prop has no data yet renders a Skeleton until it arrives.
- An action's `a2uiClientDataModel` carries only the acting surface's data model, never another agent's.
- `createA2uiStore({ limits })` overrides `DEFAULT_A2UI_LIMITS`: surfaces, components, id length, data nodes, render depth and `maxRenderNodes` (default 20000, so shared ids cannot fan a tree out exponentially).
- The `regex` function refuses patterns with more than 2 quantifiers (an exact `{n}` does not count), repeat counts above 99, backreferences, nested quantifiers, and values over 256 characters.

#### v0.9 custom adapters

An `A2uiAdapter` receives an `AdapterInput` (`component`, `prop`, `slot`, `children`, `resolve`, `typeOf`, `componentOf`, `writer`, `action`, `failingChecks`, `report`). Call `slot()` and `children()` at most once each, synchronously while the adapter runs, and place each returned node once. Later calls render nothing, because the render-node budget counts every node.

### Current v1.0 conformance limits

The v1 entry checks representative actual renderer emissions against the official schemas; that is not an exhaustive official conformance corpus or a claim of complete v1.0 conformance. Arbitrary nested async custom handlers in embedded UI/action pipelines are not fully implemented. The `regex` function currently uses a simplified safety dialect and a 256-character input cap: it does not implement every advanced v1 backtracking rule or the specification's 4,096-code-point value allowance. Treat unsupported regex and nested async cases as unsupported rather than inferring compatibility from the official-schema validation tests.
