import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import {
  compactManifest,
  fetchDirectory,
  fetchRegistryIndex,
  getComponent,
  getComponentWithVersion,
  getEnvRegistries,
  notFoundMessage,
  rankComponents,
  resolveName,
  registryCategories,
  registryTypes,
  summarizeComponent,
  listComponents,
  loadRegistry,
  mergeRegistries,
  type ComponentManifest,
  type Registry,
} from './registry.js'
import { generateThemeCss } from './theme.js'
import { scaffoldPage } from './scaffold.js'
import { validateView } from './validate.js'
import { THEMES, addArgs, createAppArgs } from './cli-args.js'
import {
  AUTH_MODES,
  CREATE_APP_EXAMPLE_NAMES,
  isCreateAppExample,
  authSetup,
  authSummaries,
  exampleSetup,
  exampleSummaries,
} from './create-app-examples.js'
import { loadViewToMarkdown } from './view-markdown.js'
import { scaffoldView } from './scaffold-view.js'
import { RENDERABLE, buildGrammar, formatGrammar } from './grammar.js'
import { BLUEPRINT_BLOCKS } from './blocks.generated.js'
import { buildGenerationPrompt } from './prompt.js'
import { loadTokenCatalog } from './tokens.js'
import { loadIconCatalog, searchIcons } from './icons.js'
import { loadVariantMatrix } from './variants.js'
import { validateComponentSource } from './validate-component.js'
import { loadContext, loadComponentMarkdown } from './context.js'
import {
  WHOLE_GUIDE_MAX,
  guideHeadings,
  guideIndex,
  guideSection,
  listGuides,
  loadGuide,
} from './guides.js'
import { htmlContract, loadContract } from './html-contract.js'
import { selectComponent, withRegistryHints } from './select.js'
import { loadCatalog, listTemplates, getTemplate } from './templates.js'
import { deployPreview } from './deploy-preview.js'
import { designCheck, designPlan } from './design.js'
import { lintEmail } from './email-lint.js'
import { checkCwd, cliPackage, runCli, type SpawnFn } from './run-cli.js'
import { getA2uiCatalog, validateA2ui } from './a2ui.js'

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

export interface ServerOptions {
  registryPath?: string
  version?: string
  /** Injectable fetch function — used for testing multi-registry features. */
  fetchFn?: FetchFn
  /** Injectable process spawner for the tools that run the CLI (tests script it, never npm). */
  spawn?: SpawnFn
  /** Kill a CLI run after this long (default: 5 minutes for add, 10 for create). */
  cliTimeoutMs?: number
}

const json = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
})

/** Group index for the `summary` modes: key → count, sorted by key for stable output. */
function countBy<T>(items: readonly T[], key: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const item of items) {
    const k = key(item)
    counts[k] = (counts[k] ?? 0) + 1
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
}

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] })

const error = (message: string) => ({
  content: [{ type: 'text' as const, text: message }],
  isError: true,
})

/**
 * The cascivo CSS layer contract — surfaced to every MCP client so agents that
 * generate or edit CSS keep the cascade intact. Kept terse (MCP context budget).
 */
const LAYER_CONTRACT = `CSS layer contract (follow when generating or editing CSS):
1. Every declaration goes inside an @layer block. Unlayered CSS beats all layers regardless of specificity — never emit it.
2. Never invent layer names. Write only your app slot (e.g. cascivo.example, declared in your order statement) for page styles, and @layer cascivo.override { … } for hotfixes/one-off overrides — it beats everything cascivo ships.
3. Never nest layers deeper than the shipped cascivo.blocks.<name> pattern. For sub-elements use native CSS nesting inside one layer block, not new sublayers.
4. Third-party CSS: @import url(…) layer(vendor); with vendor declared before the cascivo layers. Never import vendor CSS from JavaScript.
5. Style with --cascivo-* tokens, not raw values.
Canonical order (low→high): @layer vendor, cascivo.reset, cascivo.base, cascivo.tokens, cascivo.component, cascivo.platform, cascivo.theme, cascivo.blocks, cascivo.override;`

// Tool annotations (MCP ToolAnnotations): a client reads them to decide whether a call needs the
// user's go-ahead. The spec defaults are the cautious ones (not read-only, destructive, open
// world), so every tool states all of them rather than leaving a read-only tool looking risky.
/** Reads bundled data and returns it; touches nothing outside this process. */
const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
/** Read-only, but may fetch from cascivo.com, a remote registry, or the page it was given. */
const READ_REMOTE = { readOnlyHint: true, destructiveHint: false, openWorldHint: true }
/** Runs the CLI (from npm) to write into the project; `cascivo add` overwrites existing files. */
const OVERWRITES = { readOnlyHint: false, destructiveHint: true, openWorldHint: true }
/** Runs the CLI (from npm) to write a new project directory. */
const CREATES = { readOnlyHint: false, destructiveHint: false, openWorldHint: true }
/** Publishes a build to the public internet: not destructive, not idempotent (a new URL each run). */
const PUBLISHES = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
}

