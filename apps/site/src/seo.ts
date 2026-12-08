// Head data for the static docs routes, import-free so vite.config.ts can prerender every one
// of them (prerenderPages): a docs route with no dist file is a 404 on the static host.
// The client-side head logic that also needs the registry and the guides lives in docs-seo.ts.

export const SITE_URL = 'https://cascivo.com'
export const SUFFIX = ' — cascivo docs'
export const DEFAULT_DESCRIPTION =
  'Documentation for cascivo — the CSS-native, signal-driven, AI-first React design system. Browse components, explore context, and build with AI.'

export interface RouteHead {
  title: string
  description: string
  /** Absolute-from-root path to a per-route social card; defaults to /og.png. */
  ogImage?: string
  /** Breadcrumb label, when it isn't derivable by stripping SUFFIX from title. */
  crumbLabel?: string
}

/** Per-route head for the static (non-component) docs routes. */
export const ROUTE_HEAD: Record<string, RouteHead> = {
  '/': {
    title: 'cascivo docs',
    description: DEFAULT_DESCRIPTION,
  },
  '/installation': {
    title: `Installation${SUFFIX}`,
    description:
      'Install cascivo: scaffold a new app, use the prebuilt @cascivo/react package, or copy component source into your repo with the CLI.',
  },
  '/getting-started': {
    title: `Getting started${SUFFIX}`,
    description:
      'The fastest path into cascivo — scaffold an app, install the prebuilt package, or copy-paste components with the CLI, plus theming and Next.js setup.',
  },
  '/components': {
    title: `All components${SUFFIX}`,
    description:
      'Every cascivo component, grouped by category, each linking to its full API docs. The machine-readable index is /docs/components.md and /llms.txt.',
  },
  '/email': {
    title: `Email${SUFFIX}`,
    description:
      'Render cascivo-themed transactional email with @cascivo/email — table-based, inline-styled HTML that survives Outlook, twelve themes resolved to sRGB, a derived plain-text part, and a byte budget checked against Gmail clipping.',
  },
  '/email/components': {
    title: `Email components${SUFFIX}`,
    description:
      'Every @cascivo/email primitive previewed as a real email document — Button, Card, Alert, Badge, Row/Column, Markdown and the rest — with its props and the exact JSX that rendered the frame.',
  },
  '/editor': {
    title: `Editor${SUFFIX}`,
    description:
      'A CSS-native, signal-driven code editor component — syntax highlighting, find & replace, and a command menu.',
  },
  '/marketplace': {
    title: `Marketplace${SUFFIX}`,
    description:
      'Browse first-party and third-party templates installable with npx cascivo add @ns/<template>.',
  },
  '/tokens': {
    title: `Design tokens${SUFFIX}`,
    description:
      'The three-level cascivo token system — primitive, semantic, and component layers — and how to override them for your brand.',
  },
  '/ai': {
    title: `AI & MCP${SUFFIX}`,
    description:
      'The cascivo AI layer: the @cascivo/mcp server, machine-readable manifests, llms.txt, and bound-vocabulary grammar that lets agents build with cascivo without hallucinating.',
  },
  '/api': {
    title: `API reference${SUFFIX}`,
    description:
      'Every cascivo component prop, variant, and size in one searchable reference — filter by component or prop name.',
  },
  '/keyboard': {
    title: `Keyboard reference${SUFFIX}`,
    description:
      'Every keyboard interaction in cascivo, derived from each component’s manifest — filter by component, ARIA role, or key.',
  },
  '/platform': {
    title: `Built on the platform${SUFFIX}`,
    description:
      'cascivo builds controls on browser-native primitives — native dialog, the Popover API, CSS anchor positioning — not wrapped third-party dependencies. Measured line counts, zero runtime deps.',
  },
  '/faq': {
    title: `FAQ${SUFFIX}`,
    description:
      'Frequently asked questions about cascivo — licensing, adopting one component, Next.js/RSC, Tailwind, theming, and how it compares to shadcn/ui.',
  },
  '/changelog': {
    title: `Changelog${SUFFIX}`,
    description:
      'Major and minor releases per published cascivo package, parsed from changesets — compare against your installed versions to detect API drift.',
  },
  '/upgrading': {
    title: `Upgrading${SUFFIX}`,
    description:
      'How cascivo updates owned copy-in components without clobbering your edits: a versioned registry, a lockfile, and a real three-way merge via cascivo update.',
  },
  '/charts': {
    title: `Charts${SUFFIX}`,
    description:
      'CVD-safe, signal-driven charts built on modern CSS. Browse the @cascivo/charts catalog with live previews and tokens.',
  },
  '/icons': {
    title: `Icons${SUFFIX}`,
    description:
      'Browse and search ~440 stroked 24×24 SVG icons from @cascivo/icons — tree-shakeable named exports, one import. Click any icon to copy its import.',
  },
  '/flow': {
    title: `Flow${SUFFIX}`,
    description:
      'CSS-native, signal-driven node/edge diagrams — flowcharts, DAGs, pipelines, and mind-maps. Pan, zoom, drag, connect, and animated edges, plus scripted FlowStory walkthroughs.',
  },
  '/playground': {
    title: `Playground${SUFFIX}`,
    description: 'Experiment with cascivo components live in the browser.',
  },
  '/benchmarks': {
    title: `Benchmarks${SUFFIX}`,
    description:
      'How cascivo compares to shadcn/ui and IBM Carbon on bundle size and interaction latency — with reproducible methodology.',
  },
  '/layouts': {
    title: `Layouts${SUFFIX}`,
    description:
      'Application layout primitives — app shell, grids, and responsive containers built on container queries and CSS logical properties.',
  },
  '/directory': {
    title: `Registry directory${SUFFIX}`,
    description:
      'Third-party and first-party component registries compatible with the cascivo CLI — search and install from any registry with npx cascivo add @ns/<component>.',
  },
  '/context': {
    title: `Context Explorer${SUFFIX}`,
    description:
      'Explore the machine-readable intent layer: when to use each component, anti-patterns, boundaries, and accessibility rationale.',
  },
  '/why': {
    title: `Why cascivo${SUFFIX}`,
    description:
      'The thesis behind cascivo: modern CSS, fine-grained signals, owned code, and an AI-native context layer with zero compromise.',
  },
  '/parity': {
    title: `Parity matrix${SUFFIX}`,
    description: 'Feature and component parity between cascivo, shadcn/ui, and IBM Carbon.',
  },
  '/migrating': {
    title: `Migrating from shadcn${SUFFIX}`,
    description: 'A practical guide to moving an existing shadcn/ui project to cascivo.',
  },
  '/guides': {
    title: `Guides${SUFFIX}`,
    description:
      'Setup, theming, framework integration and recipes for cascivo — every guide as a page, and as Markdown for agents from the same source.',
  },
  '/cli': {
    title: `CLI reference${SUFFIX}`,
    description:
      'Every cascivo command: arguments, options, what it reads, writes or runs, and its exit statuses — rendered from the same cmdspec agents read.',
  },
  '/brand': {
    title: `Brand${SUFFIX}`,
    description: 'cascivo brand guidelines, logos, and color usage.',
  },
  '/perf/data-table': {
    title: `Data table performance${SUFFIX}`,
    description: 'Rendering and interaction performance of the cascivo data table at scale.',
  },
}

/** The absolute `/docs…` path of every ROUTE_HEAD entry, with its head: what the build prerenders. */
export const DOCS_STATIC_ROUTES: readonly { path: string; head: RouteHead }[] = Object.entries(
  ROUTE_HEAD,
).map(([rel, head]) => ({ path: rel === '/' ? '/docs' : `/docs${rel}`, head }))
