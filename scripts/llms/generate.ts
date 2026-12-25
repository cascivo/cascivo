#!/usr/bin/env node
/**
 * Generates llms.txt and per-component markdown files for AI agents.
 * Reads registry.json and outputs to apps/site/public/.
 */

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { reactExportedModules, reactExportedNames } from '../registry/react-exports.ts'
import { describeWithVisibility } from '../lib/name-visibility-note.ts'
import { collectionVocabularySentence } from '../lib/collection-vocabulary.ts'
import { THEMES } from '../../packages/cli/src/utils/config.ts'

/**
 * The MCP tools, grouped by the job an agent is doing. `scripts/checks/llms-mcp-tools.test.ts`
 * fails when a tool registered in packages/mcp/src/server.ts is missing here, so a new tool
 * cannot ship undiscoverable. The one-shot paths come first: an agent that reads only the
 * first line should still find `create_app`.
 */
const MCP_TOOL_GROUPS: [string, [string, string][]][] = [
  [
    'Start an app',
    [
      ['compose_app', 'whole app from a blueprint: each page renders a registry block'],
      ['list_blocks', 'the blocks a blueprint page can render, one line each'],
      [
        'create_app',
        'whole app: shell, nav, theme, placeholder pages; cloudflare examples and sign-in',
      ],
      ['list_templates', 'whole-page templates'],
      ['get_template', 'one template'],
      ['add_template', 'install a template'],
      ['deploy_preview', 'publish a cloudflare app with no account'],
    ],
  ],
  [
    'Pick components',
    [
      ['list_components', 'every component, by category/type'],
      ['search_components', 'fuzzy search'],
      ['select_component', 'rank by a natural-language need'],
      ['get_context', 'intent and when (not) to use'],
      ['get_component', 'manifest; `compact: true` for props + one example'],
      ['list_registries', 'third-party registries'],
      ['add_to_project', 'install several components in one call'],
    ],
  ],
  [
    'Build a view',
    [
      ['get_view_grammar', 'format rules + props/enums for the components you name'],
      ['design_plan', 'page plan from a brief: archetype, slots, states, rules'],
      ['scaffold_view', 'starter ViewConfig from a description'],
      ['scaffold_flow', 'starter <Flow> diagram'],
      ['scaffold_page', 'deprecated; use scaffold_view'],
    ],
  ],
  [
    'Agent UI protocol',
    [
      ['get_a2ui_catalog', 'bundled A2UI 1.0 (default) or 0.9 catalog; cascivo or basic'],
      ['validate_a2ui', 'official wire/catalog/composition validation; no function execution'],
    ],
  ],
  [
    'Verify',
    [
      ['validate_view', 'ViewConfig check; `target: "tsx"` before `cascivo generate`'],
      ['render_view_as_markdown', 'read back what a view says (needs @cascivo/render)'],
      ['validate_component', 'hooks, breakpoints, fallbacks, tokens in your own component'],
      ['lint_email', 'rendered email: unsupported features, dead links'],
      ['design_check', 'rendered page: mobile, a11y, contrast, tokens, hierarchy; 0-100 score'],
    ],
  ],
  [
    'Style',
    [
      ['get_tokens', 'closed-set token catalog'],
      ['get_variant_matrix', 'intent → exact token, resolved per theme'],
      ['search_icons', 'icon by intent or foreign name (LayoutDashboard→Dashboard)'],
      ['create_theme', 'theme CSS from three colors'],
    ],
  ],
  [
    'Read',
    [
      ['list_guides', 'concept guides'],
      ['get_guide', 'one guide'],
    ],
  ],
]

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..', '..')
const REGISTRY_PATH = join(ROOT, 'registry.json')
const OUT_DIR = join(ROOT, 'apps', 'site', 'public')
const LLMS_DIR = join(OUT_DIR, 'llms')

interface PropMeta {
  name: string
  type: string
  required?: boolean
  default?: string
  description?: string
}

interface TypeFieldMeta {
  name: string
  type: string
  required?: boolean
  description?: string
}

interface TypeDefMeta {
  name: string
  description?: string
  fields: TypeFieldMeta[]
}

interface ExampleMeta {
  title: string
  code: string
  description?: string
}

interface AccessibilityMeta {
  role: string
  wcag: string
  keyboard?: string[]
}

interface ComponentMeta {
  name: string
  description: string
  category: string
  states?: string[]
  variants?: string[]
  sizes?: string[]
  props?: PropMeta[]
  typeDefs?: TypeDefMeta[]
  tokens?: string[]
  accessibility?: AccessibilityMeta
  examples?: ExampleMeta[]
  dependencies?: string[]
  /** Import symbols when the display name isn't itself an export (see core types). */
  importSymbols?: string
  tags?: string[]
}

interface ComponentIntent {
  whenToUse?: string[]
  whenNotToUse?: string[]
}

interface RegistryEntry {
  name: string
  type: string
  description: string
  category: string
  version: string
  files: string[]
  /** npm package to install (charts/flow/editor); absent for copy-paste entries. */
  install?: string
  /** stylesheet the npm package requires, e.g. `@cascivo/charts/styles.css`. */
  styles?: string
  /**
   * Symbols of this entry that `@cascivo/react` exports when the entry's display name is
   * not one of them (`toast` → `ToastProvider`, `useToast`). Derived in
   * scripts/registry/generate.ts from the real export list.
   */
  importableSymbols?: string[]
  /** Foreign names for this component in peer systems — see RegistryComponent.aliases. */
  aliases?: string[]
  dependencies?: string[]
  tags?: string[]
  meta?: ComponentMeta & { intent?: ComponentIntent }
}

/** Raw block entry from registry.json's top-level `blocks` array. */
interface RawBlock {
  name: string
  type: string
  displayName?: string
  description?: string
  category?: string
  version?: string
  files?: string[]
  dependencies?: string[]
  tags?: string[]
  intent?: ComponentIntent
}

interface Registry {
  version: string
  generatedAt: string
  components: RegistryEntry[]
  blocks?: RawBlock[]
}

/**
 * Normalize the top-level `blocks` array into RegistryEntry shape so page blocks
 * get the same per-entry `.md`, index listing, and intent summary as components.
 * Bare block names are prefixed `block/` (matching the CLI's `block/<name>`
 * addressing and the `/r/shadcn/block-<name>.json` slug); `displayName` becomes
 * the doc title, and `intent` is threaded so the llms.txt "use when…" summary
 * covers blocks too.
 */
function blockEntries(registry: Registry): RegistryEntry[] {
  return (registry.blocks ?? []).map((b): RegistryEntry => {
    const name = b.name.startsWith('block/') ? b.name : `block/${b.name}`
    return {
      name,
      type: 'block',
      description: b.description ?? '',
      category: b.category ?? 'blocks',
      version: b.version ?? registry.version,
      files: b.files ?? [],
      dependencies: b.dependencies,
      tags: b.tags,
      meta: { name: b.displayName ?? name, intent: b.intent } as RegistryEntry['meta'],
    }
  })
}

function propsTable(props: PropMeta[]): string {
  if (props.length === 0) return '_No props._\n'
  const header = '| Prop | Type | Required | Default | Description |'
  const sep = '|------|------|----------|---------|-------------|'
  // Escape pipes so union types (`'sm' | 'md' | 'lg'`) don't spawn extra table
  // columns — even inside code spans, GFM tables treat a bare `|` as a cell
  // delimiter. Mirrors typeDefsSection() below.
  const esc = (s: string) => s.replace(/\|/g, '\\|')
  const rows = props.map((p) => {
    const type = esc(p.type)
    const def = p.default !== undefined ? `\`${esc(p.default)}\`` : '—'
    const desc = esc(describeWithVisibility(p))
    return `| \`${p.name}\` | \`${type}\` | ${p.required ? 'yes' : 'no'} | ${def} | ${desc} |`
  })
  return [header, sep, ...rows].join('\n') + '\n'
}

