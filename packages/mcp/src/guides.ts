import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CASCIVO_HOST } from './host.js'
import { isSlug } from './slug.js'

/**
 * Concept-guide loader for the MCP server. Guides (getting-started, theming,
 * tokens, troubleshooting, …) were previously reachable only over the web; this
 * makes them a first-class MCP surface, sourced with no network where possible.
 *
 * Resolution order (offline-first): the monorepo `apps/site/public/docs` (dev) →
 * the `@cascivo/docs` package's bundled guides (the offline docs channel, WS-L) →
 * the copy in this server's own `dist/guides` (postbuild) → a network fetch of
 * `cascivo.com/docs/<slug>.md` as the last resort.
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

function guidesDir(): string | null {
  const candidates: string[] = [
    join(HERE, '..', '..', '..', 'apps', 'site', 'public', 'docs'),
    join(HERE, 'guides'),
  ]
  try {
    const pkgJson = require.resolve('@cascivo/docs/package.json')
    candidates.push(join(dirname(pkgJson), 'content', 'guides'))
  } catch {
    // @cascivo/docs not installed — fall through to the other candidates / fetch.
  }
  for (const c of candidates) {
    if (existsSync(c)) return c
  }
  return null
}

/** Slugs of every available guide (empty if no local source is present). */
export function listGuides(): string[] {
  const dir = guidesDir()
  if (!dir) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'components.md')
    .map((f) => f.replace(/\.md$/, ''))
    .sort()
}

/** Load one guide's markdown by slug, or null if it can't be found. */
export async function loadGuide(slug: string, fetchFn?: FetchFn): Promise<string | null> {
  const s = slug.toLowerCase().replace(/\.md$/, '')
  if (!isSlug(s)) return null
  const dir = guidesDir()
  if (dir) {
    const p = join(dir, `${s}.md`)
    if (existsSync(p)) return readFileSync(p, 'utf8')
  }
  const fn = fetchFn ?? fetch
  try {
    const res = await fn(`${CASCIVO_HOST}/docs/${s}.md`)
    if (!res.ok) return null
    return res.text()
  } catch {
    return null
  }
}

/** A guide longer than this comes back as an index; `get_guide {section}` then reads one part. */
export const WHOLE_GUIDE_MAX = 12_000

export interface GuideHeading {
  level: 2 | 3
  text: string
  slug: string
  /** Line index of the heading. */
  line: number
}

/** GitHub-style anchor: lowercase, punctuation dropped, spaces to hyphens. */
function headingSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
}

/** The `##` and `###` headings of a guide, skipping lines inside fenced code. */
export function guideHeadings(md: string): GuideHeading[] {
  const out: GuideHeading[] = []
  let fenced = false
  for (const [line, raw] of md.split('\n').entries()) {
    if (/^\s*(```|~~~)/.test(raw)) fenced = !fenced
    if (fenced) continue
    const m = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(raw)
    if (!m) continue
    const text = m[2]!
    out.push({ level: m[1]!.length as 2 | 3, text, slug: headingSlug(text), line })
  }
  return out
}

/**
 * One section by heading text or anchor slug (case-insensitive): the heading through the line
 * before the next heading of the same or a higher level, so a `##` section keeps its `###`s.
 */
export function guideSection(md: string, section: string): string | null {
  const headings = guideHeadings(md)
  const want = headingSlug(section.replace(/^#+\s*/, ''))
  const index = headings.findIndex((h) => h.slug === want)
  if (index === -1) return null
  const start = headings[index]!
  const end = headings.slice(index + 1).find((h) => h.level <= start.level)
  const lines = md.split('\n').slice(start.line, end?.line)
  return lines.join('\n').trim()
}

/** The text before the first `##`, without the generated-file comment and the title. */
function guideIntro(md: string, max = 1_500): string {
  const first = guideHeadings(md)[0]
  const head = md
    .split('\n')
    .slice(0, first?.line)
    .join('\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^#\s+.*$/m, '')
    .trim()
  return head.length > max ? `${head.slice(0, max).trimEnd()}…` : head
}

/** What `get_guide` returns for a large guide with no section: its intro and heading tree. */
export function guideIndex(slug: string, md: string): string {
  const title = /^#\s+(.+)$/m.exec(md)?.[1] ?? slug
  const tree = guideHeadings(md)
    .map((h) => `${h.level === 3 ? '  ' : ''}- ${h.text}`)
    .join('\n')
  return [
    `# ${title}`,
    guideIntro(md),
    `Sections (${Math.round(md.length / 1000)} KB in all). Read one with get_guide {slug: "${slug}", section: "<heading>"}:`,
    tree,
  ]
    .filter(Boolean)
    .join('\n\n')
}
