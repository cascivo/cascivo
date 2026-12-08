import { describe, expect, it } from 'vitest'
import { POSTS } from '../../blog'
import { DOCS_STATIC_ROUTES } from '../../seo'
import { BLOG_ENTRIES } from './blogEntries'
import { landingIndex } from './buildIndex'

const top = (q: string) => landingIndex.search(q)[0]?.href

describe('site search index', () => {
  it('finds Button before MenuButton for "button"', () => {
    const hits = landingIndex.search('button').map((i) => i.href)
    expect(hits[0]).toBe('/docs/components/button')
    expect(hits.indexOf('/docs/components/menu-button')).toBeGreaterThan(0)
  })

  it('finds the troubleshooting guide', () => {
    expect(top('troubleshooting')).toBe('/docs/guides/troubleshooting')
  })

  it('finds the FAQ and the CLI reference', () => {
    expect(top('faq')).toBe('/docs/faq')
    expect(landingIndex.search('cli').map((i) => i.href)).toContain('/docs/cli')
  })

  it('finds a blog post by its title', () => {
    for (const post of POSTS) expect(top(post.title)).toBe(`/blog/${post.slug}`)
  })

  it('indexes every static docs route, guide and blog post exactly once by href', () => {
    const hrefs = landingIndex.all().map((i) => i.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
    for (const r of DOCS_STATIC_ROUTES) expect(hrefs).toContain(r.path)
    expect(hrefs).toContain('/docs/guides/troubleshooting')
    // A guide served at its own route (getting-started) is not also indexed at /docs/guides/.
    expect(hrefs).not.toContain('/docs/guides/getting-started')
  })

  it('keeps the slim blog list in sync with POSTS', () => {
    expect(BLOG_ENTRIES).toEqual(
      POSTS.map(({ slug, title, description }) => ({ slug, title, description })),
    )
  })
})
