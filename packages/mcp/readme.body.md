## Usage

The quickest way is from your project root — it writes the config and keeps any other servers:

```sh
npx cascivo mcp init                  # Claude Code (.mcp.json)
npx cascivo mcp init --client cursor  # .cursor/mcp.json   (also: --client vscode)
```

Or add it to your MCP client configuration by hand:

```json
{
  "mcpServers": {
    "cascivo": {
      "command": "npx",
      "args": ["-y", "@cascivo/mcp"]
    }
  }
}
```

The server speaks the MCP stdio transport. It is **self-contained**: the registry, token catalog, variant matrix, component context, marketplace catalog, and A2UI schemas are all bundled with the package, so discovery, token, and validation tools work offline — hosted data is only fetched as a fallback. Local, fetched and environment JSON payloads are parsed at the trust boundary: malformed shapes fail with source/path-specific errors instead of being cast into valid-looking data, while unknown fields remain available for forward compatibility. Override the registry with the `CASCIVO_REGISTRY_PATH` environment variable; add extra registries via `CASCIVO_REGISTRIES` (the older `CASCADE_REGISTRIES` is still read as a fallback).

## Tools

### Discovery

| Tool                | Input                                    | Returns                                                                                                                                                                                                                                                                                       |
| ------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_registries`   | `{}`                                     | Available registries: the cascivo directory plus any configured via `CASCIVO_REGISTRIES`                                                                                                                                                                                                      |
| `list_components`   | `{ category?, type?, verbose? }`         | One row per entry (`name, category, type, description, aliases`), filterable by category and entry type; `verbose` returns full manifests                                                                                                                                                     |
| `get_component`     | `{ name, registry?, compact?, target? }` | The full manifest (props, states, tokens, a11y, examples) — optionally from an external registry; `compact` returns props, one example and a11y only; `target: "html"` returns the `cv-*` contract classes and anatomy and, where one exists, the custom element's tag, attributes and events |
| `search_components` | `{ query, registry?, verbose? }`         | Ranked search (name > alias > tag > description, word boundaries), same slim rows; `verbose` returns full manifests                                                                                                                                                                           |
| `get_context`       | `{ name }`                               | Intent, whenToUse/whenNotToUse, and authoring guidance for one component                                                                                                                                                                                                                      |
| `select_component`  | `{ need }`                               | Heuristic ranking of components for a natural-language need, with scores and reasons                                                                                                                                                                                                          |
| `list_guides`       | `{}`                                     | The concept-guide slugs `get_guide` reads                                                                                                                                                                                                                                                     |
| `get_guide`         | `{ slug, section? }`                     | One guide. A guide over 12 KB returns its intro and heading index; `section` (heading text or anchor, case-insensitive) returns that part                                                                                                                                                     |

`category` is any category in the registry: `chart`, `display`, `feedback`, `inputs`, `layout`, `navigation`, `overlay`.

`list_components` and `search_components` return slim rows by default since 0.13: the full manifests for every entry were about 1.2 MB, more than an agent can read. Pass `verbose: true` for the old shape, or call `get_component` for the one you picked. Every tool that takes a component name resolves it the same way (`data-table`, `DataTable`, `charts/line-chart`, an alias), and a miss lists the nearest names.

An input outside its valid set is an error that lists the valid values, never an empty result: an unknown `get_tokens` group, `list_templates` category or tag, `get_guide` section, or `get_view_grammar` component, and a `validate_component` call with no source.

### A2UI

| Tool               | Input                    | Returns                                                                                                                                    |
| ------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `get_a2ui_catalog` | `{ version?, catalog? }` | The bundled catalog schema, ID and MIME type. `version` is `1.0` (default) or `0.9`; `catalog` is `cascivo` (default) or `basic`           |
| `validate_a2ui`    | `{ message, version? }`  | Official wire/catalog validation with deterministic paths. Accepts one envelope or an ordered array; validates without executing functions |

Four `a2ui://catalog/<version>/<catalog>.json` resources serve the same schemas offline. The `generate_a2ui` prompt grounds generation in the selected catalog and asks for validation before returning. Validation covers official envelopes, catalog props/functions, caller authorization and v1 composition across ordered messages without executing them. Inputs are capped at 1,000,000 bytes, 100 messages, 10,000 nodes and depth 50. This is a validation and correction loop, not exhaustive runtime conformance; the renderer README documents the current nested-async and regex dialect limits.

