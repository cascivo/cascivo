import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import path, { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { imagetools } from 'vite-imagetools'
import { type Plugin, defineConfig } from 'vite-plus'
import {
  CATEGORY_INTRO,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  categoryDescription,
  categoryTitle,
} from './src/category-head'
import {
  accessibilityGuideDescription,
  accessibilityGuideTitle,
} from './src/accessibility-guide-head'
import { componentOgImage, componentTitle } from './src/component-head'
import { isSafeComponentName, parseRegistryEntry } from './src/component-data'
import { buildDocsIndex, buildSearchKeywords } from './src/docs-index-build'
import type { RegistryEntry } from './src/registry-types'
import { POSTS } from './src/blog'
import { DOCS_STATIC_ROUTES } from './src/seo'
import { GUIDES_BASE, guideRoute, guidesData, renderGuides } from './guides'
import type { BlogBlock, BlogPost } from './src/blog/types'
import {
  chartCount as webChartCount,
  componentCount as webComponentCount,
  themeCount as webThemeCount,
  webData,
} from './src/marketing/web-data'
import { ROUTE_HEAD, canonicalFor, PRERENDER_ROUTES } from './src/marketing/route-head'
import {
  THEME_LABELS,
  THEME_ORDER,
  THEME_TAGLINES,
  themeDescription,
  themeTitle,
} from './src/theme-head'
import { cascivoRepoScopedName } from '../../scripts/contract/scoped-name.ts'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const root = path.resolve(__dirname, '../..')
const preactCompat = path.resolve(__dirname, 'node_modules/preact/compat')
const preactJsxRuntime = path.resolve(__dirname, 'node_modules/preact/jsx-runtime')

/** Single source of truth for the headline counts injected into static HTML. */
export const componentCount = (): number => webComponentCount(root)

/** Chart entries in the registry — the "N chart types" figure on the landing page. */
export const chartCount = (): number => webChartCount(root)

export const themeCount = (): number => webThemeCount(root)

/**
 * Replace `%CASCIVO_COMPONENT_COUNT%` / `%CASCIVO_THEME_COUNT%` placeholders in
 * index.html with live values read from registry.json + packages/themes/src.
 */
function injectCounts(): Plugin {
  return {
    name: 'cascade:inject-counts',
    transformIndexHtml(html) {
      return html
        .replaceAll('%CASCIVO_COMPONENT_COUNT%', String(componentCount()))
        .replaceAll('%CASCIVO_THEME_COUNT%', String(themeCount()))
    },
  }
}

/**
 * Per-route head prerender (head-only static). Browserless + deterministic: copy
 * the built shell into `dist/<route>/index.html` and rewrite the head tags
 * (title, description, canonical, og:*, twitter:*) from marketing/route-head.ts,
 * so crawlers / AI engines / social cards get correct per-route previews with JS
 * disabled. The body remains the SPA shell (hydrated client-side).
 */
function rewriteHead(
  html: string,
  opts: {
    title: string
    description: string
    canonical: string
    ogTitle: string
    robots: string
    ogImage?: string
  },
): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  const metaContent = (h: string, attrPair: string, value: string) =>
    h.replace(
      new RegExp(
        `(<meta\\s+${attrPair.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+content=")[\\s\\S]*?(")`,
      ),
      `$1${esc(value)}$2`,
    )
  let out = html
  out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(opts.title)}</title>`)
  out = metaContent(out, 'name="description"', opts.description)
  out = metaContent(out, 'name="robots"', opts.robots)
  out = out.replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/, `$1${esc(opts.canonical)}$2`)
  out = metaContent(out, 'property="og:title"', opts.ogTitle)
  out = metaContent(out, 'property="og:description"', opts.description)
  out = metaContent(out, 'property="og:url"', opts.canonical)
  out = metaContent(out, 'name="twitter:title"', opts.ogTitle)
  out = metaContent(out, 'name="twitter:description"', opts.description)
  if (opts.ogImage) {
    const abs = `https://cascivo.com${opts.ogImage}`
    out = metaContent(out, 'property="og:image"', abs)
    out = metaContent(out, 'name="twitter:image"', abs)
  }
  return out
}

/**
 * Escape text for interpolation into either HTML text nodes or attribute
 * values — used throughout the static SEO body renderers below, since all of
 * it is built from manifest/registry data (component descriptions, code
 * examples, prop docs) via plain string concatenation, not JSX.
 */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Replace the empty `<div id="app"></div>` shell with one containing static,
 * non-interactive body markup. This is deliberately NOT a hydration target:
 * main.tsx clears #app before mounting Preact, so this markup only needs to
 * exist for crawlers/social scrapers/AI agents that don't execute JS — it can
 * never cause a hydration mismatch because Preact never tries to reconcile
 * against it.
 */
function injectBody(html: string, bodyHtml: string): string {
  return html.replace('<div id="app"></div>', `<div id="app">${bodyHtml}</div>`)
}

function renderMarketingBody(head: {
  title: string
  ogTitle?: string
  description: string
}): string {
  const h1 = escapeHtml(head.ogTitle ?? head.title)
  return (
    `<main><h1>${h1}</h1>` +
    `<p>${escapeHtml(head.description)}</p>` +
    `<p><a href="/docs">Browse the docs →</a></p></main>`
  )
}

// Shared install snippet, rendered into the static docs entry-point pages so an
// agent / curl / crawler reads real install steps with JS disabled — the body
// that used to be an empty SPA shell (the report's #8). Kept in sync with
// docs/GETTING-STARTED.md by hand; the full guide is linked and also served as
// fetchable markdown at /docs/getting-started.md.
const DOCS_INSTALL_BODY =
  '<h2>Copy-paste via the CLI (you own the source)</h2>' +
  '<pre><code>npx cascivo init\nnpx cascivo add button card</code></pre>' +
  '<p><code>cascivo init</code> writes <code>cascivo.config.ts</code> and installs the runtime ' +
  'dependencies — <code>@cascivo/core</code>, <code>@cascivo/tokens</code>, ' +
  '<code>@cascivo/themes</code>, and the <code>@preact/signals-react</code> peer — plus ' +
  '<code>cascivo</code> as a dev dependency for the config types. It auto-detects your package ' +
  'manager (pnpm / yarn / npm / bun), including inside a workspace.</p>' +
  '<h2>Prebuilt package (no copying)</h2>' +
  '<pre><code>pnpm add @cascivo/react @cascivo/themes @preact/signals-react</code></pre>' +
  '<p>Charts are a separate install: <code>pnpm add @cascivo/charts</code>.</p>' +
  '<p>Full guide (fetchable markdown): <a href="/docs/getting-started.md">/docs/getting-started.md</a>.</p>'

