<p align="center">
  <a href="https://cascivo.com/examples/pulse">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://cascivo.com/hero/pulse-dark.webp">
      <img src="https://cascivo.com/hero/pulse-light.webp" width="880" alt="The pulse example app — an observability dashboard with KPI cards, SLO meters and latency charts, built only from cascivo components">
    </picture>
  </a>
  <br>
  <sub><a href="https://cascivo.com/examples/pulse">pulse</a> — an observability dashboard built only from cascivo components. More example apps — deployments, payments, trading, an issue tracker — live in <a href="apps/examples"><code>apps/examples</code></a>.</sub>
</p>

## What is cascivo?

cascivo is an open-source React design system built on **modern web standards** instead of build-time tooling. Components are styled with pure CSS (`@layer`, `@container`, `:has()`, custom properties — no Tailwind, no CSS-in-JS), made interactive with **Preact Signals + a micro-FSM** instead of `useState`/`useContext`, and shipped with a **machine-readable manifest** so AI agents can select, configure, and verify them.

You own the code. Like shadcn/ui, components are copy-pasted into your project via the CLI — but unlike shadcn, there is no Tailwind dependency and no utility-class soup, just tokens and CSS modules you can read and edit. Prefer a normal dependency? [`@cascivo/react`](packages/react) ships every component prebuilt.

## Highlights

- **{{count.components}} registry entries, one token system** — {{count.standalone}} standalone components (inputs, display, overlay, navigation, layout, feedback), {{count.charts}} charts, {{count.layouts}} layouts, plus page blocks, sections and flow-diagram parts. Every entry installs with `cascivo add`.
- **Interactive behavior included, not DIY** — dropdowns, menus, context menus, comboboxes, command palettes (⌘K), multi-selects, and tabs ship with keyboard navigation (arrow keys, Home/End, typeahead), focus trapping, and outside-click dismissal already wired, via native `<dialog>`/Popover APIs and `@cascivo/core` primitives (`useRovingFocus`, `FocusScope`, `DismissableLayer`, `useTypeahead`). Nothing to hand-roll or pair with a separate headless library.
- **Data viz out of the box** — `@cascivo/charts` ships {{count.charts}} chart types (line, area, bar, sparkline, KPI, heatmap, and more) on a shared scale/shape/decimation engine, token-scaled to match your theme. Pre-built dashboard blocks (`dashboard-charts`, `stats-cards`) and five full example apps (deploy/pulse/trade/pay/track) show them composed into real consoles.
- **Email that matches your product** — `@cascivo/email` renders transactional mail from the same {{count.themes}} themes, resolved to literal sRGB because no email client supports a custom property. Table-based layout, inline styles, a derived plain-text part, and a conformance lint that reads the rendered document against a vendored Can I email matrix and fails the build on anything Outlook Windows cannot render.
- **Modern CSS only** — `@layer` for predictable cascade, `@container` for slot-aware responsiveness, `:has()` for stateful styling. No Tailwind, no runtime style injection.
- **Signal-driven interactivity** — fine-grained Preact Signals + a micro-FSM update precise DOM nodes with zero unnecessary React re-renders. RSC-compatible (`"use client"` preserved).
- **Beautiful by default** — {{count.themes}} first-party themes (light, dark, warm, midnight, pastel, brutalist, corporate, terminal, cyberpunk, and more), applied via `data-theme` on any container, scoped to any subtree.
- **Three-level tokens** — primitive → semantic → component. Themes remap the semantic layer; you override component tokens for per-brand adaptation with no rebuild.
- **AI-first context layer** — every component ships a `<name>.meta.ts` manifest (e.g. `button.meta.ts`); an MCP server, Claude Code skills, a closed-set token catalog, and `cascivo audit --ai` let agents generate against real props and have their output checked.
- **Earned accessibility** — WCAG 2.2 AA + APG-conformant, verified by an axe sweep over every story that gates each pull request; CVD-safe chart palettes (Okabe-Ito, oklch); keyboard-navigable chart tooltips with `aria-live`; screen-reader announcements checked nightly in CI with NVDA and VoiceOver, results published per component on the [accessibility page](https://cascivo.com/accessibility) (manual sessions, including JAWS, still pending).
- **Mobile-first & RTL-ready** — fluid type, container queries, CSS logical properties, ≥44px touch targets, and zero overflow from 320–414px.
- **Open registry** — publish your own components and host your own registry; install from any registry with `cascivo add owner/repo/component`.
- **Templates & marketplace** — install whole-page compositions (a page + its components + fixtures) you own and adapt with `cascivo add @ns/<template>`; a backend-free, GitHub-hosted, community-contributed catalog.

## Quick Start

```sh
# Scaffold a complete app — Vite + React, app shell, side nav, and a theme
npx cascivo create my-app

# …or add cascivo to an existing project, then copy components in
npx cascivo init
npx cascivo add button card dialog
```

```tsx
import '@cascivo/themes/all' // tokens + base typography + light & dark
import { Button, Card, CardContent } from '@/components/cascivo'

export function App() {
  return (
    <main data-theme="light">
      <Card>
        <CardContent>
          <Button>Get started</Button>
        </CardContent>
      </Card>
    </main>
  )
}
```

Prefer a prebuilt dependency? `pnpm add @cascivo/react @cascivo/themes @preact/signals-react` and import from `@cascivo/react`. See the [`@cascivo/react`](packages/react) README for the full setup.

### Start on Cloudflare

This is a client-rendered app plus its API, running as one Cloudflare Worker. It includes file routes and a typed Worker API from [`@cascivo/app`](packages/app).

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cascivo/cascivo/tree/main/starters/cloudflare)

