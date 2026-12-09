import { describe, expect, it } from 'vitest'
import { guideHeadings, guideIndex, guideSection, listGuides, loadGuide } from './guides'

// These run in the monorepo, so guidesDir() resolves apps/site/public/docs and
// the guides are read locally with no network.
describe('guides loader', () => {
  it('lists the concept guides (getting-started, theming present)', () => {
    const guides = listGuides()
    expect(guides).toContain('getting-started')
    expect(guides).toContain('theming')
    // Round-2 guides (sprint 2026-12 WS11): locale and labels, createForm, server-mode DataTable.
    for (const slug of ['i18n', 'forms', 'data-table-server']) expect(guides).toContain(slug)
    // The components index is not a concept guide.
    expect(guides).not.toContain('components')
  })

  it('loads a guide by slug from the local source (no network)', async () => {
    const md = await loadGuide('theming')
    expect(md).toBeTruthy()
    expect((md ?? '').length).toBeGreaterThan(100)
  })

  it('returns null for an unknown slug when the network is unavailable', async () => {
    const failFetch = async () => ({ ok: false, status: 404 }) as Response
    const md = await loadGuide('no-such-guide-xyz', failFetch)
    expect(md).toBeNull()
  })

  // A slug is agent input. `../` used to reach any .md the server process could read (the repo
  // README, an adopter's notes) and shaped the fallback URL.
  it.each([
    '../../../../README',
    '../../../packages/mcp/README',
    'theming/../../index',
    '/etc/x',
    'a b',
    '',
  ])('refuses the slug %j without reading a file or the network', async (slug) => {
    let fetched = false
    const spyFetch = async () => {
      fetched = true
      return { ok: true, status: 200, text: async () => '# leaked' } as Response
    }
    expect(await loadGuide(slug, spyFetch)).toBeNull()
    expect(fetched).toBe(false)
  })
})

// M9: the large guides are 40-57 KB; an agent asks for the index, then the one section it needs.
describe('guide sections', () => {
  const md = [
    '<!-- generated -->',
    '',
    '# Guide',
    '',
    'Intro text.',
    '',
    '## First part',
    '',
    'one',
    '',
    '```sh',
    '## not a heading',
    '```',
    '',
    '### A `nested` detail',
    '',
    'two',
    '',
    '## Second',
    '',
    'three',
  ].join('\n')

  it('lists the ## and ### headings, ignoring fenced code', () => {
    expect(guideHeadings(md).map((h) => `${h.level} ${h.text} ${h.slug}`)).toEqual([
      '2 First part first-part',
      '3 A `nested` detail a-nested-detail',
      '2 Second second',
    ])
  })

  it('returns one section by heading text or slug, case-insensitive, with its subsections', () => {
    const section = guideSection(md, 'FIRST PART')
    expect(section).toContain('## First part')
    expect(section).toContain('### A `nested` detail')
    expect(section).not.toContain('## Second')
    expect(guideSection(md, 'a-nested-detail')).toBe('### A `nested` detail\n\ntwo')
  })

  it('returns null for an unknown section', () => {
    expect(guideSection(md, 'nope')).toBeNull()
  })

  it('indexes a guide as its intro plus its headings', () => {
    const index = guideIndex('demo', md)
    expect(index).toContain('Intro text.')
    expect(index).toContain('- First part')
    expect(index).toContain('  - A `nested` detail')
    expect(index).toContain('section')
    expect(index).not.toContain('three')
  })
})