/** Static docs entry-point routes to prerender with a real, install-focused body. */
const DOCS_STATIC_PRERENDER: { path: string; title: string; description: string; body: string }[] =
  [
    {
      path: '/docs',
      title: 'cascivo docs',
      description:
        'Documentation for cascivo — install it, browse components, and build with AI. Copy-paste component source with the CLI or use the prebuilt @cascivo/react package.',
      body: `<main><h1>cascivo documentation</h1><p>The CSS-native, signal-driven, AI-first React design system.</p>${DOCS_INSTALL_BODY}</main>`,
    },
    {
      path: '/docs/installation',
      title: 'Installation — cascivo docs',
      description:
        'Install cascivo: scaffold a new app, use the prebuilt @cascivo/react package, or copy component source into your repo with the CLI.',
      body: `<main><h1>Installing cascivo</h1><p>Two ways to adopt cascivo — they share the same tokens and themes and can coexist.</p>${DOCS_INSTALL_BODY}</main>`,
    },
  ]

interface RegistryPropMeta {
  name: string
  type: string
  default?: string
  description?: string
}

interface RegistryRelated {
  name: string
  reason: string
}

interface RegistryAntiPattern {
  bad: string
  good?: string
  why: string
}

interface RegistryIntent {
  whenToUse?: string[]
  whenNotToUse?: string[]
  related?: RegistryRelated[]
  antiPatterns?: RegistryAntiPattern[]
  a11yRationale?: string
}

interface RegistryComponentMeta {
  name: string
  description: string
  states: string[]
  variants: string[]
  sizes: string[]
  props: RegistryPropMeta[]
  tokens: string[]
  accessibility: { wcag: string; role: string; keyboard: string[] }
  examples: { title: string; code: string; description?: string }[]
  tags: string[]
  intent?: RegistryIntent
}

interface RegistryComponentEntry {
  name: string
  type?: string
  category: string
  meta: RegistryComponentMeta
}

function loadRegistryComponents(): RegistryComponentEntry[] {
  const registry = JSON.parse(readFileSync(resolve(root, 'registry.json'), 'utf8')) as {
    components: RegistryComponentEntry[]
  }
  return registry.components
}

// Category-prefixed registry slugs (`chart/area-chart`, `layout/flex`) mean a
// related-component display name like "AreaChart" can't be slugified straight
// to its route — try each known prefix in turn. Keep in sync with the root
// dirs scanned by scripts/registry/generate.ts.
const REGISTRY_SLUG_PREFIXES = ['', 'layout/', 'chart/', 'block/', 'editor/', 'flow/', 'section/']

function slugifyComponentName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/\s+/g, '-')
    .toLowerCase()
}

/** Resolve an `intent.related[].name` display name to a real registry slug, or null if it isn't a separately-registered component (e.g. a sub-part or utility). */
function resolveRelatedSlug(displayName: string, knownSlugs: Set<string>): string | null {
  const slug = slugifyComponentName(displayName)
  for (const prefix of REGISTRY_SLUG_PREFIXES) {
    if (knownSlugs.has(prefix + slug)) return prefix + slug
  }
  return null
}

/**
 * `SoftwareSourceCode` JSON-LD for a component page — machine-readable
 * confirmation of what the static body already says in prose, for crawlers/AI
 * engines that weight structured data. Embedded statically (not runtime-only
 * like the existing BreadcrumbList in seo.ts) so it's visible with JS off too.
 */
function renderComponentJsonLd(entry: RegistryComponentEntry, canonical: string): string {
  const { meta } = entry
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareSourceCode',
    name: meta.name,
    description: meta.description,
    programmingLanguage: 'TypeScript',
    runtimePlatform: 'React',
    about: entry.category,
    keywords: meta.tags.join(', '),
    url: canonical,
    license: 'https://opensource.org/licenses/MIT',
    isPartOf: { '@id': 'https://cascivo.com/#org' },
  }
  // Defend against a `</script>`-like sequence in any string value breaking out
  // of the script tag early — none of the current data contains one, but this
  // is free insurance since it's all sourced from manifests, not our copy.
  const json = JSON.stringify(ld).replace(/</g, '\\u003c')
  return `<script type="application/ld+json">${json}</script>`
}

/**
 * Static SEO body for a `/docs/components/<name>` page — built entirely from
 * registry.json data (no component execution), so it's safe to generate at
 * build time. Mirrors the sections ComponentPage.tsx renders at runtime.
 */
function renderComponentBody(entry: RegistryComponentEntry, knownSlugs: Set<string>): string {
  const e = escapeHtml
  const { meta } = entry

  const chipList = (items: string[]) =>
    items.length ? `<ul>${items.map((v) => `<li>${e(v)}</li>`).join('')}</ul>` : ''

  const propsRows = meta.props
    .map(
      (p) =>
        `<tr><td><code>${e(p.name)}</code></td><td><code>${e(p.type)}</code></td>` +
        `<td>${p.default !== undefined ? `<code>${e(p.default)}</code>` : '—'}</td>` +
        `<td>${e(p.description ?? '')}</td></tr>`,
    )
    .join('')
  const propsTable = meta.props.length
    ? `<h2>Props</h2><table><thead><tr><th>Prop</th><th>Type</th><th>Default</th>` +
      `<th>Description</th></tr></thead><tbody>${propsRows}</tbody></table>`
    : ''

  const tokens = meta.tokens.length
    ? `<h2>Design tokens</h2><ul>${meta.tokens.map((t) => `<li><code>${e(t)}</code></li>`).join('')}</ul>`
    : ''

  const examples = meta.examples.length
    ? `<h2>Examples</h2>${meta.examples
        .map(
          (ex) =>
            `<h3>${e(ex.title)}</h3>` +
            (ex.description ? `<p>${e(ex.description)}</p>` : '') +
            `<pre><code>${e(ex.code)}</code></pre>`,
        )
        .join('')}`
    : ''

  const whenToUse = meta.intent?.whenToUse?.length
    ? `<h2>When to use</h2>${chipList(meta.intent.whenToUse)}`
    : ''
  const whenNotToUse = meta.intent?.whenNotToUse?.length
    ? `<h2>When not to use</h2>${chipList(meta.intent.whenNotToUse)}`
    : ''

  const related = meta.intent?.related?.length
    ? `<h2>Related components</h2><ul>${meta.intent.related
        .map((r) => {
          const slug = resolveRelatedSlug(r.name, knownSlugs)
          const label = slug ? `<a href="/docs/components/${e(slug)}">${e(r.name)}</a>` : e(r.name)
          return `<li>${label} — ${e(r.reason)}</li>`
        })
        .join('')}</ul>`
    : ''

  const accessibilityGuideLink =
    (entry.type ?? 'component') === 'component'
      ? `<p><a href="/accessibility/${e(entry.name)}">How to build an accessible ${e(meta.name)} in React →</a></p>`
      : ''

  return (
    `<article>` +
    `<h1>${e(meta.name)}</h1>` +
    `<p>${e(meta.description)}</p>` +
    `<p>Category: <a href="/docs/categories/${e(entry.category)}">${e(entry.category)}</a> · WCAG ${e(meta.accessibility.wcag)}` +
    (meta.tags.length ? ` · ${meta.tags.map(e).join(', ')}` : '') +
    `</p>` +
    (meta.variants.length ? `<h2>Variants</h2>${chipList(meta.variants)}` : '') +
    (meta.sizes.length ? `<h2>Sizes</h2>${chipList(meta.sizes)}` : '') +
    (meta.states.length ? `<h2>States</h2>${chipList(meta.states)}` : '') +
    propsTable +
    tokens +
    whenToUse +
    whenNotToUse +
    accessibilityGuideLink +
    examples +
    related +
    `<p><a href="/docs">← Back to docs</a></p>` +
    `</article>`
  )
}