```sh
npm create cascivo@latest my-app -- --framework cloudflare     # or: npx cascivo create my-app --framework cloudflare
npm create cloudflare@latest my-app -- --template cascivo/cascivo/starters/cloudflare
npm run deploy:preview   # no Cloudflare account needed: prints a public URL and a claim link
```

The button and the `create cloudflare` template both use [`starters/`](starters). Those projects are generated by `cascivo create`, so they cannot drift from it.

Two more starters add one page each. [`cloudflare-board`](starters/cloudflare-board) is a multiplayer board on a Durable Object. [`cloudflare-agent`](starters/cloudflare-agent) is an AI assistant on Cloudflare's Agents SDK that answers with real cascivo components, each view validated against the component manifests before it renders:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cascivo/cascivo/tree/main/starters/cloudflare-agent)

### Versioning and stability

The runtime packages are on **`1.x` and covered by semver** — no covered API is removed or changed outside a major ([the contract](docs/UPGRADING.md#the-stability-contract)). The packages that share `@cascivo/core` (`core`, `react`, `charts`, `editor`, `flow`, `i18n`, `storage`, `ai`, `text`, `render`) release **in lockstep** at one version; pin them all to the same number. `tokens`, `themes`, `icons` and the `cascivo` CLI are also `1.x` on their own version lines. Tooling that is still settling — `@cascivo/mcp`, `registry`, `docspack`, `email`, the ESLint packages, `vite-plugin`, `platform` — stays on `0.x` and says so on npm.

Pin exact versions (no `^`). Before any upgrade run **`cascivo doctor --drift`** — it reads [`breaking-changes.json`](https://cascivo.com/breaking-changes.json), published per package and machine-readable, and reports what changed under you. Details in [UPGRADING.md](docs/UPGRADING.md).

## AI / Context layer

cascivo ships both the **WHAT** (manifests, tokens, MCP) and the **WHY** (intent, boundaries, anti-patterns) so agents select from closed sets and their output is checkable:

- **`llms.txt`** — start here. [`https://cascivo.com/llms.txt`](https://cascivo.com/llms.txt) is the AI entry point: how to install (both paths + trade-offs), the guides, the MCP tools, and a categorized index linking each component's machine-readable docs.
- **`anti-slop-ui.md`** — one file that stops an agent's UI from looking generated, for any stack: [raw](https://cascivo.com/anti-slop-ui.md), [source](docs/ANTI-SLOP-UI.md), [evidence](docs/ANTI-SLOP-UI-RESEARCH.md).
- **Per-component AI docs** — `https://cascivo.com/llms/<name>.md` (props, examples, a11y, tokens) and `…/context/<name>.md` (when-to-use / when-not-to-use).
- **`context.json`** — intent, design boundaries, specs, and authoring rules in one machine-readable bundle.
- **`tokens.catalog.json`** — closed-set token catalog; every `--cascivo-*` property with its layer and resolved default.
- **Design-tool formats** — the tokens as W3C Design Tokens ([`@cascivo/tokens/dtcg`](packages/tokens), DTCG 2025.10 with a theme resolver) for Figma variables, Tokens Studio and Style Dictionary; a generated [`DESIGN.md`](DESIGN.md) for single-file tools; and Storybook's components manifest at [storybook.cascivo.com/manifests/components.json](https://storybook.cascivo.com/manifests/components.json).
- **`cascivo audit --ai`** — flags hard-coded values, invented props, and missing required wiring in generated code.
- **MCP server** ([`@cascivo/mcp`](packages/mcp)) — 32 tools:
  - _discover:_ `list_registries`, `list_components`, `search_components`, `get_component`, `select_component`, `get_context`, `list_guides`, `get_guide`, `list_blocks`
  - _A2UI:_ `get_a2ui_catalog`, `validate_a2ui`
  - _tokens & icons:_ `get_tokens`, `search_icons`
  - _scaffold:_ `create_app`, `create_theme`, `scaffold_page`, `scaffold_view`, `scaffold_flow`, `get_view_grammar`, `compose_app`
  - _ship:_ `deploy_preview` (a no-account Cloudflare preview with a claim link)
  - _verify:_ `validate_view`, `render_view_as_markdown`, `validate_component`, `get_variant_matrix`, `lint_email`, `design_plan`, `design_check`
  - _install:_ `add_to_project`, `list_templates`, `get_template`, `add_template`
- **Agent UI runtime** ([`@cascivo/render`](packages/render)) — validated `ViewConfig` parsing plus A2UI v1.0 and v0.9 renderers. The v1 entry supports mixed catalogs, bidirectional function RPC, composition checks and bounded JSONL/SSE streaming through `@cascivo/data`; current conformance limits are documented in the [render README](packages/render#current-v10-conformance-limits).

Set it up in one command — Claude Code by default, or `--client cursor` / `--client vscode`:

```sh
npx cascivo mcp init                 # writes .mcp.json, keeping any other servers
npx skills add cascivo/cascivo       # the cascivo agent skills, for any supported agent
```

Or point any MCP client at the server by hand:

```json
{
  "mcpServers": {
    "cascivo": { "command": "npx", "args": ["-y", "@cascivo/mcp"] }
  }
}
```

## Ecosystem

The cascivo registry model is open — anyone can publish components and host their own registry.

- **[Registry starter](apps/examples/registry-starter/)** — copy-paste template for publishing a third-party registry.
- **[Contributor guide](docs/CONTRIBUTING-REGISTRY.md)** — the full loop: write → build → host → list in the directory.
- **Install from any registry:** `cascivo add owner/repo/component-name`.
- **Migrating from shadcn/ui?** See [docs/MIGRATING-FROM-SHADCN.md](docs/MIGRATING-FROM-SHADCN.md).

### Static HTML from Rust (`cascivo-html`)

[`cascivo-html`](crates/cascivo-html) is a Rust library and CLI that turns agent-written `.cv` text into one deterministic, self-contained HTML file styled by real cascivo CSS (51 elements, seven SVG charts, `@brand` theming, embedded images and SVG). No React, no build step. Install: `cargo install cascivo-html-cli` (binary `cascivo-html`) or `cargo add cascivo-html`. Guide: [docs/USING-CASCIVO-HTML.md](docs/USING-CASCIVO-HTML.md); agent skill: [`skills/cascivo-html`](skills/cascivo-html/SKILL.md).

### Native windows from Rust (`cascivo-blitz`)

[`cascivo-blitz`](crates/cascivo-blitz) renders the same `.cv` text in a native window on the Blitz engine (Stylo, Taffy, Vello): no browser, no Dioxus. Signals and event handlers in Rust, plus native table sort, tabs, dialog and select. Install: `cargo add cascivo-blitz` (Rust 1.91+). Guide: [docs/USING-CASCIVO-BLITZ.md](docs/USING-CASCIVO-BLITZ.md).

### Terminal UIs from Rust (`cascivo-tui`)

[`cascivo-tui`](crates/cascivo-tui) is a ratatui toolkit: build a terminal UI from a node tree styled with cascivo class strings (`"col gap-1 p-1 border rounded text-accent"`), eleven widgets (table, list, tabs, input, modal, toasts, ...) and the twelve cascivo themes, and test it headless with `TestApp`. Install: `cargo add cascivo-tui` (Rust 1.88+). Guide: [docs/USING-CASCIVO-TUI.md](docs/USING-CASCIVO-TUI.md); agent skill: [`skills/cascivo-tui`](skills/cascivo-tui/SKILL.md).

### Static sites from Rust (`cascivo-web`)

[`cascivo-web`](crates/cascivo-web) builds a static site from Markdown, content collections and templates, with cascivo components in the Markdown. Locales, RSS, a sitemap, a live-reload dev server and `deploy` to Cloudflare Workers Static Assets. One Rust binary, no Node build: `cargo install cascivo-web`. Guide: [docs/USING-CASCIVO-WEB.md](docs/USING-CASCIVO-WEB.md).

### Dynamic apps from Rust (`cascivo-server`)

HTML first, htmx for partial updates: [`cascivo-server`](crates/cascivo-server) is an axum layer that renders `cascivo-web` templates per request (a page, or one block as the htmx fragment) with forms, sessions, CSRF, auth, a nonce CSP and SSE. [`cascivo-worker`](crates/cascivo-worker) runs the same app on Cloudflare Workers (KV sessions, D1, R2). Behaviour comes from [`@cascivo/elements`](packages/elements) (light-DOM `cv-tabs`, `cv-dialog`, `cv-toaster`, `cv-form`, plus `/htmx` glue) and, where a widget needs client state, a [`@cascivo/solid`](packages/solid) island, all on the [`@cascivo/css`](packages/css) class contract ([docs/CONTRACT.md](docs/CONTRACT.md)). Scaffold with `cascivo-web new my-app --dynamic --target native|workers|containers`. `pnpm dynamic:check` holds the budget: cascivo JS ≤ 15 KB gz per page (the starter measures 6.2 KB) and ≤ 10 KB per island (4.4 KB). Guide: [docs/USING-CASCIVO-SERVER.md](docs/USING-CASCIVO-SERVER.md); agent skill: [`skills/cascivo-server`](skills/cascivo-server/SKILL.md); example: [`apps/examples/solid-htmx`](apps/examples/solid-htmx).

### Templates & marketplace

Templates are whole-page compositions — a working page, the components it composes (`registryDependencies`), and its fixtures — that install through the same registry transport and that you own and adapt. The marketplace is a backend-free, GitHub-hosted, community catalog: registries are listed by PR, a CI job bakes a static `marketplace.json`, and a gallery renders it. A template is just a registry item with `type: "template"` — no parallel system.

- **Install a template:** `cascivo add @ns/<template>` (or `cascivo create my-app --template @ns/<template>`).
- **[Template starter](apps/examples/template-starter/)** — copy-paste starting point for publishing a template.
- **[Contributor guide](docs/CONTRIBUTING-TEMPLATES.md)** — author → build → host on GitHub → submit to the marketplace.
- **First-party seed templates:** [`dashboard`](templates/dashboard/), [`auth`](templates/auth/), [`landing`](templates/landing/).

## Repository structure

```
cascivo/
├── packages/
│   ├── core/         # @cascivo/core    — micro-FSM + Preact Signals primitives
│   ├── tokens/       # @cascivo/tokens  — three-level CSS design tokens
│   ├── css/          # @cascivo/css     — markup contract: unhashed cv-* classes + data-* attributes
│   ├── elements/     # @cascivo/elements — light-DOM custom elements + htmx glue (no React)
│   ├── solid/        # @cascivo/solid   — Solid islands for server-rendered markup
│   ├── themes/       # @cascivo/themes  — {{count.themes}} first-party themes
│   ├── icons/        # @cascivo/icons   — optional SVG icon set
│   ├── i18n/         # @cascivo/i18n    — signal-driven locale store + catalogs
│   ├── storage/      # @cascivo/storage — persisted signals (localStorage/IndexedDB)
│   ├── react/        # @cascivo/react   — prebuilt distribution of all components
│   ├── charts/       # @cascivo/charts  — accessible, signal-driven charts
│   ├── editor/       # @cascivo/editor  — lightweight CSS-native code editor
│   ├── email/        # @cascivo/email   — transactional email: tables, inline styles, no JS
│   ├── components/   # registry source — copy-paste component TSX + CSS + manifests
│   ├── layouts/      # registry source — app shells and page layouts
│   ├── registry/     # @cascivo/registry — registry schema, validation, shadcn interop
│   ├── render/       # JSON → UI runtime renderer (CascivoView)
│   ├── text/         # @cascivo/text    — machine mode: a rendered UI as Markdown
│   ├── design/       # @cascivo/design  — deterministic UI planning + auditing for agents
│   ├── ai/           # AI-native UI components (StreamingText, AiChat, Terminal)
│   ├── search/       # registry search index
│   ├── cli/          # cascivo CLI — init / add / list / update / audit
│   └── mcp/          # @cascivo/mcp     — MCP server over the registry
├── crates/           # Rust workspace — cascivo-html (.cv text → one static HTML file) + its CLI, cascivo-tui (ratatui toolkit), cascivo-blitz (native Blitz window), cascivo-web (static sites from Markdown + request-time Engine), cascivo-server (axum htmx server) + cascivo-worker (Cloudflare Workers)
├── apps/
│   ├── site/         # cascivo.com — landing + docs, generated from manifests (dogfood)
│   ├── storybook/    # storybook.cascivo.com — stories from manifests
│   ├── bench/        # performance benchmarks
│   └── examples/     # runnable example apps (Vite, Next.js, registry starter, demos)
├── skills/           # Claude Code skills — cascivo-add, design-page, create-theme, extend
├── scripts/          # registry/readme/context/token generators, quality gates, dark-factory backlog
└── registry.json     # machine-readable component index (CLI + MCP + docs read this)
```

## Development

### Prerequisites

| Tool                                 | Version                                       |
| ------------------------------------ | --------------------------------------------- |
| [Node.js](https://nodejs.org/)       | 22.12+                                        |
| [pnpm](https://pnpm.io/)             | 12.4.1 (pinned; install it first — see below) |
| [vite+ (`vp`)](https://viteplus.dev) | bundled toolchain (alpha)                     |

pnpm has to be installed **before** the first `pnpm install`. Normally the
`packageManager` pin lets whatever pnpm you have provision the right version on its own,
but pnpm 12.4.1 cannot be provisioned that way: the bootstrap runs
`pnpm add pnpm@12.4.1 --allow-build=@pnpm/exe`, and the `preinstall`/`postinstall` scripts
belong to the `pnpm` package rather than to `@pnpm/exe`, so a pnpm that enforces build
approval refuses them and the install dies with `ERR_PNPM_IGNORED_BUILDS`.

### Setup

```sh
corepack enable              # reads the packageManager pin, fetches the right binary
# or: npm install -g pnpm@12.4.1

git clone https://github.com/cascivo/cascivo.git
cd cascivo
pnpm install
```

### Commands

| Command              | Description                                                      |
| -------------------- | ---------------------------------------------------------------- |
| `pnpm dev:docs`      | Run the docs site dev server                                     |
| `pnpm dev:landing`   | Run the landing page dev server                                  |
| `pnpm build`         | Build all packages (`vp run -r build`, dependency-aware caching) |
| `pnpm test`          | Run all tests (Vitest)                                           |
| `pnpm exec vp check` | Format + lint (Oxfmt + Oxlint)                                   |
| `pnpm regen`         | Regenerate registry, schemas, catalogs, READMEs, and `llms.txt`  |
| `pnpm ready`         | Full local gate — regen → check → build → type check → test      |
| `pnpm ready:ci`      | Cold-cache CI simulation (deletes `dist/`, sequential builds)    |

`pnpm ready` must pass before every commit. The single command runs the same gates as CI.

### Releasing

This monorepo uses [Changesets](https://github.com/changesets/changesets). Every PR that changes a published package must include one.

```sh
pnpm changeset          # describe your change (patch / minor / major)
pnpm version-packages   # apply changesets and bump versions
pnpm release            # build and publish changed packages to npm
```

## Contributing

Contributions are welcome — bug reports, new components, theme proposals, docs, and fixes. See where the project is headed in [ROADMAP.md](ROADMAP.md).

1. Fork and create a feature branch.
2. `pnpm install` to set up the workspace.
3. Make your changes, following the authoring rules in [CLAUDE.md](CLAUDE.md) (signals not hooks, modern CSS, mobile-first, WCAG 2.2 AA).
4. Add or update tests, and a changeset for published packages.
5. Run `pnpm ready` — all gates must pass.
6. Open a pull request.

New components flow through the [dark factory](scripts/factory/) queue and get a human design + a11y review before merge.