/** Build a configured McpServer exposing the cascivo component registry. */
export function createServer(options: ServerOptions = {}): McpServer {
  const registry: Registry = loadRegistry(options.registryPath)
  // Derived from the data so a new category (layout once was) is never rejected by the schema.
  const [firstCategory = 'inputs', ...otherCategories] = registryCategories(registry)
  const [firstType = 'component', ...otherTypes] = registryTypes(registry)
  const registryNames = new Set(registry.components.map((c) => c.meta.name))
  // What `cascivo generate` can import: everything `cascivo add` copies into the components
  // directory (charts ship from @cascivo/charts and blocks are whole pages, so neither counts).
  const installableNames = new Set([
    ...registry.components
      .filter((c) => c.type === undefined || c.type === 'component' || c.type === 'layout')
      .map((c) => c.meta.name),
    ...RENDERABLE,
  ])
  const fetchFn = options.fetchFn
  // `cascivo create` installs dependencies, so it gets twice as long as `cascivo add`.
  const cli = (args: string[], cwd: string | undefined, env?: NodeJS.ProcessEnv, long = false) =>
    runCli(args, {
      cwd,
      env,
      spawn: options.spawn,
      timeoutMs: options.cliTimeoutMs ?? (long ? 10 * 60_000 : 5 * 60_000),
    })
  /** An error result when `cwd` is given but unusable, before anything runs. */
  const badCwd = (cwd: string | undefined) => {
    const problem = cwd === undefined ? undefined : checkCwd(cwd)
    return problem === undefined ? undefined : error(problem)
  }
  // Every renderable component's props and enum values: what validate_view checks props against.
  const viewGrammar = buildGrammar(registry)
  // scaffold_view ranks with select_component's candidates; without the context bundle it falls
  // back to registry names, tags and descriptions rather than failing.
  const scaffoldCandidates = () =>
    loadContext(fetchFn).then(
      (ctx) => withRegistryHints(ctx.components, registry),
      () => undefined,
    )

  const server = new McpServer(
    {
      name: '@cascivo/mcp',
      version: options.version ?? '0.0.0',
    },
    { instructions: LAYER_CONTRACT },
  )

  server.registerTool(
    'list_registries',
    {
      title: 'List registries',
      annotations: READ_REMOTE,
      description:
        'List available component registries: the cascivo directory plus any configured via the CASCIVO_REGISTRIES env var.',
      inputSchema: {},
    },
    async () => {
      const directory = await fetchDirectory(fetchFn)
      const env = getEnvRegistries()
      const entries = mergeRegistries(directory, env)
      return json(
        entries.map(({ namespace, name, description, verified, homepage }) => ({
          namespace,
          name,
          description,
          verified: verified ?? false,
          homepage,
        })),
      )
    },
  )

  server.registerTool(
    'list_components',
    {
      title: 'List components',
      annotations: READ,
      description: 'List cascivo components as one-line rows; get_component has the manifest.',
      inputSchema: {
        category: z
          .enum([firstCategory, ...otherCategories])
          .optional()
          .describe('Filter by component category'),
        type: z
          .enum([firstType, ...otherTypes])
          .optional()
          .describe('Filter by entry type'),
        verbose: z.boolean().optional().describe('Full manifests'),
      },
    },
    ({ category, type, verbose }) => {
      if (verbose) return json(listComponents(registry, category, type))
      let entries = registry.components
      if (category) entries = entries.filter((c) => c.category === category)
      if (type) entries = entries.filter((c) => (c.type ?? 'component') === type)
      return json(entries.map(summarizeComponent))
    },
  )

  server.registerTool(
    'get_component',
    {
      title: 'Get component',
      annotations: READ_REMOTE,
      description:
        'Get the manifest (props, states, tokens, a11y, examples) for one component. `compact: true` returns only what writing a usage needs — props, the first example and a11y — at a fraction of the size.',
      inputSchema: {
        name: z.string().describe('Component name, e.g. "button"'),
        target: z
          .enum(['react', 'html'])
          .optional()
          .describe('"html": cv-* classes, anatomy and custom element (attributes, events)'),
        compact: z
          .boolean()
          .optional()
          .describe('Return props, one example and accessibility only'),
        registry: z
          .string()
          .optional()
          .describe('Namespace of an external registry, e.g. "@myns". Omit for the default.'),
      },
    },
    async ({ name, registry: ns, compact, target }) => {
      const shape = (meta: ComponentManifest) => json(compact ? compactManifest(meta) : meta)
      if (target === 'html') {
        if (ns) return error('target "html" covers the cascivo registry only; omit `registry`.')
        const entry = resolveName(registry, name)
        if (!entry) return error(notFoundMessage(registry, name))
        const html = htmlContract(entry.meta.name, loadContract())
        return html
          ? json(html)
          : error(
              `${entry.meta.name} has no cv-* contract or custom element. Valid targets for it: target "react" (the default).`,
            )
      }
      if (ns) {
        const env = getEnvRegistries()
        const directory = await fetchDirectory(fetchFn)
        const entries = mergeRegistries(directory, env)
        const entry = entries.find((e) => e.namespace === ns)
        if (!entry) return error(`Registry "${ns}" not found.`)
        const remoteRegistry = await fetchRegistryIndex(entry.registryUrl, fetchFn)
        if (!remoteRegistry) return error(`Failed to fetch registry index for "${ns}".`)
        const meta = getComponent(remoteRegistry, name)
        return meta
          ? shape(meta)
          : error(notFoundMessage(remoteRegistry, name, ` in registry "${ns}"`))
      }
      const meta = getComponentWithVersion(registry, name)
      return meta ? shape(meta) : error(notFoundMessage(registry, name))
    },
  )

  server.registerTool(
    'search_components',
    {
      title: 'Search components',
      annotations: READ_REMOTE,
      description: 'Search components (name > alias > tag > description), one-line rows.',
      inputSchema: {
        query: z.string().describe('Search query'),
        verbose: z.boolean().optional().describe('Full manifests'),
        registry: z
          .string()
          .optional()
          .describe('Namespace of an external registry, e.g. "@myns". Omit for the default.'),
      },
    },
    async ({ query, registry: ns, verbose }) => {
      const shape = (r: Registry) => {
        const ranked = rankComponents(r, query)
        return json(verbose ? ranked.map((c) => c.meta) : ranked.map(summarizeComponent))
      }
      if (ns) {
        const env = getEnvRegistries()
        const directory = await fetchDirectory(fetchFn)
        const entries = mergeRegistries(directory, env)
        const entry = entries.find((e) => e.namespace === ns)
        if (!entry) return error(`Registry "${ns}" not found.`)
        const remoteRegistry = await fetchRegistryIndex(entry.registryUrl, fetchFn)
        if (!remoteRegistry) return error(`Failed to fetch registry index for "${ns}".`)
        return shape(remoteRegistry)
      }
      return shape(registry)
    },
  )

  server.registerTool(
    'add_to_project',
    {
      title: 'Add to project',
      annotations: OVERWRITES,
      description:
        'Add components, blocks or layouts to the current project by running the cascivo CLI. Pass every name in one call.',
      inputSchema: {
        names: z
          .array(z.string())
          .optional()
          .describe('Names to add, e.g. ["card", "stat", "data-table"]'),
        name: z.string().optional().describe('One name to add (same as names: [name])'),
        outputDir: z.string().optional().describe('Directory to write the components into'),
        cwd: z.string().optional().describe('Absolute project directory (default: server cwd)'),
      },
    },
    async ({ names, name, outputDir, cwd }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      const all = [...(names ?? []), ...(name ? [name] : [])]
      let args: string[]
      try {
        args = addArgs(all)
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
      const env = outputDir ? { ...process.env, CASCIVO_OUTPUT_DIR: outputDir } : process.env
      const result = await cli(args, cwd, env)
      if (!result.ok) return error(result.message || `Failed to add ${all.join(', ')}.`)
      return text(result.stdout || `Added ${all.join(', ')}.`)
    },
  )

  server.registerTool(
    'lint_email',
    {
      title: 'Lint email',
      annotations: READ_REMOTE,
      description:
        'Check rendered email HTML (the `html` from @cascivo/email renderEmail) before it is sent, by running `cascivo email lint`: features a floor client such as Outlook Windows cannot render (against the Can I email matrix), and links that go nowhere — empty, "#", relative, an unreplaced {{merge tag}}, or a placeholder domain such as the example.com the shipped templates default to. Blocked findings mean the email must not be sent; caveats (localhost, http:, partial support) are worth knowing. Needs @cascivo/email installed in `cwd`.',
      inputSchema: {
        html: z.string().describe('The rendered email HTML'),
        checkLinks: z
          .boolean()
          .optional()
          .describe('Also request every http(s) URL and fail on 4xx/5xx or no answer'),
        cwd: z.string().optional().describe('Project directory that has @cascivo/email installed'),
      },
    },
    ({ html, checkLinks, cwd }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      try {
        const { passed, report } = lintEmail({
          html,
          ...(checkLinks !== undefined ? { checkLinks } : {}),
          ...(cwd !== undefined ? { cwd } : {}),
        })
        return text(`${passed ? 'PASS' : 'FAIL — do not send'}\n\n${report}`)
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
    },
  )

  server.registerTool(
    'design_plan',
    {
      title: 'Plan a page',
      annotations: READ,
      description:
        'Page plan for a brief (`cascivo design plan`): one archetype with slots, components, states and mobile/a11y rules. Build from it, then run design_check. Needs @cascivo/design in `cwd`.',
      inputSchema: {
        brief: z.string().describe('What the page is for'),
        format: z.enum(['cv', 'view']).optional().describe('.cv text (default) or ViewConfig'),
        cwd: z.string().optional().describe('Project directory'),
      },
    },
    ({ brief, format, cwd }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      try {
        return text(
          designPlan({
            brief,
            ...(format !== undefined ? { format } : {}),
            ...(cwd !== undefined ? { cwd } : {}),
          }),
        )
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
    },
  )

  server.registerTool(
    'design_check',
    {
      title: 'Audit a rendered page',
      annotations: READ_REMOTE,
      description:
        'Audit a rendered page (`cascivo design check`): mobile, WCAG 2.2 AA, contrast, tokens, hierarchy. Returns a 0-100 score and one line per finding with its fix. Any page, cascivo or not. Needs @cascivo/design and playwright in `cwd`.',
      inputSchema: {
        target: z.string().describe('Page URL, or path to an .html file'),
        max: z.number().int().positive().optional().describe('Findings to list (default 20)'),
        storageState: z
          .string()
          .optional()
          .describe(
            'Playwright storageState JSON (cookies + localStorage), for a page behind a login',
          ),
        cwd: z.string().optional().describe('Project directory'),
      },
    },
    ({ target, max, storageState, cwd }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      try {
        const { passed, report } = designCheck({
          target,
          ...(max !== undefined ? { max } : {}),
          ...(storageState !== undefined ? { storageState } : {}),
          ...(cwd !== undefined ? { cwd } : {}),
        })
        return text(`${passed ? 'PASS' : 'FAIL: fix each error, then check again'}\n\n${report}`)
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
    },
  )

  server.registerTool(
    'list_templates',
    {
      title: 'List templates',
      annotations: READ_REMOTE,
      description:
        'List marketplace templates (whole-page compositions) from the static catalog, optionally filtered by category, tag, framework, or verified status.',
      inputSchema: {
        category: z.string().optional().describe('Filter by category, e.g. "dashboard"'),
        tag: z.string().optional().describe('Filter by tag'),
        framework: z
          .enum(['react-vite', 'react-next'])
          .optional()
          .describe('Filter by target framework'),
        verifiedOnly: z.boolean().optional().describe('Only verified templates'),
      },
    },
    async ({ category, tag, framework, verifiedOnly }) => {
      let catalog
      try {
        catalog = await loadCatalog(undefined, fetchFn)
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
      const facets = (key: 'category' | 'tags') => [
        ...new Set(catalog.templates.flatMap((t) => (key === 'tags' ? t.tags : [t.category]))),
      ]
      if (category && !facets('category').includes(category)) {
        return error(
          `Unknown category "${category}". Valid categories: ${facets('category').sort().join(', ')}`,
        )
      }
      if (tag && !facets('tags').includes(tag)) {
        return error(`Unknown tag "${tag}". Valid tags: ${facets('tags').sort().join(', ')}`)
      }
      const filter: Parameters<typeof listTemplates>[1] = {}
      if (category) filter.category = category
      if (tag) filter.tag = tag
      if (framework) filter.framework = framework
      if (verifiedOnly) filter.verifiedOnly = verifiedOnly
      return json(listTemplates(catalog, filter))
    },
  )

  server.registerTool(
    'get_template',
    {
      title: 'Get template',
      annotations: READ_REMOTE,
      description:
        'Get one marketplace template by name or install spec — its components, install command, demo link, and screenshots.',
      inputSchema: {
        name: z.string().describe('Template name or install spec, e.g. "@cascivo/dashboard"'),
      },
    },
    async ({ name }) => {
      let catalog
      try {
        catalog = await loadCatalog(undefined, fetchFn)
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
      const tpl = getTemplate(catalog, name)
      if (!tpl) return error(`Template "${name}" not found in the marketplace catalog.`)
      return json(tpl)
    },
  )

  server.registerTool(
    'add_template',
    {
      title: 'Add template',
      annotations: OVERWRITES,
      description:
        'Install a marketplace template (its components + page/fixture files) into the current project by running the cascivo CLI.',
      inputSchema: {
        name: z.string().describe('Template name or install spec, e.g. "@cascivo/dashboard"'),
        cwd: z.string().optional().describe('Project directory (default: current directory)'),
      },
    },
    async ({ name, cwd }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      // The catalog only maps name → installSpec here; without it, pass the
      // name straight to the CLI (which resolves specs itself).
      const catalog = await loadCatalog(undefined, fetchFn).catch(() => null)
      const spec = (catalog ? getTemplate(catalog, name)?.installSpec : undefined) ?? name
      let args: string[]
      try {
        args = addArgs([spec])
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
      const result = await cli(args, cwd)
      if (!result.ok) return error(result.message || `Failed to add template "${spec}".`)
      return text(result.stdout || `Added template ${spec}.`)
    },
  )

  server.registerTool(
    'create_app',
    {
      title: 'Create app',
      annotations: CREATES,
      description:
        'Scaffold a complete, ready-to-run cascivo app wired with the app shell, side navigation, header, and a theme — one page per nav section. `framework`: "react-vite" (default; a client-side Vite + React SPA), "astro" (static pages, only the shell hydrates), or "cloudflare" (a client app plus its API as one Cloudflare Worker, with file routes and a typed API; deploy it with no account via deploy_preview). Runs `cascivo create` as a child process, writing the project into a new <name> directory.',
      inputSchema: {
        name: z.string().describe('Project name and directory, e.g. "my-app"'),
        theme: z.enum(THEMES).optional().describe('Theme (default: light)'),
        template: z
          .string()
          .optional()
          .describe(
            'A template to install into the new app (framework "react-vite"), e.g. "dashboard"; list_templates lists them',
          ),
        sections: z
          .array(z.string())
          .optional()
          .describe(
            'Side-nav section labels; one page is generated per section (default: Dashboard, Reports, Settings)',
          ),
        framework: z
          .enum(['react-vite', 'astro', 'cloudflare'])
          .optional()
          .describe('Project shape (default: react-vite)'),
        runtime: z
          .enum(['preact', 'react'])
          .optional()
          .describe(
            'Client runtime for framework "cloudflare" (default: preact; same source either way)',
          ),
        examples: z
          .array(z.enum(CREATE_APP_EXAMPLE_NAMES))
          .optional()
          .describe(
            `Extra pages for framework "cloudflare". ${exampleSummaries()}. Secrets and account needs for the picked examples come back with the result.`,
          ),
        auth: z
          .enum(AUTH_MODES)
          .optional()
          .describe(
            `Sign-in for framework "cloudflare". ${authSummaries()}. Setup for the chosen mode comes back with the result.`,
          ),
        workspace: z
          .boolean()
          .optional()
          .describe('A pnpm workspace: apps/web + packages/ui, Vite+, CI (not astro)'),
        cwd: z
          .string()
          .optional()
          .describe('Directory to create the app in (default: current directory)'),
      },
    },
    async ({
      name,
      theme,
      sections,
      framework,
      runtime,
      examples,
      auth,
      template,
      workspace,
      cwd,
    }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      let args: string[]
      try {
        args = createAppArgs({
          name,
          theme,
          sections,
          framework,
          runtime,
          examples,
          auth,
          template,
          workspace,
        })
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e))
      }
      const result = await cli(args, cwd, undefined, true)
      if (!result.ok) return error(result.message || `Failed to create "${name}".`)
      return text(
        (result.stdout || `Created ${name}.`) + exampleSetup(examples ?? []) + authSetup(auth),
      )
    },
  )

  server.registerTool(
    'list_blocks',
    {
      title: 'List blocks',
      annotations: READ,
      description:
        'The registry blocks a compose_app page can render, one line each. This is all the context a blueprint needs.',
      inputSchema: {},
    },
    () => text([...BLUEPRINT_BLOCKS].map(([name, what]) => `${name} — ${what}`).join('\n')),
  )

  server.registerTool(
    'compose_app',
    {
      title: 'Compose app from a blueprint',
      annotations: CREATES,
      description:
        "Write a whole app from a blueprint in one call: pages render registry blocks (list_blocks), wired into the routes and side nav, on create_app's shell. Prefer this to create_app plus hand-written pages. Runs `cascivo create --from`; the blueprint is kept in the app as cascivo.app.json.",
      inputSchema: {
        name: z.string().describe('Project name and directory, e.g. "acme-console"'),
        pages: z
          .array(
            z.object({
              title: z.string().describe('Nav label and heading; the first page is /'),
              block: z
                .enum([...BLUEPRINT_BLOCKS.keys()] as [string, ...string[]])
                .optional()
                .describe('A block from list_blocks; omit for a page to build out'),
            }),
          )
          .min(1),
        framework: z.enum(['react-vite', 'cloudflare']).optional().describe('Default react-vite'),
        theme: z.enum(THEMES).optional(),
        runtime: z.enum(['preact', 'react']).optional(),
        examples: z
          .array(z.string())
          .optional()
          .describe("Cloudflare example pages: create_app's `examples` names"),
        auth: z.enum(AUTH_MODES).optional(),
        workspace: z
          .boolean()
          .optional()
          .describe('Put the app in a pnpm workspace, as create_app'),
        cwd: z.string().optional().describe('Directory to create the app in'),
      },
    },
    async ({ cwd, workspace, ...blueprint }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      const dir = mkdtempSync(join(tmpdir(), 'cascivo-blueprint-'))
      try {
        const file = join(dir, 'cascivo.app.json')
        writeFileSync(file, JSON.stringify(blueprint))
        const args = [
          '-y',
          cliPackage(),
          'create',
          '--from',
          file,
          ...(workspace ? ['--workspace'] : []),
        ]
        const result = await cli(args, cwd, undefined, true)
        if (!result.ok) return error(result.message || `Failed to create "${blueprint.name}".`)
        return text(
          (result.stdout || `Created ${blueprint.name}.`) +
            exampleSetup((blueprint.examples ?? []).filter(isCreateAppExample)) +
            authSetup(blueprint.auth),
        )
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
  )

  server.registerTool(
    'deploy_preview',
    {
      title: 'Deploy preview (no Cloudflare account)',
      annotations: PUBLISHES,
      description:
        'Build and publish an app made with create_app framework "cloudflare" to a temporary Cloudflare account — no sign-up, no credentials — and return its live workers.dev URL and a claim URL. The deployment is PUBLIC on the internet and is deleted after 60 minutes unless the user opens the claim URL and signs in, which makes it theirs. Give the user both URLs. Fails if wrangler is already logged in. Temporary accounts support Workers, static assets, KV, D1 and Durable Objects, but not Workers AI or R2. For a static build (react-vite, astro), tell the user to drop dist/ on https://www.cloudflare.com/drop/ instead.',
      inputSchema: {
        cwd: z.string().describe('The app directory (the one containing its package.json)'),
      },
    },
    ({ cwd }) => {
      const invalid = badCwd(cwd)
      if (invalid) return invalid
      try {
        const { url, claimUrl, output } = deployPreview(cwd)
        if (!url) return error(`Deployed, but no URL was found in the output:\n${output}`)
        return text(
          `Live: ${url}\n` +
            (claimUrl
              ? `Claim within 60 minutes to keep it: ${claimUrl}\n`
              : 'No claim URL was printed; this may have deployed to an existing account.\n'),
        )
      } catch (cause) {
        return error(cause instanceof Error ? cause.message : String(cause))
      }
    },
  )

  server.registerTool(
    'create_theme',
    {
      title: 'Create theme',
      annotations: READ,
      description: 'Generate a cascivo theme CSS file from three colors.',
      inputSchema: {
        primary: z.string().describe('Primary / interactive color (any CSS color)'),
        neutral: z.string().describe('Base neutral color for surfaces and text'),
        accent: z.string().describe('Secondary accent color (info / focus)'),
        name: z.string().optional().describe('Theme name (default: "custom")'),
        scheme: z
          .enum(['light', 'dark', 'both'])
          .optional()
          .describe('Default light; "both" adds <name>-dark'),
      },
    },
    ({ primary, neutral, accent, name, scheme }) =>
      text(generateThemeCss({ primary, neutral, accent }, name, scheme)),
  )

  server.registerTool(
    'scaffold_page',
    {
      title: 'Scaffold page (deprecated)',
      annotations: READ,
      description:
        '[Deprecated — use scaffold_view instead] Generate a JSX page layout from a description.',
      inputSchema: {
        description: z.string().describe('What the page is for'),
        components: z.array(z.string()).optional().describe('Components to include'),
      },
    },
    async ({ description, components }) => {
      const { config } = scaffoldView(
        { description, ...(components ? { components } : {}) },
        registry,
        await scaffoldCandidates(),
      )
      return text(
        `[Deprecated] Use scaffold_view for config-first output. JSX scaffold:\n\n${scaffoldPage(components ? { description, components } : { description })}\n\n--- scaffold_view output ---\n${JSON.stringify(config, null, 2)}`,
      )
    },
  )

  server.registerTool(
    'get_a2ui_catalog',
    {
      title: 'Get A2UI catalog',
      annotations: READ,
      description:
        'Get the bundled A2UI catalog schema. Version defaults to 1.0; catalog defaults to cascivo.',
      inputSchema: {
        version: z.enum(['1.0', '0.9']).optional().describe('Protocol version (default: 1.0)'),
        catalog: z
          .enum(['cascivo', 'basic'])
          .optional()
          .describe('Catalog family (default: cascivo)'),
      },
    },
    ({ version, catalog }) => json(getA2uiCatalog(version ?? '1.0', catalog ?? 'cascivo')),
  )

  server.registerTool(
    'validate_a2ui',
    {
      title: 'Validate A2UI messages',
      annotations: READ,
      description:
        'Validate one A2UI message or an ordered message array against official wire and catalog schemas. Version defaults to 1.0; include createSurface before updates. Does not execute functions.',
      inputSchema: {
        message: z
          .union([z.record(z.string(), z.unknown()), z.array(z.unknown()).max(100)])
          .describe('A2UI envelope or ordered envelopes'),
        version: z.enum(['1.0', '0.9']).optional().describe('Protocol version (default: 1.0)'),
      },
    },
    ({ message, version }) => json(validateA2ui(message, version ?? '1.0')),
  )

  for (const version of ['1.0', '0.9'] as const) {
    for (const catalog of ['cascivo', 'basic'] as const) {
      const selected = getA2uiCatalog(version, catalog)
      const directory = version === '1.0' ? 'v1_0' : 'v0_9'
      const uri = `a2ui://catalog/${directory}/${catalog}.json`
      server.registerResource(
        `a2ui_${directory}_${catalog}`,
        uri,
        {
          title: `A2UI ${version} ${catalog} catalog`,
          description: `Offline A2UI ${version} ${catalog} catalog schema`,
          mimeType: selected.mimeType,
        },
        async (url) => ({
          contents: [
            {
              uri: url.href,
              mimeType: selected.mimeType,
              text: JSON.stringify(selected.catalog, null, 2),
            },
          ],
        }),
      )
    }
  }

  server.registerPrompt(
    'generate_a2ui',
    {
      title: 'Generate A2UI',
      description: 'Generate protocol-valid UI messages from a bundled A2UI catalog.',
      argsSchema: {
        version: z.enum(['1.0', '0.9']).optional(),
        catalog: z.enum(['cascivo', 'basic']).optional(),
      },
    },
    ({ version, catalog }) => {
      const selected = getA2uiCatalog(version ?? '1.0', catalog ?? 'cascivo')
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Generate only declarative A2UI ${selected.version} messages for this catalog. Do not emit executable code. Validate with validate_a2ui before returning.\n\n${JSON.stringify(selected.catalog)}`,
            },
          },
        ],
      }
    },
  )

  server.registerTool(
    'validate_view',
    {
      title: 'Validate view config',
      annotations: READ,
      description:
        'Validate a ViewConfig. `target` "render" (default): every component must be one <CascivoView> renders (get_view_grammar lists them). `target` "tsx": the view becomes source through `cascivo generate`, so any component or layout `cascivo add` installs is allowed. Returns errors with exact paths.',
      inputSchema: {
        config: z.record(z.string(), z.unknown()).describe('The ViewConfig object to validate'),
        target: z
          .enum(['render', 'tsx'])
          .optional()
          .describe('What consumes the view (default: render)'),
      },
    },
    ({ config, target }) =>
      json(
        validateView(
          config,
          target === 'tsx' ? installableNames : RENDERABLE,
          registryNames,
          viewGrammar,
        ),
      ),
  )

  server.registerTool(
    'render_view_as_markdown',
    {
      title: 'Render view as Markdown',
      annotations: READ,
      description:
        'Render a ViewConfig with the real components and return what it says as Markdown — headings, labels, values, table rows, chart data — so you can check a generated view before showing it. Validates first. Needs @cascivo/render installed in the project.',
      inputSchema: {
        config: z.record(z.string(), z.unknown()).describe('The ViewConfig object to render'),
        data: z
          .record(z.string(), z.unknown())
          .optional()
          .describe('Host data for $data.* bindings, as <CascivoView data> takes it'),
      },
    },
    async ({ config, data }) => {
      const validation = validateView(config, RENDERABLE, registryNames, viewGrammar)
      if (!validation.valid) return json(validation)
      const loaded = await loadViewToMarkdown(process.cwd())
      if (!loaded.ok) return error(loaded.reason)
      try {
        return text(loaded.viewToMarkdown(config, data === undefined ? undefined : { data }))
      } catch (err) {
        return error(`Rendering the view failed: ${(err as Error).message}`)
      }
    },
  )

  server.registerTool(
    'scaffold_view',
    {
      title: 'Scaffold view config',
      annotations: READ,
      description:
        'Generate a valid starter ViewConfig from a description. Always validates before returning.',
      inputSchema: {
        description: z.string().describe('What the page/view is for'),
        components: z.array(z.string()).optional().describe('Component names to include'),
      },
    },
    async ({ description, components }) => {
      const { config, errors, grammar, hint } = scaffoldView(
        { description, ...(components ? { components } : {}) },
        registry,
        await scaffoldCandidates(),
      )
      if (hint) return json({ valid: errors.length === 0, config, hint })
      if (errors.length > 0) {
        return json({ valid: false, errors, config, grammar })
      }
      return json({ valid: true, config, grammar })
    },
  )

  server.registerTool(
    'scaffold_flow',
    {
      title: 'Scaffold a flow diagram',
      annotations: READ,
      description:
        'Generate a starter declarative <Flow nodes edges /> (from @cascivo/flow) for a node/edge diagram — flowchart, DAG, or pipeline. Returns serializable nodes/edges plus ready-to-paste JSX. Edit the labels/edges to match the intent.',
      inputSchema: {
        description: z.string().describe('What the diagram represents'),
        steps: z
          .array(z.string())
          .optional()
          .describe(
            'Ordered step labels; consecutive steps are connected. Omit for a 3-step starter.',
          ),
        layout: z
          .enum(['none', 'grid', 'layered'])
          .optional()
          .describe('Optional auto-layout. Default "layered".'),
      },
    },
    ({ description, steps, layout }) => {
      const labels = steps && steps.length > 0 ? steps : ['Source', 'Process', 'Sink']
      const nodes = labels.map((label, i) => ({
        id: `n${i + 1}`,
        position: { x: i * 240, y: 0 },
        data: { label },
      }))
      const edges = labels.slice(1).map((_, i) => ({
        id: `e${i + 1}`,
        source: `n${i + 1}`,
        target: `n${i + 2}`,
        animated: true,
      }))
      const lay = layout ?? 'layered'
      const layoutProp = lay === 'none' ? '' : ` layout="${lay}"`
      const code = `import { Flow } from '@cascivo/flow'
import '@cascivo/flow/styles.css'

// ${description}
export function Diagram() {
  return (
    <Flow
      style={{ height: 360 }}
      background
      controls${layoutProp}
      nodes={${JSON.stringify(nodes)}}
      edges={${JSON.stringify(edges)}}
    />
  )
}`
      return json({ nodes, edges, layout: lay, code })
    },
  )

  server.registerTool(
    'get_view_grammar',
    {
      title: 'Get view grammar',
      annotations: READ,
      description:
        'Get the system prompt for generating valid ViewConfig JSON: the format rules plus the bound vocabulary (every renderable component, its props and enum values), derived from the component manifests. Scope it to the components you need — it is much smaller. `detail: true` adds the vocabulary as structured JSON.',
      inputSchema: {
        components: z
          .array(z.string())
          .optional()
          .describe(
            'Scope the vocabulary to these component names. Omit for every renderable one.',
          ),
        detail: z
          .boolean()
          .optional()
          .describe('Also return the vocabulary as JSON (components → props → enums)'),
      },
    },
    ({ components: names, detail }) => {
      const components: string[] = []
      for (const n of names ?? []) {
        const resolved = resolveName(registry, n)?.meta.name
        if (!resolved) return error(notFoundMessage(registry, n))
        if (!RENDERABLE.has(resolved)) {
          return error(
            `${resolved} is not one <CascivoView> can render. Omit \`components\` to list every renderable one.`,
          )
        }
        components.push(resolved)
      }
      const scope = names ? components : undefined
      const prompt = buildGenerationPrompt(registry, scope ? { components: scope } : {})
      if (!detail) return json({ prompt })
      const grammar = buildGrammar(registry, scope)
      return json({ prompt, grammar: formatGrammar(grammar), components: grammar.components })
    },
  )

  server.registerTool(
    'get_tokens',
    {
      title: 'Get tokens',
      annotations: READ_REMOTE,
      description:
        'Get the cascivo token catalog (closed set): pick from it, never hard-code values. Returns the CANONICAL set by default, one name per purpose. Pass includeAliases: true to also list backwards-compat aliases, each tagged with its canonical name.',
      inputSchema: {
        group: z
          .string()
          .optional()
          .describe('Filter by token group, e.g. "color", "space", "radius"'),
        layer: z
          .enum(['primitive', 'semantic', 'component'])
          .optional()
          .describe('Filter by layer'),
        includeAliases: z
          .boolean()
          .optional()
          .describe(
            'Include backwards-compat alias tokens (e.g. --cascivo-color-bg → --cascivo-color-background). Off by default so agents see one correct token per purpose.',
          ),
        summary: z.boolean().optional().describe('Counts per group only'),
      },
    },
    async ({ group, layer, includeAliases, summary }) => {
      try {
        const catalog = await loadTokenCatalog(fetchFn)
        let tokens = catalog.tokens
        // Canonical-only by default: hide tokens that are an alias of another.
        if (!includeAliases) tokens = tokens.filter((t) => !t.aliasOf)
        if (summary && !group && !layer) {
          return json({
            count: tokens.length,
            groups: countBy(tokens, (t) => t.group),
            layers: countBy(tokens, (t) => t.layer),
          })
        }
        if (group) {
          const groups = [...new Set(catalog.tokens.map((t) => t.group))].sort()
          if (!groups.includes(group)) {
            return error(`Unknown token group "${group}". Valid groups: ${groups.join(', ')}`)
          }
          tokens = tokens.filter((t) => t.group === group)
        }
        if (layer) tokens = tokens.filter((t) => t.layer === layer)
        return json({ count: tokens.length, tokens })
      } catch (e) {
        return error(`Token catalog unavailable: ${e instanceof Error ? e.message : String(e)}`)
      }
    },
  )

  server.registerTool(
    'search_icons',
    {
      title: 'Search icons',
      annotations: READ_REMOTE,
      description:
        'Resolve an icon by intent. cascivo icon export names differ from Lucide/Radix (e.g. LayoutDashboard→Dashboard, Rocket→Spaceship), so guessing an import name wastes a compile. Pass a concept, a familiar foreign name, or an intent word ("deploy", "git branch") and get the matching @cascivo/icons exports ranked by relevance. Omit the query to list every icon name.',
      inputSchema: {
        query: z
          .string()
          .optional()
          .describe(
            'What you want, in any vocabulary: a concept ("dashboard"), a Lucide/Radix name ("GitBranch", "LayoutDashboard"), or an intent word ("deploy", "trash"). Omit to list all.',
          ),
        limit: z.number().int().positive().optional().describe('Max results (default 25).'),
      },
    },
    async ({ query, limit }) => {
      try {
        const catalog = await loadIconCatalog(fetchFn)
        const matches = query ? searchIcons(catalog.icons, query) : catalog.icons
        const results = matches.slice(0, limit ?? 25).map((i) => ({
          pascalName: i.pascalName,
          name: i.name,
          category: i.category,
          aliases: i.aliases ?? [],
          import: `import { ${i.pascalName} } from '@cascivo/icons'`,
        }))
        return json({ count: results.length, total: matches.length, icons: results })
      } catch (e) {
        return error(`Icon catalog unavailable: ${e instanceof Error ? e.message : String(e)}`)
      }
    },
  )

  server.registerTool(
    'get_variant_matrix',
    {
      title: 'Get variant matrix',
      annotations: READ_REMOTE,
      description:
        'Get the deterministic token variant matrix: a map from design intent (a colour role + state slot, e.g. accent + hover) to the exact token name, plus every semantic/component token resolved to a concrete value in each theme. Answers "warm theme\'s accent-hover value?" without guessing how layered theme CSS resolves.',
      inputSchema: {
        role: z
          .string()
          .optional()
          .describe('Filter to one colour role, e.g. "accent", "primary", "destructive"'),
        theme: z.enum(THEMES).optional().describe('Restrict the values to one theme'),
        summary: z.boolean().optional().describe('Themes and counts per role only'),
      },
    },
    async ({ role, theme, summary }) => {
      try {
        const matrix = await loadVariantMatrix(fetchFn)
        // The matrix also resolves bundles and bridges (light-dark, tailwind) and themes outside
        // `cascivo create --theme`; answer for the one theme list every tool shares.
        const themes = THEMES.filter((t) => matrix.themes.includes(t))
        if (summary && !role && !theme) {
          return json({
            themes,
            roles: countBy(matrix.tokens, (t) => t.role ?? '(none)'),
          })
        }
        if (theme && !themes.includes(theme)) {
          return error(`Unknown theme "${theme}". Available: ${themes.join(', ')}`)
        }
        const pickTheme = (byTheme: Record<string, string | null>) =>
          Object.fromEntries((theme ? [theme] : themes).map((t) => [t, byTheme[t] ?? null]))
        let tokens = matrix.tokens
        let families = matrix.families
        if (role) {
          tokens = tokens.filter((t) => t.role === role)
          families = matrix.families[role] ? { [role]: matrix.families[role] } : {}
          if (tokens.length === 0) {
            const available = Object.keys(matrix.families).join(', ')
            return error(`No colour role "${role}". Available roles: ${available}`)
          }
        }
        return json({
          themes: theme ? [theme] : themes,
          families,
          tokens: tokens.map((t) => ({ ...t, byTheme: pickTheme(t.byTheme) })),
        })
      } catch (e) {
        return error(`Variant matrix unavailable: ${e instanceof Error ? e.message : String(e)}`)
      }
    },
  )

  server.registerTool(
    'validate_component',
    {
      title: 'Validate component (shadow sandbox)',
      annotations: READ_REMOTE,
      description:
        "Run cascivo's structural invariants over candidate component source (TSX and/or CSS) before writing it to disk. Catches banned React hooks, off-scale @media/@container breakpoints, missing static fallbacks for progressive CSS (@function/if()), and hallucinated --cascivo-* tokens. Use this to self-correct generated code in a loop until `valid` is true.",
      inputSchema: {
        tsx: z.string().optional().describe('Component TSX source'),
        css: z.string().optional().describe('Component CSS (module or plain) source'),
        name: z.string().optional().describe('Component name (for messages only)'),
      },
    },
    async ({ tsx, css, name }) => {
      // Nothing to check is not "valid": an agent that dropped its source must not read a pass.
      if (!tsx && !css) return error('Pass the component source: `tsx`, `css`, or both.')
      let tokenNames: Set<string> | undefined
      let aliasMap: Map<string, string> | undefined
      try {
        const catalog = await loadTokenCatalog(fetchFn)
        tokenNames = new Set(catalog.tokens.map((t) => t.name))
        aliasMap = new Map(catalog.tokens.filter((t) => t.aliasOf).map((t) => [t.name, t.aliasOf!]))
      } catch {
        // Token catalog is optional — skip the hallucination/alias checks if unavailable.
      }
      const result = validateComponentSource(
        { ...(tsx ? { tsx } : {}), ...(css ? { css } : {}), ...(name ? { name } : {}) },
        {
          ...(tokenNames ? { tokenNames } : {}),
          ...(aliasMap && aliasMap.size > 0 ? { aliasMap } : {}),
        },
      )
      return json(result)
    },
  )

  server.registerTool(
    'list_guides',
    {
      title: 'List guides',
      annotations: READ,
      description:
        'List the cascivo concept guides available to get_guide (getting-started, theming, tokens, troubleshooting, …).',
      inputSchema: {},
    },
    () => json({ guides: listGuides() }),
  )

  server.registerTool(
    'get_guide',
    {
      title: 'Get guide',
      annotations: READ_REMOTE,
      description:
        'Get one cascivo concept guide by slug (list_guides has them). A long guide returns its heading index; pass `section` for one part.',
      inputSchema: {
        slug: z.string().describe('Guide slug, e.g. "theming"'),
        section: z.string().optional().describe('Heading text or anchor slug'),
      },
    },
    async ({ slug, section }) => {
      const md = await loadGuide(slug, fetchFn)
      if (!md) {
        const available = listGuides().join(', ')
        return error(`Guide "${slug}" not found.${available ? ` Available: ${available}` : ''}`)
      }
      if (section !== undefined) {
        const part = guideSection(md, section)
        if (part !== null) return text(part)
        const headings = guideHeadings(md).map((h) => h.text)
        return error(
          `Section "${section}" not found in "${slug}". Headings: ${headings.join(' | ') || '(none)'}`,
        )
      }
      return text(md.length > WHOLE_GUIDE_MAX ? guideIndex(slug, md) : md)
    },
  )

  server.registerTool(
    'get_context',
    {
      title: 'Get context',
      annotations: READ_REMOTE,
      description:
        'Get intent, whenToUse/whenNotToUse, and authoring guidance for one component by name.',
      inputSchema: {
        name: z.string().describe('Component name, e.g. "Toast"'),
      },
    },
    async ({ name }) => {
      try {
        const ctx = await loadContext(fetchFn)
        const target = (resolveName(registry, name)?.meta.name ?? name).toLowerCase()
        const component = ctx.components.find((c) => c.name.toLowerCase() === target)
        if (!component) return error(notFoundMessage(registry, name))
        const md = await loadComponentMarkdown(component.name, fetchFn)
        return json({
          name: component.name,
          category: component.category,
          description: component.description,
          intent: component.intent,
          contextUrl: component.contextUrl,
          ...(component.aiPrompt ? { aiPrompt: component.aiPrompt } : {}),
          ...(md ? { markdown: md } : {}),
        })
      } catch (e) {
        return error(`Context bundle unavailable: ${e instanceof Error ? e.message : String(e)}`)
      }
    },
  )

  server.registerTool(
    'select_component',
    {
      title: 'Select component',
      annotations: READ_REMOTE,
      description:
        'Heuristic ranking of cascivo components by natural language need. Returns top matches with scores and reasons. Note: heuristic ranking, not a model call.',
      inputSchema: {
        need: z.string().describe('Natural language description of what the component should do'),
      },
    },
    async ({ need }) => {
      try {
        const ctx = await loadContext(fetchFn)
        const results = selectComponent(need, withRegistryHints(ctx.components, registry))
        return json({
          note: 'Heuristic ranking — not a model call. Verify with get_context before using.',
          results,
        })
      } catch (e) {
        return error(`Context bundle unavailable: ${e instanceof Error ? e.message : String(e)}`)
      }
    },
  )

  return server
}