/**
 * Static SEO body for a `/docs/categories/<category>` page — grouped straight
 * from registry.json, mirrors CategoryPage.tsx.
 */
function renderCategoryBody(
  category: (typeof CATEGORY_ORDER)[number],
  items: RegistryComponentEntry[],
): string {
  const e = escapeHtml
  const label = CATEGORY_LABELS[category]
  const rows = items
    .slice()
    .sort((a, b) => a.meta.name.localeCompare(b.meta.name))
    .map(
      (c) =>
        `<li><a href="/docs/components/${e(c.name)}">${e(c.meta.name)}</a> — ${e(c.meta.description)}</li>`,
    )
    .join('')
  return (
    `<article>` +
    `<h1>${e(label)}</h1>` +
    `<p>${e(CATEGORY_INTRO[category])}</p>` +
    `<h2>${items.length} ${e(label.toLowerCase())} component${items.length === 1 ? '' : 's'}</h2>` +
    `<ul>${rows}</ul>` +
    `<p><a href="/docs">← Back to docs</a></p>` +
    `</article>`
  )
}

/**
 * Static SEO body for the `/docs/components` index — every component grouped by
 * category, mirrors ComponentsIndexPage.tsx. This is the most-guessable
 * components URL (humans and agents both try it), so it must resolve rather than
 * 404; individual pages live at `/docs/components/<name>`.
 */
function renderComponentsIndexBody(components: RegistryComponentEntry[]): string {
  const e = escapeHtml
  const sections = CATEGORY_ORDER.map((category) => {
    const items = components
      .filter((c) => c.category === category)
      .slice()
      .sort((a, b) => a.meta.name.localeCompare(b.meta.name))
    if (items.length === 0) return ''
    const rows = items
      .map((c) => `<li><a href="/docs/components/${e(c.name)}">${e(c.meta.name)}</a></li>`)
      .join('')
    return (
      `<section><h2><a href="/docs/categories/${e(category)}">${e(CATEGORY_LABELS[category])}</a></h2>` +
      `<ul>${rows}</ul></section>`
    )
  }).join('')
  return (
    `<article>` +
    `<h1>All components</h1>` +
    `<p>${components.length} components, grouped by category. The machine-readable index is ` +
    `<a href="/docs/components.md">/docs/components.md</a> and <a href="/llms.txt">/llms.txt</a>.</p>` +
    sections +
    `<p><a href="/docs">← Back to docs</a></p>` +
    `</article>`
  )
}

/**
 * Static SEO body for a `/accessibility/<name>` guide page — leads with the
 * intent/a11y narrative (when to use, keyboard, common mistakes), not the
 * props table, so it doesn't read as a near-duplicate of the component
 * reference page. Mirrors AccessibleComponentPage.tsx.
 */
function renderAccessibilityGuideBody(entry: RegistryComponentEntry): string {
  const e = escapeHtml
  const { meta } = entry
  const intent = meta.intent

  const list = (items: string[]) => `<ul>${items.map((v) => `<li>${e(v)}</li>`).join('')}</ul>`

  const whenToUse = intent?.whenToUse?.length
    ? `<h2>When to use a ${e(meta.name)}</h2>${list(intent.whenToUse)}`
    : ''
  const whenNotToUse = intent?.whenNotToUse?.length
    ? `<h2>When not to use it</h2>${list(intent.whenNotToUse)}`
    : ''

  const a11yIntro = `<p>Role <code>${e(meta.accessibility.role)}</code>, verified at WCAG ${e(meta.accessibility.wcag)}.</p>`
  const keyboard = meta.accessibility.keyboard.length
    ? `<h2>Keyboard interactions</h2>${a11yIntro}<ul>${meta.accessibility.keyboard
        .map((k) => `<li><code>${e(k)}</code></li>`)
        .join('')}</ul>`
    : `<h2>Accessibility</h2>${a11yIntro}`

  const antiPatterns = intent?.antiPatterns?.length
    ? `<h2>Common mistakes</h2>${intent.antiPatterns
        .map(
          (ap) =>
            `<p><strong>Avoid:</strong> <code>${e(ap.bad)}</code></p>` +
            (ap.good ? `<p><strong>Prefer:</strong> <code>${e(ap.good)}</code></p>` : '') +
            `<p>${e(ap.why)}</p>`,
        )
        .join('')}`
    : ''

  const example = meta.examples.length
    ? `<h2>Example</h2><pre><code>${e(meta.examples[0]?.code ?? '')}</code></pre>`
    : ''

  return (
    `<article>` +
    `<h1>How to build an accessible ${e(meta.name)} in React</h1>` +
    `<p>${e(intent?.a11yRationale ?? '')}</p>` +
    whenToUse +
    whenNotToUse +
    keyboard +
    antiPatterns +
    example +
    `<p><a href="/docs/components/${e(entry.name)}">See the full ${e(meta.name)} reference →</a></p>` +
    `</article>`
  )
}

/**
 * Static SEO body for a `/docs/themes/<name>` page — mirrors ThemePage.tsx.
 * Taglines come from theme-head.ts (copied from each theme's CSS header
 * comment), not computed from anything at build time.
 */
function renderThemeBody(theme: (typeof THEME_ORDER)[number]): string {
  const e = escapeHtml
  const label = THEME_LABELS[theme]
  return (
    `<article>` +
    `<h1>${e(label)}</h1>` +
    `<p>${e(THEME_TAGLINES[theme])}</p>` +
    `<h2>Use it</h2>` +
    `<pre><code>@import '@cascivo/themes/${e(theme)}.css';</code></pre>` +
    `<pre><code>&lt;html data-theme="${e(theme)}"&gt;</code></pre>` +
    `<h2>Customize it</h2>` +
    `<p>Override any semantic or component token to make it yours — see the ` +
    `<a href="/guides/customization">customization guide</a>, or generate a full brand theme ` +
    `from a single color in the <a href="/create">theme configurator</a>.</p>` +
    `<p><a href="/docs">← Back to docs</a></p>` +
    `</article>`
  )
}