function typeDefsSection(typeDefs: TypeDefMeta[]): string {
  const lines: string[] = []
  for (const def of typeDefs) {
    lines.push(`### \`${def.name}\``)
    lines.push('')
    if (def.description) {
      lines.push(def.description)
      lines.push('')
    }
    lines.push('| Field | Type | Required | Description |')
    lines.push('|-------|------|----------|-------------|')
    for (const f of def.fields) {
      const type = f.type.replace(/\|/g, '\\|')
      const desc = (f.description ?? '—').replace(/\|/g, '\\|')
      lines.push(`| \`${f.name}\` | \`${type}\` | ${f.required ? 'yes' : 'no'} | ${desc} |`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

/**
 * Which npm package (if any) exports a registry entry — resolved from the REAL export list
 * of `packages/react/src/index.ts`, never from the entry's source path.
 *
 * This used to read: "files under packages/components/src → @cascivo/react; anything under
 * packages/layouts/src → copy-paste only". That inference was wrong for the seven layout
 * primitives `@cascivo/react` does export, so every generated AI surface told agents that
 * `Flex`, `Grid`, `GridItem`, `AutoGrid`, `Columns`, `Center` and `Spacer` were
 * "copy-paste only — not published as an importable package", while the hand-written
 * dashboard recipe correctly said the opposite. The adopter who reported it hand-wrote a
 * `PageHeader` because the label carried no information: it was identical for the six
 * importable layouts and the eight genuinely copy-paste-only ones.
 *
 * Right for 186 entries and wrong for 6 reads as correct in review — only deriving it from
 * the export list makes it checkable. `scripts/checks/llms-channels.test.ts` asserts the
 * two agree, with no allowlist.
 */
const reactExports = reactExportedNames(ROOT)
const reactModules = reactExportedModules(ROOT)

/** Repo-relative source paths of an entry, from its GitHub raw `files` URLs. */
function sourcePathsOf(entry: RegistryEntry): string[] {
  return (entry.files ?? [])
    .filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'))
    .map((f) => {
      const i = f.indexOf('/packages/')
      return i === -1 ? f : f.slice(i + 1)
    })
}

/**
 * Whether `@cascivo/react` re-exports *this entry's own module* — as opposed to some other
 * entry that happens to share its display name.
 *
 * `AppShell` and `Calendar` each name two different registry entries with incompatible
 * APIs, and only one of each pair is exported. Keying on the name marked both as npm, so
 * the copy-paste twin's page carried an `import { AppShell } from '@cascivo/react'` line
 * that hands the reader the other component. The file path is what distinguishes them.
 */
function isExportedEntry(entry: RegistryEntry): boolean {
  return sourcePathsOf(entry).some((p) => reactModules.has(p))
}

function packageFor(entry: RegistryEntry): '@cascivo/react' | '@cascivo/charts' | null {
  if (entry.type === 'chart') return '@cascivo/charts'
  if (isExportedEntry(entry)) return '@cascivo/react'
  // A display name that IS exported but from a different entry's module means this entry is
  // the copy-paste twin of a collision — explicitly not on npm, however familiar the name.
  if (reactExports.has(displayNameOf(entry)) && sourcePathsOf(entry).length > 0) return null
  // Partially exported: the display name isn't importable but some of the entry's symbols
  // are (`toast` → `ToastProvider`/`useToast`). Testing only the name told adopters the
  // whole entry was copy-paste only.
  return (entry.importableSymbols?.length ?? 0) > 0 ? '@cascivo/react' : null
}

/**
 * Terse distribution-channel marker for the llms.txt component index, so an
 * agent can see at a glance which package (if any) an entry comes from — the
 * single most-reported time sink was not knowing a component was copy-paste vs
 * a separate npm package.
 */
function channelLabel(entry: RegistryEntry): string {
  if (entry.install) return `npm ${entry.install}`
  if (packageFor(entry) !== '@cascivo/react') return 'copy-paste'
  const partial = entry.importableSymbols
  if (partial?.length) {
    // Name the importable symbols rather than implying the whole entry is on npm.
    return `npm @cascivo/react (${partial.join(', ')}) · the ${displayNameOf(entry)} component itself is copy-paste`
  }
  return 'npm @cascivo/react · or copy-paste'
}

/** Display name used for the H1 and for same-name collision detection. */
function displayNameOf(entry: RegistryEntry): string {
  return entry.meta?.name ?? entry.name
}

function componentMarkdown(
  entry: RegistryEntry,
  siblings: RegistryEntry[] = [],
  stamp = '',
): string {
  const meta = entry.meta
  const lines: string[] = []

  lines.push(`# ${displayNameOf(entry)}`)
  lines.push('')
  lines.push(entry.description)
  lines.push('')

  // Same-name disambiguation. Several distinct entries share a display name
  // (e.g. the npm `AppShell` with a `nav` prop vs the copy-paste `layout/app-shell`
  // with `sideNav`; `Stack` the card-pile vs `layout/stack` the flex layout). An
  // agent that lands on the wrong page codes against the wrong prop surface, so
  // cross-link them explicitly.
  if (siblings.length > 0) {
    const name = displayNameOf(entry)
    lines.push(`> ⚠ **Name collision:** more than one cascivo entry is named \`${name}\`.`)
    lines.push(`> This page documents \`${entry.name}\` (${channelLabel(entry)}). Others:`)
    for (const s of siblings) {
      lines.push(`> - \`${s.name}\` — ${channelLabel(s)} — /llms/${s.name}.md`)
    }
    // Naming the siblings is not enough: the reported failure was an adopter reading the
    // copy-paste page, writing `import { AppShell } from '@cascivo/react'` as it said, and
    // getting the *other* component's prop surface. State which entry owns the bare import.
    const exported = [entry, ...siblings].find(isExportedEntry)
    lines.push('>')
    if (exported === undefined) {
      lines.push(`> **\`import { ${name} } from '@cascivo/react'\` resolves to none of these** —`)
      lines.push('> every entry with this name is copy-paste only.')
    } else if (exported === entry) {
      lines.push(`> **\`import { ${name} } from '@cascivo/react'\` gives you THIS one.**`)
    } else {
      lines.push(
        `> **\`import { ${name} } from '@cascivo/react'\` does NOT give you this page's component** —`,
      )
      lines.push(`> it resolves to \`${exported.name}\`, which has a different prop surface.`)
      lines.push(
        entry.install
          ? `> Get this one from its own package: \`import { ${name} } from '${entry.install}'\`.`
          : `> This entry is copy-paste only: \`npx cascivo add ${entry.name}\`.`,
      )
    }
    lines.push('')
  }

  // The symbol(s) to import. For compound/imperative modules whose display name
  // is not itself an export (SkipNav → SkipNavLink/SkipNavTarget), the manifest
  // overrides via `importSymbols`; otherwise the display name is the export.
  const exportName = meta?.importSymbols ?? meta?.name ?? entry.name
  const pkg = packageFor(entry)

  lines.push('## Install')
  lines.push('')
  if (entry.install) {
    // npm-distributed (charts, flow, editor): install the package, no copy-paste.
    lines.push(`Ships in the \`${entry.install}\` package — install it (no copy-paste):`)
    lines.push('')
    lines.push('```sh')
    lines.push(`pnpm add ${entry.install}`)
    lines.push('```')
    lines.push('')
    lines.push('```tsx')
    lines.push(`import { ${exportName} } from '${entry.install}'`)
    if (entry.styles) {
      // Not "required": the package entry imports its own stylesheet, so a bundler already
      // has it. It IS required on a no-bundler or SSR-externalised build, where the CSS-free
      // `node` twin is what loads (2026-08-14 §10 — two packages, opposite stated defaults).
      const note =
        entry.type === 'chart'
          ? 'bundler: automatic. Needed only for no-bundler / SSR-externalised builds, where ' +
            'skipping it renders the screen-reader data-table fallback visibly'
          : 'bundler: automatic. Needed only for no-bundler / SSR-externalised builds'
      lines.push(`import '${entry.styles}' // ${note}`)
    }
    lines.push('```')
    lines.push('')
  } else {
    lines.push('Copy-paste the source (you own and can edit it):')
    lines.push('')
    lines.push('```bash')
    lines.push(`npx cascivo add ${entry.name}`)
    lines.push('```')
    lines.push('')
    if (pkg === '@cascivo/react') {
      lines.push('Or use it from the prebuilt package without copying:')
      lines.push('')
      lines.push('```tsx')
      lines.push(`import { ${exportName} } from '@cascivo/react'`)
      lines.push('```')
      lines.push('')
    } else {
      // Say what to do INSTEAD, not just what isn't available: an adopter who reads
      // "not importable" and nothing else hand-writes the component from scratch.
      lines.push(
        `_Copy-paste only — \`${exportName}\` is not exported from \`@cascivo/react\`. ` +
          `Run the command above to own the source, or compose it from the exported ` +
          `primitives (\`Flex\`, \`Grid\`, \`Heading\`, …)._`,
      )
      lines.push('')
    }
  }

  lines.push('## Category')
  lines.push('')
  lines.push(`\`${entry.category}\``)
  lines.push('')

  if (meta?.variants && meta.variants.length > 0) {
    lines.push('## Variants')
    lines.push('')
    lines.push(meta.variants.map((v) => `- \`${v}\``).join('\n'))
    lines.push('')
  }

  if (meta?.sizes && meta.sizes.length > 0) {
    lines.push('## Sizes')
    lines.push('')
    lines.push(meta.sizes.map((s) => `- \`${s}\``).join('\n'))
    lines.push('')
  }

  if (meta?.states && meta.states.length > 0) {
    lines.push('## States')
    lines.push('')
    lines.push(meta.states.map((s) => `- \`${s}\``).join('\n'))
    lines.push('')
  }

  lines.push('## Props')
  lines.push('')
  lines.push(propsTable(meta?.props ?? []))

  if (meta?.agent && meta.agent.actions.length > 0) {
    lines.push('## Agent actions')
    lines.push('')
    lines.push(
      meta.agent.actions
        .map((a) => `- \`${a.name}${a.args ? `(${a.args})` : '()'}\` → \`${a.prop}\``)
        .join('\n'),
    )
    if (meta.agent.secret) lines.push('', 'Value is secret: redact it in snapshots.')
    if (meta.agent.confirm) lines.push('', 'Requires confirmation before acting.')
    lines.push('')
  }

  if (meta?.typeDefs && meta.typeDefs.length > 0) {
    lines.push('## Object types')
    lines.push('')
    lines.push(typeDefsSection(meta.typeDefs))
  }

  if (meta?.examples && meta.examples.length > 0) {
    lines.push('## Examples')
    lines.push('')
    for (const ex of meta.examples) {
      lines.push(`### ${ex.title}`)
      lines.push('')
      if (ex.description) {
        lines.push(ex.description)
        lines.push('')
      }
      lines.push('```tsx')
      lines.push(ex.code)
      lines.push('```')
      lines.push('')
    }
  }

  if (meta?.clientJs) {
    const RUNTIME_COST: Record<string, string> = {
      none: 'None. Renders complete and correct with JavaScript disabled, and can be rendered directly from a React Server Component without hydrating.',
      enhancement:
        'Enhancement only. The component still does its job with JavaScript disabled — the server-rendered HTML is correct and nothing is unreachable; client JS adds polish on top.',
      // Deliberately function-based, not content-based: the markup may be entirely present
      // and the component still count as `required`. Calendar server-renders a complete
      // month grid whose days are JS-only buttons, so no date can be picked; Tabs renders
      // one panel and cannot reach the others. See client-js-parity.test.ts.
      required:
        "Required. The component's primary job needs client JavaScript, so do not render it from a Server Component without hydrating — even if some or all of its markup appears in the server HTML.",
    }
    lines.push('## Client JavaScript')
    lines.push('')
    lines.push(RUNTIME_COST[meta.clientJs] ?? meta.clientJs)
    lines.push('')
  }

  if (meta?.tokens && meta.tokens.length > 0) {
    lines.push('## Design tokens')
    lines.push('')
    lines.push(meta.tokens.map((t) => `- \`${t}\``).join('\n'))
    lines.push('')
  }

  if (meta?.accessibility) {
    const a11y = meta.accessibility
    lines.push('## Accessibility')
    lines.push('')
    lines.push(`- **WCAG level:** ${a11y.wcag}`)
    lines.push(`- **ARIA role:** \`${a11y.role}\``)
    if (a11y.keyboard && a11y.keyboard.length > 0) {
      lines.push(`- **Keyboard:** ${a11y.keyboard.join(', ')}`)
    }
    lines.push('')
  }

  if (entry.dependencies && entry.dependencies.length > 0) {
    lines.push('## Dependencies')
    lines.push('')
    lines.push(entry.dependencies.map((d) => `- \`${d}\``).join('\n'))
    lines.push('')
  }

  if (entry.tags && entry.tags.length > 0) {
    lines.push('## Tags')
    lines.push('')
    lines.push(entry.tags.join(', '))
    lines.push('')
  }

  // Freshness stamp — lets a reader (or the post-deploy check) tell which registry
  // version produced this served doc. A stale deployed copy is otherwise invisible.
  if (stamp) {
    lines.push('---')
    lines.push('')
    lines.push(stamp)
    lines.push('')
  }

  return lines.join('\n')
}

/**
 * Published `@cascivo/*` package versions, read from the workspace at generation time.
 *
 * Derived rather than hand-listed: a hand-kept version line is the same Mechanism-B defect
 * as a hand-kept dependency list, and it would go stale on the first release.
 */
function packageVersions(): [string, string][] {
  const dir = join(ROOT, 'packages')
  const out: [string, string][] = []
  for (const entry of readdirSync(dir)) {
    let pkg: { name?: string; version?: string; private?: boolean }
    try {
      pkg = JSON.parse(readFileSync(join(dir, entry, 'package.json'), 'utf8')) as typeof pkg
    } catch {
      continue
    }
    if (pkg.private === true || !pkg.name || !pkg.version) continue
    out.push([pkg.name, pkg.version])
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]))
}

function generateLlmsTxt(registry: Registry, entries: RegistryEntry[]): string {
  // Root-served (cascivo.com) vs docs-served (docs.cascivo.com). Per-component
  // markdown, context, and catalogs live only on the docs site, so link to them
  // absolutely — that way this file is correct whether it is fetched from
  // cascivo.com/llms.txt or docs.cascivo.com/llms.txt.
  const SITE = 'https://cascivo.com'
  // Single canonical host. cascivo.com serves the docs, /llms/*, /context/*, and the
  // catalogs at these same paths; docs.cascivo.com is retired (301 → cascivo.com).
  const DOCS = SITE
  const REPO = 'https://github.com/cascivo/cascivo'

  // Icon catalog — generated by scripts/icons/generate.mjs (runs earlier in
  // `pnpm regen`). Tolerate its absence so a standalone llms:generate works. Pull
  // a small concept→name legend from entries whose names differ from the familiar
  // Lucide/Radix ones, so an agent doesn't guess `LayoutDashboard`/`Rocket` and miss.
  let iconCount = 0
  const iconLegend: string[] = []
  try {
    const cat = JSON.parse(readFileSync(join(OUT_DIR, 'icons.catalog.json'), 'utf8')) as {
      count: number
      icons: { pascalName: string; aliases?: string[] }[]
    }
    iconCount = cat.count
    // Curated, high-traffic concepts; show the first foreign alias for each.
    const wanted = ['Dashboard', 'Spaceship', 'Settings', 'Trash', 'Zap', 'GitBranch']
    const byName = new Map(cat.icons.map((i) => [i.pascalName, i]))
    for (const name of wanted) {
      const alias = byName.get(name)?.aliases?.[0]
      if (alias && alias.toLowerCase() !== name.toLowerCase()) iconLegend.push(`${alias}→${name}`)
    }
  } catch {
    iconCount = 0
  }

  const lines: string[] = []

  const chartCount = entries.filter((e) => e.type === 'chart').length
  const overlayCount = entries.filter((e) => e.category === 'overlay').length
  // Two different sets share the word "block": registry components of type block (whole-screen
  // compositions such as `block/login-page`) and the top-level page blocks a blueprint renders.
  // One combined count read as a contradiction against the index's "N page blocks".
  const pageBlockCount = registry.blocks?.length ?? 0
  const blockComponentCount = entries.filter((e) => e.type === 'block').length - pageBlockCount

  lines.push('# cascivo — The CSS-native, signal-driven, AI-first React design system')
  lines.push('')
  // Top-of-file freshness stamp — a reader that truncates a large file still sees the
  // version. Docs describe the repo's `main`; the installed package versions may lag,
  // so diff API deltas via breaking-changes.json before assuming a documented symbol
  // exists in your installed version.
  lines.push(
    `_registry v${registry.version} · generated ${registry.generatedAt} · docs track \`main\`; ` +
      `compare with ${SITE}/registry.json \`.version\` for staleness, and ${DOCS}/breaking-changes.json for installed-vs-documented API drift._`,
  )
  lines.push('')
  // Name the package versions these docs describe. The abstract "docs track `main`" above
  // is not actionable: these docs deploy continuously while the packages ship versioned, so
  // llms.txt can describe unreleased behaviour. It did — `cascivo.platform` was added to the
  // canonical @layer order one day before an adopter read this file, compared it against the
  // `@cascivo/tokens` in their node_modules, and correctly reported a contradiction. With
  // the versions named, a reader can tell in one line whether this page describes what they
  // have installed.
  lines.push(
    `_Describes: ${packageVersions()
      .map(([name, version]) => `${name}@${version}`)
      .join(
        ' · ',
      )}. If your installed versions are lower, a documented behaviour may not have shipped yet._`,
  )
  lines.push('')
  lines.push('cascivo is a React design system you can consume two ways: copy-paste the source')
  lines.push('(`npx cascivo add <name>` — shadcn model, you own the code) or install the prebuilt')
  lines.push('`@cascivo/react` package (use without copying). Components are signal-driven (Preact')
  lines.push(
    'Signals), styled with modern CSS (@layer / @container / :has() / oklch), themed via the',
  )
  lines.push(
    '`data-theme` attribute, and WCAG 2.2 AA. Every component ships a machine-readable manifest,',
  )
  lines.push('so this file plus the linked resources are enough to build with cascivo.')
  lines.push('')
  lines.push(
    `This is not a layout-only system: it includes ${overlayCount} overlay/menu components`,
  )
  lines.push(
    '(dropdown, menu, context menu, combobox, command palette, multi-select) with keyboard',
  )
  lines.push(
    'navigation, focus management, and outside-click dismissal already implemented — do not',
  )
  lines.push(
    `hand-roll that behavior or reach for a separate headless library. It also ships ${chartCount}`,
  )
  lines.push(
    `chart types (\`@cascivo/charts\` — line, area, bar, sparkline, KPI, heatmap, and more) and`,
  )
  lines.push(
    `${blockComponentCount} block components and ${pageBlockCount} page blocks (dashboards, stats cards, app shells) so a request like`,
  )
  lines.push(
    '"build a dashboard with usage sparklines and a project switcher" maps to existing parts —',
  )
  lines.push(
    'see `select_component`/`list_components` below before generating custom SVG or ARIA code.',
  )
  lines.push('')
  lines.push('## Start here')
  lines.push('')
  lines.push(
    "- **Can't reach this site? The whole docs surface is also an npm package — no web access needed:** " +
      '`npx -y @cascivo/docs` prints this index; `npx @cascivo/docs <component>` prints one reference; ' +
      '`npx @cascivo/docs --full` prints the entire library. It reaches you through the same npm registry ' +
      'that installed your packages — the channel that works when npmjs.com and cascivo.com are blocked or offline.',
  )
  lines.push(
    '- **Want to SEARCH the docs instead of reading them? Install the docspack:** ' +
      '`pnpm add -D @cascivo/docspack docspack && npx docspack sync`, then ' +
      '`docspack ask "how do I theme a component"` answers from a local SQLite index — offline, ' +
      'capped at 3 chunks so it never floods your context, and scoped to the versions your ' +
      'lockfile installed rather than whatever this site documents today. Same documentation as ' +
      '`@cascivo/docs`, queried instead of printed. One line in AGENTS.md/CLAUDE.md is the whole setup; ' +
      '`npx docspack mcp` serves the same index over MCP.',
  )
  lines.push(
    `- **Everything in ONE file (no follow-up fetches — fetch this if you can only fetch once):** ${SITE}/llms-full.txt (offline: \`npx @cascivo/docs --full\`)`,
  )
  lines.push(
    `- Getting started, fetchable as plain markdown (install steps, no browser needed): ${SITE}/docs/getting-started.md`,
  )
  lines.push(`- Docs (per-component reference, props, live examples): ${SITE}/docs`)
  lines.push(`- Storybook (every variant, interactive): https://storybook.cascivo.com`)
  lines.push(`- Source (MIT): ${REPO}`)
  lines.push(`- This file: ${SITE}/llms.txt`)
  lines.push('')
  lines.push('## Machine-readable resources (AI-first)')
  lines.push('')
  lines.push(
    `- Full text bundle — this file with every component reference inlined (single fetch): ${SITE}/llms-full.txt`,
  )
  lines.push(
    '- **Searchable local index — `@cascivo/docspack`.** This whole surface, pre-chunked with a ' +
      '[docspack](https://docspack.dev) manifest, indexed into SQLite FTS5 on your machine. ' +
      '`npx docspack ask "<question>"` / `docspack search` / `docspack mcp`. Prefer it over ' +
      'fetching a URL per question: no network, version-scoped to your lockfile, and a bounded ' +
      'answer instead of a whole page.',
  )
  lines.push(`- Registry — index of every component (JSON): ${SITE}/registry.json`)
  lines.push(
    `- shadcn/v0-compatible registry (install with the shadcn CLI or "Open in v0"): ${SITE}/r/shadcn/registry.json`,
  )
  lines.push(`- Per-component AI docs (props, examples, a11y, tokens): ${DOCS}/llms/<name>.md`)
  lines.push(`- Page-block AI docs are namespaced: ${DOCS}/llms/block/<name>.md`)
  lines.push(
    '- No web access? The shipped `@cascivo/react` `dist/index.d.ts` is a flat rollup — every',
  )
  lines.push(
    '  component `…Props` interface is declared there in full, documentation-grade API reference,',
  )
  lines.push(
    '  and it is grep-friendly (one import/export name per line). The shared VOCABULARY types',
  )
  lines.push(
    '  (`Tone`, `SpaceStep`, `ThemeProviderProps`, `LinkComponentProps`, …) are imported from',
  )
  lines.push(
    '  `@cascivo/core` at the top of that file rather than redeclared — inlining them makes the',
  )
  lines.push(
    '  dts bundler alias every prop to `ToneInput$1`. Import them from `@cascivo/react/types`,',
  )
  lines.push("  which needs no extra install: `import type { Tone } from '@cascivo/react/types'`.")
  lines.push(
    `- Component index (every entry + channel + doc URL, plain markdown): ${SITE}/docs/components.md`,
  )
  lines.push(
    `- A wrong/guessed name under /llms/*, /context/*, or /r/* returns HTTP 404 with a short hint`,
  )
  lines.push(
    '  body (not the HTML SPA) — trust the 404, then look up the real name in the index below.',
  )
  lines.push(`- Per-component context (intent, when-to-use, boundaries): ${DOCS}/context/<name>.md`)
  lines.push(
    '  (`/context/<name>.md` is the condensed intent summary for a context window; `/llms/<name>.md` above is the full reference.)',
  )
  lines.push(
    '- **Props: the shipped `.d.ts` is authoritative.** Ctrl-click any import, or read node_modules/@cascivo/react/dist/index.d.ts. It carries @defaultValue, the design rationale, and ⚠ warnings for the specific mistakes previous adopters made. When it and any other surface disagree, it wins. See /docs/getting-started.md#where-the-documentation-lives.',
  )
  lines.push(`- Context bundle (all intent + boundaries + rules): ${DOCS}/context.json`)
  lines.push(
    `- Token catalog (closed set: every --cascivo-* the system declares OR reads as an author hook, incl. per-component knobs like --cascivo-sidenav-inline-size, + layer + default): ${DOCS}/tokens.catalog.json`,
  )
  lines.push(
    `- Icon catalog (every @cascivo/icons icon + keywords/category): ${DOCS}/icons.catalog.json`,
  )
  lines.push(
    `- Tokens as W3C Design Tokens (DTCG 2025.10, for Figma variables / Tokens Studio / Style Dictionary; themes via the resolver): ${DOCS}/tokens/dtcg/cascivo.resolver.json`,
  )
  lines.push(`- DESIGN.md (single-file design summary for prompt-to-UI tools): ${DOCS}/DESIGN.md`)
  lines.push(
    `- UI that does not look generated (one-file instructions for any agent, any stack; read it before designing a page): ${DOCS}/anti-slop-ui.md`,
  )
  lines.push(
    `- Breaking/feature changes (major+minor releases per package — detect API drift): ${DOCS}/breaking-changes.json`,
  )
  lines.push('')
  lines.push('## Icons')
  lines.push('')
  lines.push(
    `${iconCount} stroked 24×24 \`currentColor\` SVG icons ship as tree-shakeable named exports`,
  )
  lines.push("from `@cascivo/icons` (e.g. `import { Camera, Anchor } from '@cascivo/icons'`).")
  lines.push(`Browse and search them at ${DOCS}/docs/icons; the full machine-readable list (names,`)
  lines.push(`keywords, aliases, categories) is ${DOCS}/icons.catalog.json.`)
  lines.push('')
  lines.push(
    'Names differ from Lucide/Radix — resolve intent via the catalog `keywords` + `aliases` fields',
  )
  lines.push('rather than guessing an export name (a wrong guess is a wasted compile).')
  if (iconLegend.length > 0) {
    lines.push(`Common mappings: ${iconLegend.join(', ')}. Version-control icons exist:`)
    lines.push('`GitBranch`, `GitCommit`, `GitMerge`, `GitPullRequest`.')
  }
  // The same legend, for COMPONENT names. An adopter imported `Switch` (what Radix, MUI,
  // Chakra, shadcn and HeadlessUI all call it), got "not exported", and had to look it up
  // (2026-08-21 report item 3). The icon legend above had solved this for icons for months.
  const componentLegend = entries
    .flatMap((e) => {
      const display = displayNameOf(e)
      // Skip an alias that IS the display name (`NativeSelect` aliases `native-select`): it
      // is there so `cascivo add NativeSelect` resolves, and as a legend row it teaches
      // nothing.
      const foreign = (e.aliases ?? []).find((a) => a.toLowerCase() !== display.toLowerCase())
      return foreign ? [`${foreign}→${display}`] : []
    })
    .sort()
  if (componentLegend.length > 0) {
    lines.push('')
    lines.push('Component names differ from peer systems too. `Switch` IS `Toggle`; `Dialog` IS')
    lines.push('`Modal`. Every mapping below resolves for real — `cascivo add switch` installs')
    lines.push('`toggle`, the MCP `get_component("Dialog")` returns `modal`, and')
    lines.push("`import { Switch } from '@cascivo/react'` compiles.")
    lines.push(`Mappings: ${componentLegend.join(', ')}.`)
  }
  lines.push('')
  lines.push('Pure-CSS glyphs (experimental): a small opt-in set of UI glyphs, rendered with')
  lines.push('`clip-path: shape()` and no SVG — color via `currentColor`, size via')
  lines.push('`--cascivo-glyph-size`, plus zero-JS state morphs via `transition: clip-path`.')
  lines.push(
    "Use `import { Glyph } from '@cascivo/icons'` with `import '@cascivo/icons/glyphs.css'`,",
  )
  lines.push('or the class form `<span class="cascivo-glyph" data-glyph="chevron-down">`. Glyphs:')
  lines.push('`chevron-{down,up,left,right}`, `x`, `check`, `plus`, `minus`, `menu`,')
  lines.push('`arrow-{right,left,up,down}`, and the `chevron-toggle` morph. Baseline-2026 only')
  lines.push('(Chrome 135+, Safari 18.4+, Firefox 148+) — painting is gated behind `@supports`;')
  lines.push('prefer the SVG icons for a wider browser floor or for print.')
  lines.push('')
  lines.push('## Email (@cascivo/email)')
  lines.push('')
  lines.push('HTML email is a separate render target with its own primitives — do NOT send')
  lines.push('`@cascivo/react` components through an email. Clients strip `<style>`, ignore `rem`,')
  lines.push('and Outlook Windows renders through Word: no flex, no grid, no custom properties.')
  lines.push('')
  lines.push(
    "`import { renderEmail, Html, Head, Body, Preview, Container, Section, Text } from '@cascivo/email'`",
  )
  lines.push('— table-based, inline-styled, no client JS, no runtime dependencies. Themed from the')
  lines.push('same twelve themes, resolved to literal hex at render time.')
  lines.push('')
  lines.push('The whole component set, and the ONLY components valid inside an email:')
  lines.push('')
  lines.push('- Document: `Html`, `Head`, `Body`, `Preview`, `Style`')
  lines.push('- Layout: `Container`, `Section`, `Row`, `Column`, `Spacer`, `Hr`')
  lines.push('- Typography: `Heading`, `Text`, `Link`, `List`, `Footer`')
  lines.push('- Content: `Button`, `Card`, `Alert`, `Badge`, `Img`, `Markdown`')
  lines.push('')
  lines.push('Props, defaults and a worked example for each, with rendered previews:')
  lines.push(`${SITE}/docs/email-primitives.md (${SITE}/docs/email/components).`)
  lines.push('')
  lines.push(
    '- `renderEmail(element, { theme, subject, tier })` -> `{ html, text, preheader, stats }`.',
  )
  lines.push('  `assertSendable(result)` throws on a missing subject/preheader/text or a body over')
  lines.push('  the Gmail clip budget. `analyze(html)` says where the bytes went.')
  lines.push('- `Markdown` renders runtime-fetched prose (an allowlisted node set, straight to the')
  lines.push('  primitives — raw HTML in the source stays literal text, and only `http:`/`https:`/')
  lines.push('  `mailto:` URLs are emitted).')
  lines.push(
    '- `lint(html, features)` checks a render against the Can I email matrix. The matrix is',
  )
  lines.push(
    '  NOT bundled (it is ~483 KB) — fetch https://www.caniemail.com/api/data.json and pass',
  )
  lines.push('  it through `indexFeatures(data)`.')
  lines.push(
    '- `planMigration(importedNames)` maps a React Email template onto the cascivo set and',
  )
  lines.push('  names every gap with its reason.')
  lines.push(
    '- Fonts repeat inline on every text element because Outlook does not inherit them into',
  )
  lines.push(
    '  table content. Shorten or rebrand the stack with `--cascivo-email-font-{sans,serif,mono}`',
  )
  lines.push('  on the palette passed to `renderEmail({ theme })`.')
  lines.push('')
  lines.push(
    `Full recipe: ${SITE}/docs/recipe-email.md. Components: ${SITE}/docs/email-primitives.md. ` +
      `Client support: ${SITE}/docs/email-client-support.md.`,
  )
  lines.push('')
  lines.push('## How to use it')
  lines.push('')
  lines.push('Two consumption paths — they share the same tokens/themes and can coexist:')
  lines.push('')
  lines.push('A. Prebuilt package — fastest, use without copying source:')
  lines.push('')
  lines.push('```sh')
  lines.push('pnpm add @cascivo/react @cascivo/themes @preact/signals-react')
  lines.push('```')
  lines.push('')
  lines.push('```tsx')
  lines.push("import '@cascivo/react/styles.css' // component styles (structure only)")
  lines.push(
    "import '@cascivo/themes/light-dark.css'  // tokens (once) + base typography + light & dark",
    '                                       // swap for all.css only if you ship a theme picker (all fifteen, ~2x)',
  )
  lines.push("import { Button, Card } from '@cascivo/react'")
  lines.push('```')
  lines.push('')
  lines.push(
    '   CSS note: with a bundler (CSR) per-component CSS auto-includes and tree-shakes, so the',
  )
  lines.push(
    '   `@cascivo/react/styles.css` line above is optional; under Vite SSR / TanStack Start it is',
  )
  lines.push('   required (see SSR SETUP below) and ships the full sheet (~273 KB / ~37 KB gzip).')
  lines.push('')
  lines.push(
    '   TypeScript note: the bare `.css` side-effect imports above need ambient CSS-module types or',
  )
  lines.push(
    '   `tsc --noEmit` errors with TS2307 (TS2882 under noUncheckedSideEffectImports). Add',
  )
  lines.push(
    '   `src/vite-env.d.ts` with `/// <reference types="vite/client" />`, or `declare module \'*.css\'`.',
  )
  lines.push('')
  lines.push(
    '   Dashboards / data viz: charts are a SEPARATE install — `pnpm add @cascivo/charts`, then',
  )
  lines.push(
    "   `import { AreaChart } from '@cascivo/charts'`. `@cascivo/react` exports no charts. The code",
  )
  lines.push(
    '   editor (`@cascivo/editor`) and flow canvas (`@cascivo/flow`) are separate installs too.',
  )
  lines.push('')
  lines.push('   Trade-offs: smallest setup, updates via npm; you do not edit component internals.')
  lines.push('')
  lines.push('   Themes: two recipes. `@cascivo/themes/all` = tokens + base + light + dark')
  lines.push('   (~41 KB / ~9 KB gzip). Shipping ONE theme? Import `@cascivo/themes/base` +')
  lines.push('   `@cascivo/themes/<name>` instead (~28 KB / ~7 KB gzip). The export name IS the')
  lines.push(
    `   attribute value: import \`@cascivo/themes/dark\` and set \`data-theme="dark"\`. ${THEMES.length}`,
  )
  lines.push(`   first-party themes: ${THEMES.join(', ')} (\`base\` = required`)
  lines.push('   scaffold, not a theme;')
  lines.push(
    '   `tailwind` = a bridge stylesheet). For a user-switchable theme use `<ThemeProvider>`',
  )
  lines.push('   + `themePreloadScript()` (no-FOUC SSR); for a fixed theme hard-code `data-theme`')
  lines.push(
    '   on `<html>`. Initial-theme precedence: persisted > `defaultTheme` (if passed) > OS',
  )
  lines.push('   `prefers-color-scheme` > light — pass `defaultTheme` to keep a dark app dark on a')
  lines.push('   light-OS visitor. Under SSR add `suppressHydrationWarning` to the `<html>` the')
  lines.push('   preload script writes to. Full table + SSR recipe: docs/getting-started.md.')
  lines.push('')
  lines.push('B. Copy-paste source — own and customize the code (shadcn model):')
  lines.push('')
  lines.push('```sh')
  lines.push('npx cascivo add button card')
  lines.push('```')
  lines.push('')
  lines.push(
    '   Runtime deps for copied source: `@cascivo/core`, `@cascivo/tokens`, `@cascivo/themes`, and the',
  )
  lines.push(
    '   `@preact/signals-react` peer. `cascivo init` installs all of them (plus `cascivo` as a dev dep',
  )
  lines.push(
    '   for the generated config); `cascivo add` installs any extra a component declares (e.g. @cascivo/i18n).',
  )
  lines.push('')
  lines.push('   Trade-offs: full control over internals; updates are a manual re-add.')
  lines.push('')
  lines.push(
    'Required CSS import order (both paths): components -> tokens+theme -> brand overrides (last).',
  )
  lines.push('`@cascivo/react/styles.css` is structure-only and needs a theme + tokens for color.')
  lines.push('')
  lines.push(
    'Charts, the code editor, and flow ship their own stylesheet — and import it themselves, so on',
  )
  lines.push(
    'a BUNDLER build there is nothing to add: `dist/index.js` starts with `import "./charts.css"`.',
  )
  lines.push("Import `'@cascivo/charts/styles.css'` (likewise `@cascivo/editor/styles.css`,")
  lines.push(
    '`@cascivo/flow/styles.css`) only for a NO-BUNDLER build, or an SSR setup that externalises',
  )
  lines.push(
    'dependencies — there the CSS-free `node` export condition loads and nothing pulls the sheet in.',
  )
  lines.push(
    "Skipping it on those paths renders the chart's screen-reader data-table fallback visibly.",
  )
  lines.push('Importing it when you did not need to is harmless; the bundler dedupes it.')
  lines.push('')
  // SSR: state the CURRENT truth first. This block used to lead with "Two required steps:
  // ssr.noExternal …", which stopped being true at @cascivo/react 0.10 — and llms.txt is the
  // file an agent is most likely to fetch as its ONE context source, so the stale version
  // shipped dead config into new apps while docs/USING-WITH-VITE-SSR.md said the opposite.
  // Keep this in sync with that guide; `claims:check` fails if `noExternal` is presented as
  // unconditionally required again.
  lines.push('SSR (Vite SSR / TanStack Start / Remix / workerd): works with ZERO Vite config on')
  lines.push(
    '`@cascivo/react` >= 0.10 — no `ssr.noExternal`, no plugin, no `<ClientOnly>` wrappers. The',
  )
  lines.push(
    'package ships a CSS-free copy of its module graph under the `node` export condition, so a',
  )
  lines.push('server ESM loader never sees a `.css` import. Charts server-render and hydrate too.')
  lines.push(
    'Import a theme once in your root route/entry for color: `@cascivo/themes/all.css` (or the',
  )
  lines.push('all-in-one `@cascivo/react/styles.css`).')
  lines.push(
    'ONLY on `@cascivo/react` < 0.10: an unconfigured SSR build throws `Unknown file extension',
  )
  lines.push(
    '".css"` — pin >= 0.10, or add `ssr: { noExternal: [/^@cascivo\\//] }` (or the `cascivoSsr()`',
  )
  lines.push(
    'plugin from `@cascivo/vite-plugin`). Full recipe + the legacy path: USING-WITH-VITE-SSR.md.',
  )
  lines.push('')
  lines.push('C. shadcn CLI / v0 — install any component from the shadcn-compatible registry:')
  lines.push('')
  lines.push('```sh')
  lines.push(`npx shadcn@latest add ${SITE}/r/shadcn/button.json`)
  lines.push('```')
  lines.push('')
  lines.push(
    'Every registry item inlines its own source and lists its cascivo dependencies as absolute',
  )
  lines.push(
    `\`${SITE}/r/shadcn/<name>.json\` URLs, so the shadcn CLI resolves them transitively. To add`,
  )
  lines.push(
    'cascivo as a named registry in `components.json` (then `npx shadcn add @cascivo/<name>`):',
  )
  lines.push('')
  lines.push('```json')
  lines.push(`{ "registries": { "@cascivo": "${SITE}/r/shadcn/{name}.json" } }`)
  lines.push('```')
  lines.push('')
  lines.push(`The registry index (all items) is ${SITE}/r/shadcn/registry.json.`)
  lines.push('')
  lines.push('## CSS layer contract (follow when generating or editing CSS)')
  lines.push('')
  lines.push('cascivo styles live in cascade layers. Layer order beats selector specificity, so:')
  lines.push('')
  lines.push(
    '1. Every declaration goes inside an `@layer` block. Unlayered CSS beats all layers regardless',
  )
  lines.push('   of specificity — never emit it.')
  lines.push(
    '2. Never invent layer names. The only layers you write: your app slot (e.g. `cascivo.example`,',
  )
  lines.push(
    '   declared in your order statement) for page styles, and `@layer cascivo.override { … }` for',
  )
  lines.push('   hotfixes/one-off overrides — it beats everything cascivo ships.')
  lines.push(
    '3. Never nest layers deeper than the shipped `cascivo.blocks.<name>` pattern. For sub-elements',
  )
  lines.push(
    '   (a badge in a card, a dot in a badge) use native CSS nesting inside one layer block, not new',
  )
  lines.push('   sublayers.')
  lines.push(
    '4. Third-party CSS: `@import url(…) layer(vendor);` with `vendor` declared before the cascivo',
  )
  lines.push('   layers. Never import vendor CSS from JavaScript.')
  lines.push('5. Style with `--cascivo-*` tokens, not raw values.')
  lines.push('')
  lines.push('Canonical order (lowest → highest priority):')
  lines.push(
    '`@layer vendor, cascivo.reset, cascivo.base, cascivo.tokens, cascivo.component, cascivo.platform, cascivo.theme, cascivo.blocks, cascivo.override;`',
  )
  lines.push(`Full recipe: ${REPO}/blob/main/docs/CSS-LAYERS-PITFALL.md.`)
  lines.push('')
  lines.push('## Shared vocabulary types (importing Tone / SpaceStep)')
  lines.push('')
  lines.push(
    '`Status.status` and `Badge.variant` are typed `ToneInput`; every layout `gap` is a numeric',
  )
  lines.push('`SpaceStep`. To name those types — e.g. a `Record<DeployState, Tone>` map, which')
  lines.push('almost every dashboard writes:')
  lines.push('')
  lines.push("- Prebuilt path: `import type { Tone } from '@cascivo/react/types'`")
  lines.push("- Copied-source path: `import type { Tone } from '@cascivo/core'`")
  lines.push('')
  lines.push(
    'The subpath exports Tone, ToneAlias, ToneInput, Progress, ProgressAlias, ProgressInput,',
  )
  lines.push(
    'SpaceStep, RovingOrientation. Do NOT add @cascivo/core to a prebuilt app to reach them —',
  )
  lines.push('it is a transitive dependency there and pinning it creates a lockstep-version trap.')
  lines.push('')
  lines.push('## Routing (two kinds of link, wired two different ways)')
  lines.push('')
  lines.push(
    'Getting this wrong is the single most-reported friction in adopter reports. There is no',
  )
  lines.push('third mechanism — do not intercept `onClick`, and do not wrap nav items by hand.')
  lines.push('')
  lines.push(
    '1. **Config-driven navs** (SideNav, ShellHeader, Breadcrumb, Switcher, Dock) render through a',
  )
  lines.push('   module singleton. Register your router `Link` ONCE at app startup:')
  lines.push('   ```tsx')
  lines.push("   import { setLinkComponent } from '@cascivo/react'")
  lines.push("   import type { LinkComponentProps } from '@cascivo/react'")
  lines.push("   import { Link } from 'react-router' // or '@tanstack/react-router'")
  lines.push(
    "   setLinkComponent(({ href, ...rest }: LinkComponentProps) => <Link to={href ?? '#'} {...rest} />)",
  )
  lines.push('   ```')
  lines.push(
    "   React Router's `to` is required, so supply a fallback — cascivo passes `href: undefined`",
  )
  lines.push("   for a disabled item. Next.js's `Link` takes `href`, so `setLinkComponent(Link)`.")
  lines.push(
    '2. **Links you write in page content** use `asChild`, which puts cascivo styling on YOUR element:',
  )
  lines.push('   ```tsx')
  lines.push('   <Link asChild><RouterLink to="/projects/alpha">alpha</RouterLink></Link>')
  lines.push('   ```')
  lines.push(
    '   `Button`, `TabsTrigger` and the other `asChild`-capable components take the same treatment —',
  )
  lines.push('   URL-driven tabs should be real anchors, not `onValueChange` navigations.')
  lines.push('')
  lines.push(
    `Full guide (active-item prefix matching, URL-driven tabs, what \`asChild\` guarantees): ${SITE}/docs/using-with-a-router.md`,
  )
  lines.push('')
  lines.push('## Reactivity & state (signals, not React hooks)')
  lines.push('')
  lines.push(
    '**Consuming components requires no signals.** Pass plain props, use `useState` in YOUR own code,',
  )
  lines.push(
    'and render `<Button onClick={…}>` / `<Modal open={…}>` like any React library — you never need',
  )
  lines.push(
    '`useSignals()` unless your own component body reads a `signal.value` during render. Signals are',
  )
  lines.push('how cascivo works INTERNALLY; they are not a precondition for using it.')
  lines.push('')
  lines.push(
    'The rules below apply when you OWN reactive state — authoring a cascivo-style component, or opting',
  )
  lines.push(
    "into cascivo's reactive store. There, prefer signals over React hooks: mixing the two (mirroring a",
  )
  lines.push(
    'signal into `useState`, or vice-versa) causes the "state fights the DOM / toggle does nothing"',
  )
  lines.push(
    'bugs. And in any app WITHOUT the Babel signals transform (every consumer app), a component that',
  )
  lines.push(
    'reads `signal.value` in render MUST call `useSignals()` (from `@cascivo/core`) as its first',
  )
  lines.push('statement, or it never re-renders. When you do own reactive state, use these:')
  lines.push('')
  lines.push(
    '- Local state -> `const [count, setCount] = useSignalState(initial)`: read `count.value` in render, write `setCount(next)` / `setCount((n) => n + 1)`. Derived -> `useComputed(fn)`. The signal IS the state.',
  )
  lines.push(
    "  ⚠ WRITE THROUGH THE SETTER: never `count.value = next` on a signal a hook returned. That assignment fails the React Compiler build ('This value cannot be modified') and is reported by `react-hooks/immutability`, which `eslint-plugin-react-hooks@7` (`recommended-latest`) enables by default. The setter form passes both (checked by `pnpm compiler:check`). Writing `.value` on a MODULE-LEVEL `signal()` is fine. Existing code full of `x.value = …` writes: install `@cascivo/eslint-config` (spread `...cascivo` LAST) or set `'react-hooks/immutability': 'off'`, and keep it out of the Compiler. See /docs/using-with-strict-eslint.md.",
    "  ⚠ FLAT CONFIG ENTRY POINT: the plugin exports BOTH `configs['recommended-latest']` (legacy eslintrc) and `configs.flat['recommended-latest']`. In an `eslint.config.js` you MUST use `reactHooks.configs.flat['recommended-latest']` — the other one is accepted silently and applies no rules at all, so lint passes while checking nothing.",
    "  ⚠ VENDORED-SOURCE GLOB: `...cascivo` scopes its vendored-source rules to `src/components/ui/**`. If your `outputDir` differs, call `cascivoVendoredSource('<your-outputDir>/**')` instead — with the default glob every rule it scopes off silently stays on. cascivo runs real ESLint over every file `cascivo add` copies in CI (scripts/checks/host-lint/eslint), so the published config is executed, not asserted.",
  )
  lines.push(
    '- Controlled/uncontrolled prop bridged to a signal -> `useControllableSignal({ value, defaultValue, onChange })`.',
  )
  lines.push('- Side effects (DOM, listeners) -> `useSignalEffect(fn)`, never `useEffect`.')
  lines.push(
    '- Shared/app-wide state -> a module-level signal, imported anywhere. No React context needed.',
  )
  lines.push(
    '- Per-route / per-tenant effect disposal -> `useScope()` / `createScope()` (disposes on unmount; prevents signal leaks across navigation).',
  )
  lines.push('- Genuine internal state machine -> `createMachine` / `useMachine`.')
  lines.push(
    '- Forms -> `createForm` / `useForm` / `<Form>` / `field()` (`@cascivo/react`): a signal-backed store with sync/async + Standard Schema (zod/valibot) validation and optional `validateOnChange` — keystroke validation, zero re-renders.',
  )
  lines.push(
    "- Theming -> `<ThemeProvider>` + `useTheme()` / `setTheme()` + `themePreloadScript()` — import from **`@cascivo/core`** on BOTH install paths (`@cascivo/react` re-exports the same names; before 0.17.0 it shipped only from `@cascivo/react`, which told copy-paste adopters to install the full component package to get a theme signal): persists the choice and drives `data-theme`, SSR no-FOUC. `useTheme()` returns a TUPLE `[string, setTheme]` — the first element is the current theme **name** (a plain string; the component re-renders on change, no signal handling). Do NOT destructure `{ theme, setTheme }` (that is next-themes’ shape). Signal-native code (computed/effect/Preact) can grab the underlying signal via `themeSignal()`. ThemeProvider warns in dev if it sets a `data-theme` for which no `--cascivo-color-*` token resolves (you forgot the `@cascivo/themes` CSS import → grayscale app). `setTheme()` writes the SIGNAL; the mounted `<ThemeProvider>` writes the `data-theme` attribute — with no provider mounted the signal updates, `useTheme()` reports the new value, and nothing restyles (dev warns). Outside React (imperative shell, pre-hydration script) use `applyTheme(theme, target?)`, which writes the attribute directly and keeps the signal in sync. CSS bundles: `@cascivo/themes/light-dark.css` = light + dark (the common case); `@cascivo/themes/all.css` = all fifteen themes; `@cascivo/themes/<name>.css` = one theme. Initial-theme precedence: persisted > `defaultTheme` (if passed) > OS `prefers-color-scheme` > light; pass `defaultTheme` to override the OS. Controlled `<ThemeProvider value=…>` is SSR-safe by itself (emits an inline attribute setter); for the persisted flow add `suppressHydrationWarning` to the `<html>` the preload script writes to. During SSR and the hydration render `useTheme()` returns `'light'` (the real theme arrives one render later, so islands hydrate without #418): put theme-dependent visuals in CSS (`[data-theme='dark'] &`), not in a branch on `theme`. Astro `<ClientRouter>`: `themePreloadScript({ reapplyOn: 'astro:after-swap' })` keeps the theme across soft navigations. Never write a `useEffect` that toggles a `.dark` class.",
  )
  lines.push(
    "- Token names in TypeScript -> `import type { CascivoToken, CascivoColorToken } from '@cascivo/tokens/tokens'` (generated union of every `--cascivo-*` property — no CSS-file lookup).",
  )
  lines.push(
    '- Router links in config-driven navs (SideNav/ShellHeader/Breadcrumb/Dock/…) -> `setLinkComponent(YourLink)` once at startup. Import it (and the `LinkComponentProps` contract type) from `@cascivo/react` (re-exported there, so prebuilt-package users need NOT add `@cascivo/core`); copied source can import from `@cascivo/core`. Adapter: `setLinkComponent(({ href, ...rest }: LinkComponentProps) => <Link to={href} {...rest} />)` — spread the bag; the link stays a real `<a>` so middle-click/new-tab work.',
  )
  lines.push(
    '- Event-handler naming (predict the prop from what it receives): a **value** -> `onValueChange(value)` (Tabs, SegmentedControl, Combobox, MultiSelect, Toggle, Search, NumberInput, DatePicker, …); a raw DOM `ChangeEvent` -> `onChange(event)` (Checkbox, NativeSelect, PasswordInput, **Select**, **Slider** — these two wrap a real element and have NO `onValueChange`); activating an item -> `onSelect(value)` (Dropdown, OverflowMenu, chart points; on `Menu`/`ContextMenu` the `onSelect` lives on the *Item*, not the root). A few components keep a deprecated value-carrying `onChange` alias — prefer `onValueChange`.',
  )
  lines.push(`- ${collectionVocabularySentence(REGISTRY_PATH)}`)
  // The near-miss table from docs/AI-RULES.md, compressed. Every row is a real wrong guess
  // from a dated adopter report; `doc-api-drift.test.ts` fails if a row stops being true.
  lines.push(
    '- Near-miss prop names (each one a real adopter\'s wrong guess): `<Text tone=…>` -> **`muted`** (a boolean; `tone` is the SEVERITY vocabulary on Status/Badge/Timeline/SideNav, not text emphasis); `gap="4"` -> **`gap={4}`** (numeric SpaceStep); `<Flex justify=…>` with no `direction` is already VERTICAL (the default, unlike CSS/Chakra/MUI/Radix); `const { theme } = useTheme()` -> a TUPLE `const [theme, setTheme]`; `DataList orientation="vertical"` moves the VALUE under its label, it does not stack the items (they stack either way); `<DataListItem>` is an INTERFACE, not a component (`DataList` takes `items`). Three former near-misses are now accepted both ways and cost nothing: `import { Switch }` (= `Toggle`), `<OverflowMenu label=…>` (= `ariaLabel`), `<Field hint=…>` (= `description`).',
  )
  lines.push(
    `- ⚠ \`gap\` takes a NUMBER: \`gap={4}\`, not \`gap="4"\`. Every other size-ish prop is a string union (\`size="sm"\`, \`padding="md"\`), but the space scale is a numeric \`SpaceStep\` (1|2|3|4|5|6|8|10|12) — this applies to Flex/Grid/AutoGrid \`gap\` and \`AppShell.padding\`. One adopter wrote \`gap="4"\` and got 20 type errors in a single run.`,
  )
  lines.push(
    `- Items-prop-driven vs children-driven: \`DataList\`/\`StructuredList\`/\`Timeline\`/\`Steps\` take an \`items\` ARRAY; \`ListItem\`/\`ContainedListItem\`/\`MenuItem\`/\`TabsTrigger\` are composed as children. \`DataListItem\` is an INTERFACE, not a component — write <DataList items={[{ label, value }]} />, not <DataList><DataListItem/></DataList>. DataList items are { label, value } (NOT { term, description }, despite rendering a <dl>).`,
  )
  lines.push('')
  lines.push(
    `Full behavior/headless catalog: ${REPO}/blob/main/docs/HEADLESS.md. Enterprise friction -> primitive map: ${REPO}/blob/main/docs/ENTERPRISE-READINESS.md.`,
  )
  lines.push('')
  lines.push('## Versioning & compatibility')
  lines.push('')
  lines.push(
    'Packages version independently (changesets) — a low number on one package does not mean the',
  )
  lines.push(
    'whole system is behind. The compatibility truth is per-entry: every registry entry carries a',
  )
  lines.push(
    '`peerVersions` floor (e.g. `{ "@cascivo/i18n": ">=0.2.1" }`) for the packages its copied source',
  )
  lines.push(
    'needs. Pin exact versions, and after adding components run `cascivo doctor --drift` to catch an',
  )
  lines.push(
    `installed peer that is older than a copied component needs. Watch ${DOCS}/breaking-changes.json`,
  )
  lines.push('(major + minor releases per package) to detect API drift before upgrading.')
  lines.push('')
  lines.push('## Guides')
  lines.push('')
  lines.push(
    `All guides are fetchable as plain markdown at ${SITE}/docs/<slug>.md (no browser needed):`,
  )
  lines.push('')
  lines.push(`- Getting started (install, themes, SSR): ${SITE}/docs/getting-started.md`)
  lines.push(`- Reactivity & headless behavior primitives: ${SITE}/docs/headless.md`)
  lines.push(
    `- Enterprise readiness (friction -> primitive map: state, layout, theming, forms, tokens): ${SITE}/docs/enterprise-readiness.md`,
  )
  lines.push(
    `- Using cascivo with a router (React Router / TanStack Router / Next.js): ${SITE}/docs/using-with-a-router.md`,
  )
  lines.push(`- Theming & branding: ${SITE}/docs/theming.md`)
  lines.push(`- Using cascivo with Preact: ${SITE}/docs/using-with-preact.md`)
  lines.push(`- Using cascivo with Next.js (App Router / RSC): ${SITE}/docs/using-with-nextjs.md`)
  lines.push(`- Using cascivo with Vite SSR / TanStack Start: ${SITE}/docs/using-with-vite-ssr.md`)
  lines.push(
    `- Using cascivo with Tailwind v4 (@layer order + dark bridge): ${SITE}/docs/using-with-tailwind.md`,
  )
  lines.push(
    `- Strict host ESLint (scope stylistic rules off your components dir): ${SITE}/docs/using-with-strict-eslint.md`,
  )
  lines.push(`- Transactional & newsletter email (@cascivo/email): ${SITE}/docs/recipe-email.md`)
  lines.push(
    `- Payments, billing and email on Cloudflare (Stripe, Amazon SES, @cascivo/app): ${SITE}/docs/recipe-payments.md`,
  )
  lines.push(
    `- Sign-in, connected accounts and social posting (OAuth, Bluesky, Mastodon, LinkedIn, Threads, Buffer, ShareMenu): ${SITE}/docs/recipe-social.md`,
  )
  lines.push(
    `- Every @cascivo/email component, with props and examples: ${SITE}/docs/email-primitives.md`,
  )
  lines.push(
    `- Email client support matrix (what the conformance lint enforces): ${SITE}/docs/email-client-support.md`,
  )
  lines.push(
    `- Markup contract for HTML, htmx, Solid and Rust apps (@cascivo/css: cv-* classes + data-* attributes, typed class map, example): ${SITE}/docs/contract.md`,
  )
  lines.push(
    `- Static HTML from .cv text (cascivo-html Rust crate + CLI, no React): ${SITE}/docs/using-cascivo-html.md`,
    `- Static sites from Markdown, collections, i18n and RSS (cascivo-web Rust CLI, no React): ${SITE}/docs/using-cascivo-web.md`,
  )
  lines.push(
    `- Dynamic server-rendered apps (cascivo-server axum + htmx, forms, sessions, Workers/Containers, Solid islands): ${SITE}/docs/using-cascivo-server.md`,
  )
  lines.push(
    `- No-React stack (@cascivo/css + @cascivo/elements: 14 light-DOM custom elements + htmx glue, @cascivo/solid islands, /testing; npm packages, not \`cascivo add\` items): ${SITE}/docs/using-htmx-solid.md`,
    `- Same app in React and in htmx + Solid, measured: ${SITE}/docs/compare-react-vs-htmx-solid.md`,
  )
  lines.push(
    `- Terminal UIs in Rust (cascivo-tui ratatui toolkit, class strings + themes): ${SITE}/docs/using-cascivo-tui.md`,
    `- Cascivo Mono as a terminal font (files, per-terminal setup, features, troubleshooting): ${SITE}/docs/using-cascivo-mono-in-the-terminal.md`,
  )
  lines.push(
    `- Native windows from .cv text (cascivo-blitz Rust crate on the Blitz engine, no browser): ${SITE}/docs/using-cascivo-blitz.md`,
  )
  lines.push(
    `- Plan a page from a brief, then audit the rendered result (@cascivo/design: \`npx cascivo design plan|check|see|init|theme\`, deterministic, works on pages without cascivo): ${SITE}/docs/using-cascivo-design.md`,
  )
  lines.push(`- Compatibility & support matrix: ${SITE}/docs/compatibility.md`)
  lines.push(`- Migrating from shadcn/ui: ${SITE}/docs/migrating-from-shadcn.md`)
  lines.push(`- Token reference: ${SITE}/docs/tokens.md`)
  lines.push(`- Troubleshooting: ${SITE}/docs/troubleshooting.md`)
  lines.push('')
  lines.push('## Reference apps (runnable, in-repo — copy these setups)')
  lines.push('')
  lines.push(`- Vite + React (CSR/SPA): ${REPO}/tree/main/apps/examples/react-vite`)
  lines.push(
    `- Vite SSR (TanStack Start / Remix / workerd — server-renders through the built dist with \`cascivoSsr()\`): ${REPO}/tree/main/apps/examples/react-vite-ssr`,
  )
  lines.push(`- Next.js App Router (RSC): ${REPO}/tree/main/apps/examples/react-next`)
  lines.push('')
  lines.push('## Frameworks & browsers (summary; full matrix in COMPATIBILITY.md)')
  lines.push('')
  lines.push(
    '- React 18/19, Next.js App Router (RSC), Vite (CSR), Astro islands, Preact 10 (preact/compat — verified).',
  )
  lines.push(
    '- Vite SSR / TanStack Start / Remix / workerd: supported with ZERO Vite config on >= 0.10',
  )
  lines.push(
    '  (import a theme once for color). Only on < 0.10 do you need `ssr.noExternal: [/^@cascivo\\//]`',
  )
  lines.push('  or the `cascivoSsr()` plugin. See USING-WITH-VITE-SSR.md.')
  lines.push(
    '- Last 2 versions of Chrome/Firefox/Safari (requires @layer, @container, :has(), oklch()).',
  )
  lines.push(
    "- CSS @function is opt-in (`import '@cascivo/tokens/functions.css'`); not auto-loaded, so",
  )
  lines.push('  lightningcss / Tailwind v4 pipelines work by default.')
  lines.push('')
  lines.push('## MCP server (recommended for agents)')
  lines.push('')
  lines.push('Point any MCP client at the cascivo server:')
  lines.push('')
  lines.push('```json')
  lines.push(
    '{ "mcpServers": { "cascivo": { "command": "npx", "args": ["-y", "@cascivo/mcp"] } } }',
  )
  lines.push('```')
  lines.push('')
  lines.push(
    'Tools (every tool the server registers; `pnpm llms:check` fails when one is missing):',
  )
  for (const [group, tools] of MCP_TOOL_GROUPS) {
    lines.push(`- ${group}: ${tools.map(([name, what]) => `\`${name}\` (${what})`).join(', ')}`)
  }
  lines.push('')
  lines.push('Two MCP servers, two jobs — run both if your client allows it:')
  lines.push(
    '- `@cascivo/mcp` (above) serves the **registry**: pick a component, read its manifest, install it.',
  )
  lines.push(
    '- `npx docspack mcp` (with `@cascivo/docspack` installed) serves the **prose**: ask a question,',
  )
  lines.push(
    '  get the passages that answer it. Use it for "how do I…" and "which layer does X go in".',
  )
  lines.push('')
  lines.push(
    'To pick a component without MCP, read the intent summaries below (grouped by need) or',
  )
  lines.push(`fetch ${DOCS}/context/<name>.md for the full when-to-use / when-not-to-use of each.`)
  lines.push('')
  lines.push('## Agent-declared UI and streaming')
  lines.push('')
  lines.push(
    'Use ViewConfig with `<CascivoView>` or `cascivo generate`; use A2UI v1.0 when agent and renderer',
  )
  lines.push(
    'exchange versioned messages, streaming updates and function RPC. Do not mix A2UI v0.9 and v1.0 envelopes.',
  )
  lines.push('')
  lines.push(
    'For A2UI, call `get_a2ui_catalog` first, emit `createSurface` before updates, then call',
  )
  lines.push('`validate_a2ui` on the ordered messages and fix every reported path. Render with')
  lines.push(
    '`createA2uiV1Store` + `A2uiV1Surface` from `@cascivo/render/a2ui/v1_0`; drain and transmit',
  )
  lines.push(
    'outgoing messages after every apply, and apply incoming agentFunctionResponse envelopes.',
  )
  lines.push('For JSONL/SSE use `parseJsonLines`/`parseJsonSSE` from `@cascivo/data` with')
  lines.push('`applyA2uiV1Stream`. The v1 MIME type is `application/a2ui+json`.')
  lines.push('')
  lines.push(
    'At untrusted ViewConfig boundaries call `parseViewConfig` before storing or rendering. Treat all',
  )
  lines.push(
    'payloads as untrusted; never evaluate payload expressions or enable function handlers by default.',
  )
  lines.push(
    'Current limits: nested async custom UI/action handlers are incomplete; regex uses a simplified',
  )
  lines.push(
    'safety dialect and 256-character input cap, not every advanced v1 rule or the 4,096-code-point allowance.',
  )
  lines.push('')
  lines.push('## Component authoring rules (for cascivo-extend / custom components)')
  lines.push('')
  lines.push(
    'These constrain code you write INSIDE a component you author or copy-paste-and-edit — not the app',
  )
  lines.push('code that merely renders cascivo components (that code uses React normally).')
  lines.push('')
  lines.push('- Signals only: `useSignal`, `useComputed`, `useSignalEffect` from `@cascivo/core`')
  lines.push('- No `useState`, `useEffect`, `useContext`, `useLayoutEffect`, `useReducer`')
  lines.push('- DOM side effects via `useSignalEffect`, not `useEffect`')
  lines.push('- `useRef` only for DOM element references')
  lines.push('- CSS custom properties only — no Tailwind, no inline styles, no CSS-in-JS')
  lines.push('- Visual states (hover/focus/active) via CSS pseudo-classes — not JS')
  lines.push('- `data-state` attributes only for states CSS cannot express (e.g. loading, error)')
  lines.push('- FSM (`useMachine`) only when the component itself drives transitions')
  lines.push('- CSS logical properties throughout (RTL-safe): `margin-inline-start`, etc.')
  lines.push('- User-visible strings via `@cascivo/i18n` — no hardcoded English fallbacks')
  lines.push('- WCAG 2.2 AA minimum — keyboard navigable, screen-reader tested')
  lines.push('')
  lines.push('## High-throughput / streaming data')
  lines.push('')
  lines.push(
    'For live logs, build output, market ticks, or streamed tokens, do NOT rebuild an array per',
  )
  lines.push(
    'event (`arr = [...arr.slice(1), line]` is O(n) per line and thrashes rendering). Use the',
  )
  lines.push('built-in primitives, which coalesce bursts to one render per frame:')
  lines.push('')
  lines.push(
    '- `useStreamBuffer` / `createStreamBuffer` (`@cascivo/core`) — fixed-capacity O(1) ring buffer,',
  )
  lines.push('  rAF-coalesced; a burst within one frame is a single signal write.')
  lines.push(
    '- `useStreamSeries` / `bindStream` (`@cascivo/charts`) — feed a live source into a chart with',
  )
  lines.push(
    '  optional LTTB/min-max decimation so a fast stream never blows the rendered point count.',
  )
  lines.push(
    '- `LogViewer` (`@cascivo/react`) — virtualized console for high-frequency logs (100k-line buffer',
  )
  lines.push(
    '  stays responsive), ANSI parsing, auto-follow tail. Pairs with `createStreamBuffer`.',
  )
  lines.push('')
  lines.push('## Feedback signals for agents')
  lines.push('')
  lines.push(
    'cascivo ships no runtime telemetry (copy-paste model — you own the code; no phone-home). To',
  )
  lines.push(
    'see how components behave without adding tracking, read these machine-readable CI outputs:',
  )
  lines.push('')
  lines.push(`- Breaking/feature changes per package: ${DOCS}/breaking-changes.json`)
  lines.push(
    `- Benchmark results (runtime, bundle, render counts vs Carbon/shadcn): ${REPO}/blob/main/apps/bench/results/results.json`,
  )
  lines.push(`- Accessibility conformance (axe sweep, AT matrix): ${REPO}/tree/main/docs/specs`)
  lines.push('')

  // Sort deterministically, then group the index by category.
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name))
  const categories = [...new Set(sorted.map((e) => e.category))].sort()

  // Break the count out by distribution channel so the total isn't read as "all of
  // these are @cascivo/react exports" — charts/editor/flow are separate installs and
  // blocks are copy-paste only (finding #1 from the TanStack dashboard adopter report).
  const separateInstalls = new Map<string, number>()
  for (const e of sorted) {
    if (e.install && e.install !== '@cascivo/react') {
      separateInstalls.set(e.install, (separateInstalls.get(e.install) ?? 0) + 1)
    }
  }
  const breakdown = [...separateInstalls.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([pkg, n]) => `${n} in ${pkg}`)
    .join(', ')
  // Split the total so it reconciles with the "N components" figure elsewhere (README,
  // docs) — those count registry components only; this index also folds in page blocks.
  // Reconcile with the "N components" figure elsewhere (README/docs count exactly the
  // registry components); this index additionally folds in the page blocks.
  const indexComponentCount = registry.components.length
  const indexFoldedBlocks = sorted.length - indexComponentCount
  const indexLabel =
    indexFoldedBlocks > 0
      ? `${sorted.length} entries — ${indexComponentCount} components + ${indexFoldedBlocks} page blocks`
      : `${sorted.length} entries`
  lines.push(`## Component index (${indexLabel})`)
  lines.push('')
  if (breakdown) {
    lines.push(
      `Not all ship in \`@cascivo/react\`: ${breakdown} — those are separate installs (see Quick Setup). Blocks are copy-paste only. Each entry below is tagged with its channel.`,
    )
    lines.push('')
  }
  lines.push(
    'Naming note: `Stack` overlaps children into a card-pile (z-axis), NOT vertical spacing — for a ' +
      'vertical/horizontal spacing layout use `Flex` (`layout/flex`; the aliases `vstack`/`hstack` resolve to it).',
  )
  lines.push('')
  for (const category of categories) {
    lines.push(`### ${category}`)
    lines.push('')
    for (const entry of sorted.filter((e) => e.category === category)) {
      lines.push(
        `- [${entry.name}](${DOCS}/llms/${entry.name}.md) — ${entry.description} _(${channelLabel(entry)})_`,
      )
    }
    lines.push('')
  }

  // The one-line "use when" summaries live in llms-full.txt, not here: they repeated every
  // index entry and were a third of this file, which is meant to be the cheap first fetch.
  lines.push(
    `When-to-use / when-not-to-use for any entry: ${DOCS}/context/<name>.md (all of them inline in llms-full.txt).`,
  )
  lines.push('')
  lines.push(`_Generated: ${registry.generatedAt} from registry v${registry.version}_`)
  lines.push('')

  return lines.join('\n')
}

/**
 * llms-full.txt — the llms.txt overview concatenated with every per-component
 * reference inlined, so an agent that can only make a single successful fetch
 * (the common case for v0 / hosted tools, and the failure mode when the docs
 * host challenges follow-up requests) gets the whole library in one document.
 */
function generateLlmsFullTxt(
  registry: Registry,
  entries: RegistryEntry[],
  llmsTxt: string,
  markdownByName: Map<string, string>,
): string {
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name))
  const parts: string[] = [llmsTxt.trimEnd(), '']
  parts.push('---')
  parts.push('')
  parts.push('## Component intent summaries (use when…)')
  parts.push('')
  for (const entry of sorted) {
    const firstWhenToUse = entry.meta?.intent?.whenToUse?.[0]
    if (firstWhenToUse) {
      parts.push(
        `- [${entry.meta?.name ?? entry.name}](https://cascivo.com/context/${entry.name}.md) — Use when: ${firstWhenToUse}`,
      )
    }
  }
  parts.push('')
  parts.push('---')
  parts.push('')
  parts.push('# Full component reference (inlined)')
  parts.push('')
  parts.push(
    'Every entry below is the same content as the per-component `llms/<name>.md` files, inlined',
  )
  parts.push('here so no additional fetches are required.')
  parts.push('')
  for (const entry of sorted) {
    const md = markdownByName.get(entry.name)
    if (!md) continue
    parts.push('---')
    parts.push('')
    parts.push(md.trimEnd())
    parts.push('')
  }
  parts.push(`_Generated: ${registry.generatedAt} from registry v${registry.version}_`)
  parts.push('')
  return parts.join('\n')
}