### Tokens & theming

| Tool                 | Input                                           | Returns                                                                                                                                                 |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_tokens`         | `{ group?, layer?, includeAliases?, summary? }` | The closed token catalog — canonical names only by default, so agents never hard-code values; `summary` returns counts per group and layer              |
| `get_variant_matrix` | `{ role?, theme?, summary? }`                   | Deterministic intent→token map (colour role + state slot) + every token resolved per theme; `summary` returns the themes and counts per role            |
| `create_theme`       | `{ primary, neutral, accent, name?, scheme? }`  | A custom theme as CSS (semantic token layer) generated from three colors; `scheme` is `light` (default), `dark`, or `both` (`<name>` and `<name>-dark`) |
| `search_icons`       | `{ query?, limit? }`                            | `@cascivo/icons` exports ranked by concept, foreign (Lucide/Radix) name or intent; omit `query` to list all, so agents never guess an import name       |

Every tool that takes a theme (`create_app`, `compose_app`, `get_variant_matrix`) offers the same {{count.themes}} first-party themes.

### Scaffold & validate

| Tool                      | Input                              | Returns                                                                                                                                                                          |
| ------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scaffold_view`           | `{ description, components? }`     | A validated starter `ViewConfig` + the bound-vocabulary `grammar` for its components, picked with `select_component`'s ranking; a `hint` instead of a guess when nothing matches |
| `validate_view`           | `{ config, target? }`              | Validation errors (renderable component, prop type, a bad enum value, refs) with exact paths, and a warning per unknown prop                                                     |
| `render_view_as_markdown` | `{ config, data? }`                | What the view says, as Markdown — rendered by the real components (needs `@cascivo/render` installed in the project)                                                             |
| `get_view_grammar`        | `{ components?, detail? }`         | Generation prompt (format rules + bound vocabulary) for valid `ViewConfig` JSON; `detail` adds the vocabulary as JSON                                                            |
| `validate_component`      | `{ tsx?, css?, name? }`            | Static structural-invariant check of generated source (banned hooks, off-scale breakpoints, missing CSS fallbacks, hallucinated tokens)                                          |
| `scaffold_flow`           | `{ description, steps?, layout? }` | Starter nodes/edges + ready-to-paste `<Flow />` JSX (from `@cascivo/flow`) for a diagram                                                                                         |
| `scaffold_page`           | `{ description, components? }`     | **Deprecated** — use `scaffold_view`; still returns a JSX scaffold plus the `scaffold_view` output                                                                               |

### Templates

| Tool             | Input                                            | Returns                                                                          |
| ---------------- | ------------------------------------------------ | -------------------------------------------------------------------------------- |
| `list_templates` | `{ category?, tag?, framework?, verifiedOnly? }` | Marketplace templates (whole-page compositions) from the catalog                 |
| `get_template`   | `{ name }`                                       | One template: its components, install command, demo link, and screenshots        |
| `add_template`   | `{ name, cwd? }`                                 | Installs a template (components + page/fixture files) by running the cascivo CLI |

### Project