/**
 * Renders a post's content blocks to an HTML string — the build-time
 * counterpart to BlogBlocks.tsx. Same block shape, same cases; the two
 * cannot drift because they both read `BlogPost.blocks` directly.
 */
function renderBlogBlocksHtml(blocks: BlogBlock[]): string {
  const e = escapeHtml
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'p':
          return `<p>${e(block.text)}</p>`
        case 'h2':
          return `<h2>${e(block.text)}</h2>`
        case 'ul':
          return `<ul>${block.items.map((item) => `<li>${e(item)}</li>`).join('')}</ul>`
        case 'code':
          return `<pre><code>${e(block.code)}</code></pre>`
        case 'callout':
          return `<blockquote>${e(block.text)}</blockquote>`
        case 'links':
          return `<ul>${block.items
            .map((link) => `<li><a href="${e(link.href)}">${e(link.text)} →</a></li>`)
            .join('')}</ul>`
        default:
          return ''
      }
    })
    .join('')
}

function renderBlogPostJsonLd(post: BlogPost, canonical: string): string {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.datePublished,
    dateModified: post.dateModified ?? post.datePublished,
    url: canonical,
    keywords: post.tags.join(', '),
    author: { '@id': 'https://cascivo.com/#org' },
    publisher: { '@id': 'https://cascivo.com/#org' },
    isPartOf: { '@id': 'https://cascivo.com/#site' },
  }
  const json = JSON.stringify(ld).replace(/</g, '\\u003c')
  return `<script type="application/ld+json">${json}</script>`
}

function renderBlogPostBody(post: BlogPost, canonical: string): string {
  const e = escapeHtml
  return (
    `<article>` +
    `<header><h1>${e(post.title)}</h1><p><time datetime="${e(post.datePublished)}">${e(post.datePublished)}</time></p></header>` +
    renderBlogBlocksHtml(post.blocks) +
    `</article>` +
    renderBlogPostJsonLd(post, canonical)
  )
}

function renderBlogIndexBody(posts: BlogPost[]): string {
  const e = escapeHtml
  const items = posts
    .map(
      (post) =>
        `<li><a href="/blog/${e(post.slug)}">${e(post.title)}</a> — ${e(post.description)} ` +
        `<time datetime="${e(post.datePublished)}">${e(post.datePublished)}</time></li>`,
    )
    .join('')
  return `<main><h1>Blog</h1><p>${e(ROUTE_HEAD['/blog']?.description ?? '')}</p><ul>${items}</ul></main>`
}

/** /docs/guides/<slug>: the guide's own rendered HTML (the same HTML the SPA shows). */
function renderGuideBody(title: string, slug: string, html: string): string {
  const e = escapeHtml
  return (
    `<article>` +
    `<h1>${e(title)}</h1>` +
    html +
    `<p>As Markdown: <a href="/docs/${e(slug)}.md">/docs/${e(slug)}.md</a></p>` +
    `<p><a href="${GUIDES_BASE}">← All guides</a></p>` +
    `</article>`
  )
}

function renderGuidesIndexBody(
  pages: readonly { slug: string; title: string; summary: string }[],
): string {
  const e = escapeHtml
  const items = pages
    .map(
      (p) =>
        `<li><a href="${e(guideRoute(p.slug))}">${e(p.title)}</a>` +
        (p.summary ? ` — ${e(p.summary)}` : '') +
        `</li>`,
    )
    .join('')
  return `<article><h1>Guides</h1><ul>${items}</ul><p><a href="/docs">← Back to docs</a></p></article>`
}

/** /docs/cli: one line per top-level command, from the same cmdspec the page renders. */
function renderCliBody(): string {
  const e = escapeHtml
  const spec = JSON.parse(readFileSync(resolve(root, 'packages/cli/cmdspec.json'), 'utf8')) as {
    commands?: { name: string; summary?: string }[]
  }
  const items = (spec.commands ?? [])
    .map(
      (c) => `<li><code>cascivo ${e(c.name)}</code>${c.summary ? ` — ${e(c.summary)}` : ''}</li>`,
    )
    .join('')
  return (
    `<article><h1>CLI reference</h1>` +
    `<p>Every <code>cascivo</code> command. Run any of them with <code>--help</code> for its options.</p>` +
    `<ul>${items}</ul>` +
    `<p>Machine-readable: <a href="https://github.com/cascivo/cascivo/blob/main/packages/cli/cmdspec.json">cmdspec.json</a></p>` +
    `</article>`
  )
}

// Related links in every generic static docs body: a crawler or agent without JS still gets
// somewhere useful from a page whose real content is rendered client-side.
const DOCS_RELATED_LINKS: readonly { href: string; label: string }[] = [
  { href: '/docs/installation', label: 'Installation' },
  { href: '/docs/getting-started', label: 'Getting started' },
  { href: '/docs/components', label: 'All components' },
  { href: '/docs/guides', label: 'Guides' },
  { href: '/docs/api', label: 'API reference' },
  { href: '/docs/faq', label: 'FAQ' },
]

/** Static body for a docs route whose content is client-rendered: its head copy plus related links. */
function renderDocsRouteBody(path: string, head: { title: string; description: string }): string {
  const e = escapeHtml
  const links = DOCS_RELATED_LINKS.filter((l) => l.href !== path)
    .map((l) => `<li><a href="${e(l.href)}">${e(l.label)}</a></li>`)
    .join('')
  return (
    `<main><h1>${e(head.title.replace(/ — cascivo docs$/, ''))}</h1>` +
    `<p>${e(head.description)}</p>` +
    `<nav aria-label="Related docs"><ul>${links}</ul></nav>` +
    `<p><a href="/docs">← Back to docs</a></p></main>`
  )
}