function main() {
  const registry: Registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'))
  // Page blocks live in a separate `blocks` array; fold them into entries so they
  // get per-entry `.md`, an index listing, and an intent summary like components.
  const entries = [...registry.components, ...blockEntries(registry)]

  mkdirSync(LLMS_DIR, { recursive: true })

  // Group entries by display name so pages for same-named entries cross-link.
  const byDisplayName = new Map<string, RegistryEntry[]>()
  for (const entry of entries) {
    const key = displayNameOf(entry)
    const group = byDisplayName.get(key) ?? []
    group.push(entry)
    byDisplayName.set(key, group)
  }

  // Generate per-component markdown
  const perDocStamp = `_Generated from registry v${registry.version} on ${registry.generatedAt}. Docs track \`main\`; compare with https://cascivo.com/registry.json \`.version\`._`
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name))
  const markdownByName = new Map<string, string>()
  for (const entry of sorted) {
    const siblings = (byDisplayName.get(displayNameOf(entry)) ?? []).filter((e) => e !== entry)
    const md = componentMarkdown(entry, siblings, perDocStamp)
    markdownByName.set(entry.name, md)
    const outPath = join(LLMS_DIR, `${entry.name}.md`)
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, md, 'utf8')
  }

  // Generate llms.txt. It uses absolute URLs throughout. The unified site serves
  // it from cascivo.com/llms.txt.
  const llmsTxt = generateLlmsTxt(registry, entries)
  writeFileSync(join(OUT_DIR, 'llms.txt'), llmsTxt, 'utf8')

  // Generate llms-full.txt — one self-contained file (overview + every reference).
  const llmsFullTxt = generateLlmsFullTxt(registry, entries, llmsTxt, markdownByName)
  writeFileSync(join(OUT_DIR, 'llms-full.txt'), llmsFullTxt, 'utf8')

  writeAliasRedirects(entries)

  console.log(`Generated llms.txt, llms-full.txt + ${sorted.length} component markdown files`)
}