| Tool             | Input                                                                                                    | Returns                                                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `add_to_project` | `{ names?, name?, outputDir?, cwd? }`                                                                    | Runs one `cascivo add <names…>` as a child process                                                                                                                              |
| `create_app`     | `{ name, framework?, runtime?, examples?, auth?, theme?, sections?, template?, workspace?, cwd? }`       | Scaffolds a full app (shell + side nav + any first-party theme) via `cascivo create`: `react-vite` (default), `astro`, or `cloudflare` (client app + API on one Worker)         |
| `compose_app`    | `{ name, pages: [{ title, block? }], framework?, theme?, runtime?, examples?, auth?, workspace?, cwd? }` | Writes a whole app from a blueprint via `cascivo create --from`: each page renders a registry block, wired into the routes and side nav                                         |
| `list_blocks`    | `{}`                                                                                                     | The blocks a `compose_app` page can render, one line each                                                                                                                       |
| `lint_email`     | `{ html, checkLinks?, cwd? }`                                                                            | Runs `cascivo email lint` on rendered email HTML: unsupported client features and dead links (`#`, `{{merge tags}}`, `example.com`). Needs `@cascivo/email` in `cwd`            |
| `design_plan`    | `{ brief, format?, cwd? }`                                                                               | Runs `cascivo design plan`: one page archetype with slots, components, states and rules, as `.cv` text or ViewConfig JSON. Needs `@cascivo/design` in `cwd`                     |
| `design_check`   | `{ target, max?, cwd? }`                                                                                 | Runs `cascivo design check` on a URL or `.html` file: 0-100 score and one line per finding with its fix. Needs `@cascivo/design` and `playwright` in `cwd`                      |
| `deploy_preview` | `{ cwd }`                                                                                                | Publishes a `cloudflare` app to a temporary Cloudflare account with no sign-up. Returns a public URL and a claim URL; the deployment is deleted after 60 minutes unless claimed |

The tools that run the CLI (`add_to_project`, `add_template`, `create_app`, `compose_app`) run `npx -y cascivo@<version>`, pinned to the CLI version this server was built with. They run asynchronously, so a long install does not block other tool calls, and stop a run after 5 minutes (10 for `create`) with an error saying so. Every `cwd` must be an absolute path to an existing directory; anything else is refused before the CLI starts.

Every tool carries MCP annotations (`readOnlyHint`, `destructiveHint`, `openWorldHint`). Only these four and `deploy_preview` are not read-only; `add_to_project` and `add_template` are marked destructive because `cascivo add` overwrites a file that is already there.

### Bound-vocabulary generation (anti-hallucination)

`get_view_grammar` derives — from the `component.meta.ts` manifests — a **system
prompt** plus a compact **allowed-vocabulary grammar** (each component → its
props → enum/size/variant values) for emitting valid `ViewConfig` JSON rendered
by `@cascivo/render` `<CascivoView />`. This is [OpenUI](https://openui.com)'s
"generate the system prompt from the component library" mechanism (see
[`ROADMAP-V40.md`](https://github.com/cascivo/cascivo/blob/main/docs/internal/ROADMAP-V40.md)):
because the grammar is **derived**, not authored, an LLM is structurally
prevented from inventing components, props, or enum values, and the grammar can
never drift from the components. It lists only the components `<CascivoView />`
can render, because the renderer draws an unknown name as nothing. Pair it with
`validate_view` (which also checks prop types/enums, and refuses a real component the
renderer cannot draw) as the enforcement backstop.

```ts
import { buildGenerationPrompt, loadRegistry } from '@cascivo/mcp'

const prompt = buildGenerationPrompt(loadRegistry(), { components: ['Badge', 'Button'] })
// → use as the system prompt; the model can only emit Badge/Button with their real props.
```

## Programmatic use

```ts
import { createServer } from '@cascivo/mcp'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

const server = createServer({ registryPath: './registry.json' })
await server.connect(new StdioServerTransport())
```

The pure helpers (`listComponents`, `getComponent`, `searchComponents`, `generateThemeCss`, `scaffoldPage`, `buildGrammar`, `buildGenerationPrompt`, `loadRegistry`) are exported too, so the registry can be queried without spinning up the protocol.
