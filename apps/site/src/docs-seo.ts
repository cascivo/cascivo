import { CATEGORY_LABELS, categoryDescription, categoryTitle, isCategory } from './category-head'
import { componentOgImage, componentTitle } from './component-head'
import { docsIndex, findIndexEntry } from './docs-index'
import { THEME_LABELS, isThemeName, themeDescription, themeTitle } from './theme-head'
import { graph as guideGraph } from 'virtual:cascivo-guides'
import { DEFAULT_DESCRIPTION, ROUTE_HEAD, type RouteHead, SITE_URL, SUFFIX } from './seo'

/** Update or create a meta/link tag, matching it by `selector`. */
function setMeta(
  selector: string,
  spec: { tag: 'meta' | 'link'; attrName: 'name' | 'property' | 'rel'; key: string },
  attr: 'content' | 'href',
  value: string,
): void {
  if (typeof document === 'undefined') return
  let el = document.head.querySelector(selector)
  if (!el) {
    el = document.createElement(spec.tag)
    el.setAttribute(spec.attrName, spec.key)
    document.head.appendChild(el)
  }
  el.setAttribute(attr, value)
}

function canonicalFor(path: string): string {
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`
}

/**
 * Maintain a single BreadcrumbList JSON-LD script in the head (SPA-navigated,
 * so it's updated per route; removed on non-indexable routes). Googlebot renders
 * the client, so this is picked up despite not being in the prerendered HTML.
 */
function setBreadcrumb(items: { name: string; url: string }[] | null): void {
  if (typeof document === 'undefined') return
  const id = 'ld-breadcrumb'
  let el = document.getElementById(id) as HTMLScriptElement | null
  if (!items) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('script')
    el.id = id
    el.type = 'application/ld+json'
    document.head.appendChild(el)
  }
  el.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  })
}

/** Resolve the head (title + description) for a path, including component pages. */
function headFor(path: string): { head: RouteHead; index: boolean } {
  // Docs lives under /docs on the unified domain; ROUTE_HEAD keys are
  // docs-relative ('/', '/ai', '/components/:name'), so strip the prefix first.
  const rel = path === '/docs' ? '/' : path.replace(/^\/docs/, '') || '/'
  const known = ROUTE_HEAD[rel]
  if (known) return { head: known, index: true }

  // Component slugs can carry a category prefix (`chart/area-chart`,
  // `layout/flex`), so match the full remainder, not just one path segment.
  const componentMatch = rel.match(/^\/components\/(.+)$/)
  if (componentMatch) {
    const entry = findIndexEntry(decodeURIComponent(componentMatch[1] ?? ''))
    if (entry) {
      return {
        head: {
          title: componentTitle({ name: entry.title }),
          description: entry.description,
          ogImage: componentOgImage(entry.name),
          crumbLabel: entry.title,
        },
        index: true,
      }
    }
  }

  const guideMatch = rel.match(/^\/guides\/(.+)$/)
  if (guideMatch) {
    const slug = decodeURIComponent(guideMatch[1] ?? '').replace(/\/+$/, '')
    const page = guideGraph.pages.find((p) => p.slug === slug)
    if (page) {
      return {
        head: {
          title: `${page.title}${SUFFIX}`,
          description: page.summary,
          crumbLabel: page.title,
        },
        index: true,
      }
    }
  }

  const categoryMatch = rel.match(/^\/categories\/(.+)$/)
  if (categoryMatch) {
    const key = decodeURIComponent(categoryMatch[1] ?? '')
    if (isCategory(key)) {
      const count = docsIndex.filter((c) => c.category === key).length
      if (count > 0) {
        return {
          head: {
            title: categoryTitle(key, count),
            description: categoryDescription(key, count),
            crumbLabel: CATEGORY_LABELS[key],
          },
          index: true,
        }
      }
    }
  }

  const themeMatch = rel.match(/^\/themes\/(.+)$/)
  if (themeMatch) {
    const key = decodeURIComponent(themeMatch[1] ?? '')
    if (isThemeName(key)) {
      return {
        head: {
          title: themeTitle(key),
          description: themeDescription(key),
          crumbLabel: THEME_LABELS[key],
        },
        index: true,
      }
    }
  }

  // Unknown route — title like home but keep it out of the index.
  return { head: { title: `Not found${SUFFIX}`, description: DEFAULT_DESCRIPTION }, index: false }
}

/**
 * Apply the per-route head (title + description + canonical + og + twitter).
 * The docs app is a client-side SPA, so this runs on every navigation.
 */
export function applyDocsSeo(path: string): void {
  if (typeof document === 'undefined') return
  const { head, index } = headFor(path)
  const canonical = canonicalFor(path)

  document.title = head.title
  setMeta(
    'meta[name="robots"]',
    { tag: 'meta', attrName: 'name', key: 'robots' },
    'content',
    index ? 'index, follow' : 'noindex, follow',
  )
  setMeta(
    'meta[name="description"]',
    { tag: 'meta', attrName: 'name', key: 'description' },
    'content',
    head.description,
  )
  setMeta(
    'link[rel="canonical"]',
    { tag: 'link', attrName: 'rel', key: 'canonical' },
    'href',
    canonical,
  )
  setMeta(
    'meta[property="og:title"]',
    { tag: 'meta', attrName: 'property', key: 'og:title' },
    'content',
    head.title,
  )
  setMeta(
    'meta[property="og:description"]',
    { tag: 'meta', attrName: 'property', key: 'og:description' },
    'content',
    head.description,
  )
  const ogImage = `${SITE_URL}${head.ogImage ?? '/og.png'}`
  setMeta(
    'meta[property="og:image"]',
    { tag: 'meta', attrName: 'property', key: 'og:image' },
    'content',
    ogImage,
  )
  setMeta(
    'meta[name="twitter:image"]',
    { tag: 'meta', attrName: 'name', key: 'twitter:image' },
    'content',
    ogImage,
  )
  setMeta(
    'meta[property="og:url"]',
    { tag: 'meta', attrName: 'property', key: 'og:url' },
    'content',
    canonical,
  )
  setMeta(
    'meta[name="twitter:title"]',
    { tag: 'meta', attrName: 'name', key: 'twitter:title' },
    'content',
    head.title,
  )
  setMeta(
    'meta[name="twitter:description"]',
    { tag: 'meta', attrName: 'name', key: 'twitter:description' },
    'content',
    head.description,
  )

  // Breadcrumb: cascivo › Docs › <this page> (skipped on the docs root and on
  // non-indexable / not-found routes).
  if (!index) {
    setBreadcrumb(null)
  } else {
    const crumbs = [
      { name: 'cascivo', url: `${SITE_URL}/` },
      { name: 'Docs', url: `${SITE_URL}/docs` },
    ]
    if (path !== '/docs') {
      crumbs.push({ name: head.crumbLabel ?? head.title.replace(SUFFIX, ''), url: canonical })
    }
    setBreadcrumb(crumbs)
  }
}