/**
 * Emit flat-name → namespaced-doc 301 redirects into apps/site/public/_redirects,
 * between the `# BEGIN/END generated aliases` markers. For every namespaced entry
 * (`chart/<n>`, `block/<n>`, `layout/<n>`) whose bare `<n>` does NOT collide with
 * another entry's name, `/llms/<n>.md` and `/context/<n>.md` 301 to the real
 * namespaced path — so a guessed flat name resolves instead of 404ing (2026-07-18
 * report F7). Collisions (e.g. `calendar` the component vs `chart/calendar`) are
 * skipped so the flat name keeps resolving to its own doc.
 */
function writeAliasRedirects(entries: RegistryEntry[]): void {
  const REDIRECTS = join(OUT_DIR, '_redirects')
  const BEGIN = '# BEGIN generated aliases'
  const END = '# END generated aliases'

  const allNames = new Set(entries.map((e) => e.name))
  const rules: string[] = []
  for (const e of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
    const slash = e.name.indexOf('/')
    if (slash === -1) continue // not namespaced
    const bare = e.name.slice(slash + 1)
    if (allNames.has(bare)) continue // flat name is a real entry — never shadow it
    rules.push(`/llms/${bare}.md  /llms/${e.name}.md  301`)
    rules.push(`/context/${bare}.md  /context/${e.name}.md  301`)
  }

  let text: string
  try {
    text = readFileSync(REDIRECTS, 'utf8')
  } catch {
    console.warn('llms:generate — _redirects not found; skipping alias generation')
    return
  }
  const begin = text.indexOf(BEGIN)
  const end = text.indexOf(END)
  if (begin === -1 || end === -1 || end < begin) {
    console.warn('llms:generate — _redirects is missing BEGIN/END alias markers; skipping')
    return
  }
  const header = [
    BEGIN,
    '# Flat-name → namespaced-doc 301s for unambiguous guesses (e.g. /llms/area-chart.md →',
    '# /llms/chart/area-chart.md). Real files win over these rules, so collisions are safe.',
    ...rules,
    END,
  ].join('\n')
  const next = text.slice(0, begin) + header + text.slice(end + END.length)
  writeFileSync(REDIRECTS, next, 'utf8')
}

main()