function prerenderPages(): Plugin {
  return {
    name: 'cascade:prerender-pages',
    apply: 'build',
    async closeBundle() {
      const dist = resolve(__dirname, 'dist')
      const shellPath = resolve(dist, 'index.html')
      // Guard: closeBundle can fire before/without the HTML emit in some build
      // phases (multi-environment). Skip rather than abort the whole build.
      if (!existsSync(shellPath)) return
      const shell = readFileSync(shellPath, 'utf8')

      // Home ('/') keeps the shell's own head (already correct) but still gets
      // a static body — it's the single highest-value URL on the site.
      const homeHead = ROUTE_HEAD['/']
      if (homeHead) {
        writeFileSync(shellPath, injectBody(shell, renderMarketingBody(homeHead)))
      }

      for (const route of PRERENDER_ROUTES) {
        const head = ROUTE_HEAD[`/${route}`]
        if (!head) continue
        const html = rewriteHead(shell, {
          title: head.title,
          description: head.description,
          canonical: canonicalFor(`/${route}`),
          ogTitle: head.ogTitle ?? head.title,
          robots: 'index, follow',
          ogImage: head.ogImage,
        })
        mkdirSync(resolve(dist, route), { recursive: true })
        writeFileSync(
          resolve(dist, route, 'index.html'),
          injectBody(html, renderMarketingBody(head)),
        )
      }

      // Every static docs route (seo.ts ROUTE_HEAD, which a unit test keeps in step with
      // DocsApp's DOCS_ROUTES) gets a file, or the static host 404s it. Written first so the
      // richer bodies below (/docs, /docs/installation, /docs/components, guides, /docs/cli)
      // overwrite these generic ones.
      for (const { path, head } of DOCS_STATIC_ROUTES) {
        const html = rewriteHead(shell, {
          title: head.title,
          description: head.description,
          canonical: canonicalFor(path),
          ogTitle: head.title,
          robots: 'index, follow',
          ...(head.ogImage ? { ogImage: head.ogImage } : {}),
        })
        const outDir = resolve(dist, path.replace(/^\//, ''))
        mkdirSync(outDir, { recursive: true })
        writeFileSync(
          resolve(outDir, 'index.html'),
          injectBody(html, renderDocsRouteBody(path, head)),
        )
      }

      // Docs component pages (/docs/components/<name>) — the largest single
      // page family and, until now, not prerendered at all: their head was
      // client-JS-only and their body was always an empty shell. Both are
      // fully derivable from registry.json, so generate real HTML for every
      // one at build time.
      const components = loadRegistryComponents()
      const knownSlugs = new Set(components.map((c) => c.name.toLowerCase()))
      for (const entry of components) {
        const path = `/docs/components/${entry.name}`
        const canonical = canonicalFor(path)
        const title = componentTitle(entry.meta)
        const html = rewriteHead(shell, {
          title,
          description: entry.meta.description,
          canonical,
          ogTitle: title,
          robots: 'index, follow',
          ogImage: componentOgImage(entry.name),
        })
        const outDir = resolve(dist, 'docs', 'components', entry.name)
        mkdirSync(outDir, { recursive: true })
        const body =
          renderComponentBody(entry, knownSlugs) + renderComponentJsonLd(entry, canonical)
        writeFileSync(resolve(outDir, 'index.html'), injectBody(html, body))
      }

      // Docs components index (/docs/components) — the most-guessable components
      // URL. It's a real SPA route (ComponentsIndexPage) but was never
      // prerendered, so the apex host 404'd on a plain fetch. Emit a real index
      // body listing every component; the SPA still hydrates over it.
      {
        const path = '/docs/components'
        const canonical = canonicalFor(path)
        const title = 'All components — cascivo docs'
        const description = `Browse all ${components.length} cascivo components, grouped by category. Copy-paste the source with the CLI or use the prebuilt @cascivo/react package.`
        const html = rewriteHead(shell, {
          title,
          description,
          canonical,
          ogTitle: title,
          robots: 'index, follow',
        })
        const outDir = resolve(dist, 'docs', 'components')
        mkdirSync(outDir, { recursive: true })
        writeFileSync(
          resolve(outDir, 'index.html'),
          injectBody(html, renderComponentsIndexBody(components)),
        )
      }

      // Docs category pages (/docs/categories/<category>) — one per registry
      // category, grouping every component in it with a short factual intro.
      for (const category of CATEGORY_ORDER) {
        const items = components.filter((c) => c.category === category)
        if (items.length === 0) continue
        const path = `/docs/categories/${category}`
        const canonical = canonicalFor(path)
        const title = categoryTitle(category, items.length)
        const html = rewriteHead(shell, {
          title,
          description: categoryDescription(category, items.length),
          canonical,
          ogTitle: title,
          robots: 'index, follow',
        })
        const outDir = resolve(dist, 'docs', 'categories', category)
        mkdirSync(outDir, { recursive: true })
        writeFileSync(
          resolve(outDir, 'index.html'),
          injectBody(html, renderCategoryBody(category, items)),
        )
      }

      // Static docs entry points (/docs, /docs/installation) — real SPA routes
      // whose body was an empty shell, so the apex host served no readable
      // content (and 404'd on a plain fetch). Prerender a real install-focused
      // body; the SPA still hydrates over it client-side. /docs/getting-started
      // is a rendered guide now and gets its full article with the guides below.
      for (const doc of DOCS_STATIC_PRERENDER) {
        const canonical = canonicalFor(doc.path)
        const html = rewriteHead(shell, {
          title: doc.title,
          description: doc.description,
          canonical,
          ogTitle: doc.title,
          robots: 'index, follow',
        })
        const outDir = resolve(dist, doc.path.replace(/^\//, ''))
        mkdirSync(outDir, { recursive: true })
        writeFileSync(resolve(outDir, 'index.html'), injectBody(html, doc.body))
      }

      // Guides (/docs/guides and /docs/guides/<slug>) and the CLI reference (/docs/cli):
      // rendered by Sheaf at build time, so the static body is the real page, not a summary.
      const guides = await renderGuides()
      const writeDocsRoute = (path: string, title: string, description: string, body: string) => {
        const html = rewriteHead(shell, {
          title,
          description,
          canonical: canonicalFor(path),
          ogTitle: title,
          robots: 'index, follow',
        })
        const outDir = resolve(dist, path.replace(/^\//, ''))
        mkdirSync(outDir, { recursive: true })
        writeFileSync(resolve(outDir, 'index.html'), injectBody(html, body))
      }
      writeDocsRoute(
        GUIDES_BASE,
        'Guides — cascivo docs',
        'Setup, theming, framework integration and recipes for cascivo.',
        renderGuidesIndexBody(guides.graph.pages),
      )
      // A guide with its own `route` (it replaced a hand-built page) is written only there:
      // public/_redirects 301s its /docs/guides/<slug>, and a real file would win over that.
      for (const page of guides.graph.pages) {
        writeDocsRoute(
          guideRoute(page.slug),
          `${page.title} — cascivo docs`,
          page.summary,
          renderGuideBody(page.title, page.slug, guides.html.get(page.slug) ?? ''),
        )
      }
      writeDocsRoute(
        '/docs/cli',
        'CLI reference — cascivo docs',
        'Every cascivo command: arguments, options, effects and exit statuses.',
        renderCliBody(),
      )

      // Per-component accessibility guides (/accessibility/<name>) — one per
      // `type: 'component'` registry entry (real UI controls; charts/layouts/
      // blocks are covered by their component reference page instead). Built
      // from meta.intent, distinct framing from /docs/components/<name> so it
      // doesn't read as near-duplicate content.
      for (const entry of components) {
        if ((entry.type ?? 'component') !== 'component') continue
        const path = `/accessibility/${entry.name}`
        const canonical = canonicalFor(path)
        const title = accessibilityGuideTitle(entry.meta)
        const html = rewriteHead(shell, {
          title,
          description: accessibilityGuideDescription({
            name: entry.meta.name,
            a11yRationale: entry.meta.intent?.a11yRationale ?? '',
          }),
          canonical,
          ogTitle: title,
          robots: 'index, follow',
        })
        const outDir = resolve(dist, 'accessibility', entry.name)
        mkdirSync(outDir, { recursive: true })
        writeFileSync(
          resolve(outDir, 'index.html'),
          injectBody(html, renderAccessibilityGuideBody(entry)),
        )
      }

      // Docs theme pages (/docs/themes/<name>) — one per first-party theme.
      for (const theme of THEME_ORDER) {
        const path = `/docs/themes/${theme}`
        const canonical = canonicalFor(path)
        const title = themeTitle(theme)
        const html = rewriteHead(shell, {
          title,
          description: themeDescription(theme),
          canonical,
          ogTitle: title,
          robots: 'index, follow',
        })
        const outDir = resolve(dist, 'docs', 'themes', theme)
        mkdirSync(outDir, { recursive: true })
        writeFileSync(resolve(outDir, 'index.html'), injectBody(html, renderThemeBody(theme)))
      }

      // Blog index (/blog) — not in PRERENDER_ROUTES: it gets a real post-list
      // body here instead of the generic thin marketing one.
      const blogIndexHead = ROUTE_HEAD['/blog']
      if (blogIndexHead) {
        const blogHtml = rewriteHead(shell, {
          title: blogIndexHead.title,
          description: blogIndexHead.description,
          canonical: canonicalFor('/blog'),
          ogTitle: blogIndexHead.title,
          robots: 'index, follow',
        })
        mkdirSync(resolve(dist, 'blog'), { recursive: true })
        writeFileSync(
          resolve(dist, 'blog', 'index.html'),
          injectBody(blogHtml, renderBlogIndexBody(POSTS)),
        )
      }

      // Blog posts (/blog/<slug>) — title/description come from the post data
      // itself, not a hand-authored ROUTE_HEAD entry (same reasoning as the
      // accessibility guides: this is content, not marketing copy).
      for (const post of POSTS) {
        const path = `/blog/${post.slug}`
        const canonical = canonicalFor(path)
        const html = rewriteHead(shell, {
          title: post.title,
          description: post.description,
          canonical,
          ogTitle: post.title,
          robots: 'index, follow',
        })
        const outDir = resolve(dist, 'blog', post.slug)
        mkdirSync(outDir, { recursive: true })
        writeFileSync(
          resolve(outDir, 'index.html'),
          injectBody(html, renderBlogPostBody(post, canonical)),
        )
      }

      // Static-host fallback for unknown deep links → real NotFound (noindex).
      const notFound = rewriteHead(shell, {
        title: 'Not found — cascivo',
        description: ROUTE_HEAD['/']?.description ?? '',
        canonical: canonicalFor('/'),
        ogTitle: 'cascivo',
        robots: 'noindex, follow',
      })
      writeFileSync(resolve(dist, '404.html'), notFound)
    },
  }
}

/**
 * Registry data for the docs, so no route bundles the whole 1.6 MB registry.json:
 *   - `virtual:cascivo-docs-index`: the slim index (name, type, category, title, description,
 *     tags) that nav, SEO, search and the index pages read;
 *   - `virtual:cascivo-docs-keywords`: per-slug search keywords, imported only by search;
 *   - `/docs-data/components/<name>.json`: one full registry entry per component page, served by
 *     middleware in dev and emitted into dist at build.
 * Every entry goes through the same validator the page runs on the fetched JSON, so a registry
 * the page could not render fails the build instead of shipping.
 */
function docsData({ emit = true }: { emit?: boolean } = {}): Plugin {
  const registryPath = resolve(root, 'registry.json')
  const INDEX_ID = 'virtual:cascivo-docs-index'
  const KEYWORDS_ID = 'virtual:cascivo-docs-keywords'
  const DATA_PREFIX = '/docs-data/components/'

  function readRegistry(): { raw: unknown; entry: RegistryEntry }[] {
    const registry: unknown = JSON.parse(readFileSync(registryPath, 'utf8'))
    const list: unknown[] | null =
      typeof registry === 'object' &&
      registry !== null &&
      'components' in registry &&
      Array.isArray(registry.components)
        ? registry.components
        : null
    if (!list) throw new Error('docs-data: registry.json has no components array')
    return list.map((raw, i) => {
      const entry = parseRegistryEntry(raw)
      if (!entry) throw new Error(`docs-data: registry.json components[${i}] is not a valid entry`)
      return { raw, entry }
    })
  }

  return {
    name: 'cascade:docs-data',
    resolveId(id) {
      return id === INDEX_ID || id === KEYWORDS_ID ? `\0${id}` : null
    },
    load(id) {
      if (id !== `\0${INDEX_ID}` && id !== `\0${KEYWORDS_ID}`) return null
      this.addWatchFile(registryPath)
      const entries = readRegistry().map((r) => r.entry)
      return id === `\0${INDEX_ID}`
        ? `export const docsIndex = ${JSON.stringify(buildDocsIndex(entries))}`
        : `export const keywords = ${JSON.stringify(buildSearchKeywords(entries))}`
    },
    configureServer(server) {
      server.middlewares.use(DATA_PREFIX, (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0] ?? ''
        let name: string
        try {
          name = decodeURIComponent(pathname.replace(/^\//, '').replace(/\.json$/, ''))
        } catch {
          next()
          return
        }
        // Re-read per request so a `pnpm regen` shows up without restarting dev.
        const hit = isSafeComponentName(name)
          ? readRegistry().find((r) => r.entry.name === name)
          : undefined
        if (!hit) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(hit.raw))
      })
    },
    generateBundle() {
      // The home pass shares dist/ with the SPA pass, which already wrote these.
      if (!emit) return
      for (const { raw, entry } of readRegistry()) {
        this.emitFile({
          type: 'asset',
          // The name passed isSafeComponentName (parseRegistryEntry), so it stays under docs-data/.
          fileName: `docs-data/components/${entry.name}.json`,
          source: JSON.stringify(raw),
        })
      }
    },
  }
}

function stripSamples(obj: unknown): void {
  if (Array.isArray(obj)) return
  if (obj === null || typeof obj !== 'object') return
  const o = obj as Record<string, unknown>
  for (const key of Object.keys(o)) {
    if (key === 'samples') {
      delete o[key]
    } else {
      stripSamples(o[key])
    }
  }
}

function benchData(): Plugin {
  const virtualId = 'virtual:bench'
  const resolvedId = '\0virtual:bench'
  return {
    name: 'cascade:bench-data',
    resolveId(id) {
      return id === virtualId ? resolvedId : null
    },
    load(id) {
      if (id !== resolvedId) return null
      const raw = JSON.parse(
        readFileSync(resolve(root, 'apps/bench/results/results.json'), 'utf8'),
      ) as unknown
      stripSamples(raw)
      return `export default ${JSON.stringify(raw)}`
    },
  }
}

/**
 * In dev mode, serve pre-built example app dists statically at /demos/<slug>/.
 * Built apps use base:'./' so relative asset paths resolve in the browser.
 * Missing dists fall through to the SPA (which shows Not Found).
 */
function serveExampleDemos(): Plugin {
  const examplesDir = resolve(__dirname, '../examples')
  const MIME: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf',
  }
  return {
    name: 'cascade:serve-example-demos',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/demos', (req, res, next) => {
        const raw = (req.url ?? '/').replace(/^\//, '')
        const [slug, ...rest] = raw.split('/')
        if (!slug) {
          next()
          return
        }
        const distDir = resolve(examplesDir, slug, 'dist')
        if (!existsSync(distDir)) {
          next()
          return
        }
        const sub = rest.filter(Boolean).join('/')
        const candidate = resolve(distDir, sub || 'index.html')
        const filePath =
          !existsSync(candidate) || statSync(candidate).isDirectory()
            ? !extname(sub)
              ? resolve(distDir, 'index.html')
              : null
            : candidate
        if (!filePath || !existsSync(filePath)) {
          next()
          return
        }
        res.setHeader('Content-Type', MIME[extname(filePath)] ?? 'application/octet-stream')
        createReadStream(filePath).pipe(res)
      })
    },
  }
}

// Block component + meta aliases (more-specific /component paths must precede the
// bare-name meta aliases). Built from one list to keep them in sync.
const BLOCK_NAMES = [
  'app-shell',
  'auth-login',
  'auth-signup',
  'dashboard-overview',
  'dashboard-table',
  'faq',
  'marketing-features',
  'marketing-hero',
  'pricing',
  'settings-profile',
  'site-footer',
  'testimonials',
] as const

const blockAliases: Record<string, string> = {}
for (const n of BLOCK_NAMES) {
  blockAliases[`@cascivo/blocks/${n}/component`] = resolve(
    root,
    `packages/components/src/blocks/${n}/${n}.tsx`,
  )
}
for (const n of BLOCK_NAMES) {
  blockAliases[`@cascivo/blocks/${n}`] = resolve(
    root,
    `packages/components/src/blocks/${n}/${n}.meta.ts`,
  )
}

const HOME_CSS_ENTRY = 'src/marketing/islands/home.css.ts'

/**
 * Make each home entry's manifest `css` list complete, so cascivo-web needs no graph walk.
 *
 * Vite lists only an entry's own sheet; the CSS of shared chunks it imports is reachable only
 * through `imports`, and the CSS modules `home.css.ts` pulls in for static markup land in
 * the sheet of whichever chunk owns their JS (a side-effect-only module import carries no
 * graph edge). Entry sheets stay first (layer order: app.css declares the `@layer` statement).
 * The SPA's own index.html entry is left untouched.
 */
function completeIslandManifest(dist: string, cssModules: Map<string, Record<string, string>>) {
  const manifestPath = resolve(dist, '.vite/manifest.json')
  if (!existsSync(manifestPath)) return
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<
    string,
    { css?: string[]; imports?: string[]; isEntry?: boolean }
  >
  const transitiveCss = (key: string, seen = new Set<string>()): string[] => {
    const chunk = manifest[key]
    if (!chunk || seen.has(key)) return []
    seen.add(key)
    return [...(chunk.css ?? []), ...(chunk.imports ?? []).flatMap((i) => transitiveCss(i, seen))]
  }
  const assetsDir = resolve(dist, 'assets')
  const sheets = readdirSync(assetsDir)
    .filter((f) => f.endsWith('.css'))
    .map((f) => ({ file: `assets/${f}`, text: readFileSync(resolve(assetsDir, f), 'utf8') }))
  for (const [key, chunk] of Object.entries(manifest)) {
    if (!chunk.isEntry || !key.startsWith('src/marketing/islands/')) continue
    const css = new Set(transitiveCss(key))
    if (key === HOME_CSS_ENTRY) {
      // Only the modules home.css.ts names, found by one of their hashed classes.
      const src = readFileSync(resolve(root, 'apps/site', key), 'utf8')
      for (const [mod, classes] of cssModules) {
        const name = mod.split('/').pop() ?? ''
        if (!src.includes(`/${name}'`)) continue
        const hashed = Object.values(classes)[0]
        const sheet = sheets.find((s) => hashed !== undefined && s.text.includes(`.${hashed}`))
        if (sheet) css.add(sheet.file)
      }
    }
    chunk.css = [...css]
  }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
}

/**
 * Build artifacts for the static home page (cascivo-web): the CSS-module name map and the
 * derived-data file. Both land in `dist/.vite/` next to Vite's own manifest.json.
 */
function webArtifacts(cssModules: Map<string, Record<string, string>>): Plugin {
  return {
    name: 'cascade:web-artifacts',
    apply: 'build',
    closeBundle() {
      const dir = resolve(__dirname, 'dist/.vite')
      mkdirSync(dir, { recursive: true })
      const sorted = Object.fromEntries([...cssModules].sort(([a], [b]) => a.localeCompare(b)))
      writeFileSync(resolve(dir, 'css-modules.json'), JSON.stringify(sorted, null, 2))
      completeIslandManifest(resolve(__dirname, 'dist'), cssModuleMap)
      writeFileSync(resolve(dir, 'web-data.json'), JSON.stringify(webData(root), null, 2))
    },
  }
}

/**
 * Collects `{ local: hashed }` per CSS module (repo-relative path) via `css.modules.getJSON`,
 * so cascivo-web can resolve a component's hashed class names without running Vite.
 */
const cssModuleMap = new Map<string, Record<string, string>>()
function collectCssModule(cssFileName: string, json: Record<string, string>) {
  cssModuleMap.set(path.relative(root, cssFileName).split(path.sep).join('/'), { ...json })
}

/**
 * `CASCIVO_SITE_PASS=home` builds the static home's islands and CSS entries (read by cascivo-web
 * via dist/.vite/manifest.json) as a second, separate pass. Sharing one Rollup graph with
 * index.html re-chunked the SPA's CSS so component sheets were linked before the global one,
 * which registers `cascivo.component` ahead of `cascivo.base` (scripts/checks/site-layer-order).
 */
const HOME_PASS = process.env['CASCIVO_SITE_PASS'] === 'home'

export default defineConfig({
  test: {
    // test/*.spec.ts are Playwright specs (their own scripts); unit tests live beside the code.
    // Only the node-environment .test.ts files: blocks/*.test.tsx render React components with
    // @testing-library/react, which needs jsdom and the React renderer; the Preact alias here breaks them
    // ("React Element from an older version of React"), so they stay out until they get their own config.
    // EvalsPage.test.tsx is the exception: it renders with Preact itself into jsdom, so the alias helps.
    include: [
      'src/**/*.test.ts',
      'scripts/**/*.test.ts',
      'src/marketing/pages/EvalsPage.test.tsx',
      'src/marketing/pages/cascivo-sans/WeightWaterfall.test.tsx',
      'src/marketing/poster/HeroLiveFrames.test.tsx',
      'src/marketing/pages/fonts/FamilyPage.test.tsx',
      'src/marketing/pages/fonts/MonoTerminal.test.tsx',
      'src/marketing/sections/FontToggle.test.tsx',
    ],
  },
  plugins: HOME_PASS
    ? [
        imagetools(),
        injectCounts(),
        guidesData(),
        docsData({ emit: false }),
        benchData(),
        webArtifacts(cssModuleMap),
      ]
    : [
        imagetools(),
        injectCounts(),
        guidesData(),
        docsData(),
        prerenderPages(),
        benchData(),
        serveExampleDemos(),
      ],
  define: {
    __CASCIVO_COMPONENT_COUNT__: componentCount(),
    __CASCIVO_THEME_COUNT__: themeCount(),
    __CASCIVO_CHART_COUNT__: chartCount(),
  },
  // Emit source maps for the production bundle. The project is public (MIT), so
  // there is nothing to hide, and Lighthouse's "valid source maps" best-practices
  // audit needs them to map the large first-party JS back to source.
  // Component modules get their contract classes (cv-<unit>-<local>), like @cascivo/react;
  // the site's own modules stay hashed.
  css: { modules: { getJSON: collectCssModule, generateScopedName: cascivoRepoScopedName } },
  build: HOME_PASS
    ? {
        sourcemap: true,
        // Second pass into the same dist/: the SPA pass already wrote it.
        outDir: 'dist',
        emptyOutDir: false,
        // dist/.vite/manifest.json: how cascivo-web finds each island's hashed JS + CSS.
        manifest: true,
        rollupOptions: {
          // Vite app builds drop entry exports; the island loader calls each island's default export.
          preserveEntrySignatures: 'exports-only',
          input: {
            'home-global': resolve(__dirname, 'src/marketing/islands/home-global.css'),
            'home-css': resolve(__dirname, 'src/marketing/islands/home.css.ts'),
            'island-header': resolve(__dirname, 'src/marketing/islands/header.tsx'),
            'island-hero-frames': resolve(__dirname, 'src/marketing/islands/hero-frames.tsx'),
            'island-signals': resolve(__dirname, 'src/marketing/islands/signals.tsx'),
            'island-themes': resolve(__dirname, 'src/marketing/islands/themes.tsx'),
            'island-app-builder': resolve(__dirname, 'src/marketing/islands/app-builder.tsx'),
          },
        },
      }
    : { sourcemap: true },
  preview: { port: 4180, strictPort: true },
  server: {
    port: 4180,
    // Allow importing registry.json from the monorepo root.
    fs: { allow: [root] },
  },
  resolve: {
    alias: {
      // Preact compat — the merged app runs on Preact; React imports resolve here.
      'react/jsx-runtime': preactJsxRuntime,
      'react/jsx-dev-runtime': preactJsxRuntime,
      react: preactCompat,
      'react-dom': preactCompat,
      // Workspace packages → source so Rolldown needs no pre-built dist.
      // Must precede the bare '@cascivo/core' entry: a string alias replaces by
      // prefix, so without this '@cascivo/core/pure' resolves to 'index.ts/pure'.
      '@cascivo/core/pure': resolve(root, 'packages/core/src/pure.ts'),
      '@cascivo/core': resolve(root, 'packages/core/src/index.ts'),
      // Subpath first, for the same prefix-replacement reason as '@cascivo/core/pure'.
      '@cascivo/css/vite': resolve(root, 'packages/css/src/vite.ts'),
      '@cascivo/css': resolve(root, 'packages/css/src/index.ts'),
      '@cascivo/storage': resolve(root, 'packages/storage/src/index.ts'),
      '@cascivo/i18n': resolve(root, 'packages/i18n/src/index.ts'),
      '@cascivo/ai': resolve(root, 'packages/ai/src/index.ts'),
      '@cascivo/app/sync': resolve(root, 'packages/app/src/sync.ts'),
      // Must precede the bare '@cascivo/render' entry: a string alias replaces by
      // prefix, so without these '@cascivo/render/text' resolves to 'index.ts/text'.
      '@cascivo/render/text': resolve(root, 'packages/render/src/view-text.ts'),
      '@cascivo/render/validate': resolve(root, 'packages/render/src/validate.ts'),
      '@cascivo/render/a2ui/v0_9': resolve(root, 'packages/render/src/a2ui-v0_9.ts'),
      '@cascivo/render': resolve(root, 'packages/render/src/index.ts'),
      // Subpath first, for the same prefix-replacement reason as '@cascivo/core/pure'.
      '@cascivo/text/react': resolve(root, 'packages/text/src/react.tsx'),
      '@cascivo/text': resolve(root, 'packages/text/src/index.ts'),
      '@cascivo/design': resolve(root, 'packages/design/src/index.ts'),
      '@cascivo/icons': resolve(root, 'packages/icons/src/index.tsx'),
      '@cascivo/charts/sparkline': resolve(root, 'packages/charts/src/sparkline.ts'),
      '@cascivo/charts': resolve(root, 'packages/charts/src/index.ts'),
      '@cascivo/editor': resolve(root, 'packages/editor/src/index.ts'),
      '@cascivo/flow': resolve(root, 'packages/flow/src/index.ts'),
      '@cascivo/react': resolve(root, 'packages/react/src/index.ts'),
      '@cascivo/registry': resolve(root, 'packages/registry/src/index.ts'),
      '@cascivo/search/SearchDialog': resolve(root, 'packages/search/src/SearchDialog.tsx'),
      '@cascivo/search': resolve(root, 'packages/search/src/index.ts'),
      '@cascivo/components/blocks/types': resolve(root, 'packages/components/src/blocks/types.ts'),
      ...blockAliases,
      // Browser-safe audit-ai analyzers (no Node deps) — used by the Context Explorer.
      'cascivo/audit-ai': resolve(root, 'packages/cli/src/audit-ai/index.ts'),
    },
  },
})
