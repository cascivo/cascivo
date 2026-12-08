import { describe, expect, it } from 'vitest'
import { SearchIndex, toRankedGroups, type SearchItem } from '@cascivo/search'

function item(partial: Partial<SearchItem> & { id: string; title: string }): SearchItem {
  return { href: `/${partial.id}`, type: 'component', ...partial }
}

const ids = (items: SearchItem[]) => items.map((i) => i.id)

describe('SearchIndex.search ranking tiers', () => {
  it('ranks an exact title above a longer title that merely contains it', () => {
    const idx = new SearchIndex([
      item({ id: 'menu-button', title: 'MenuButton' }),
      item({ id: 'icon-button', title: 'IconButton' }),
      item({ id: 'button', title: 'Button' }),
      item({ id: 'button-group', title: 'ButtonGroup' }),
    ])
    // Same tier and length: insertion order.
    expect(ids(idx.search('button'))).toEqual([
      'button',
      'button-group',
      'menu-button',
      'icon-button',
    ])
  })

  it('ranks a title prefix above a word-prefix inside the title', () => {
    const idx = new SearchIndex([
      item({ id: 'date-picker', title: 'DatePicker' }),
      item({ id: 'picker', title: 'Picker panel' }),
    ])
    expect(ids(idx.search('pick'))).toEqual(['picker', 'date-picker'])
  })

  it('ranks a word-prefix above a plain substring', () => {
    const idx = new SearchIndex([
      item({ id: 'sub', title: 'Superscript' }),
      item({ id: 'word', title: 'Script loader' }),
      item({ id: 'mid', title: 'Typescript setup' }),
      item({ id: 'run', title: 'Run script' }),
    ])
    // Title prefix, then a word starting with it, then substrings (shorter title first).
    expect(ids(idx.search('script'))).toEqual(['word', 'run', 'sub', 'mid'])
  })

  it('matches multi-word queries against PascalCase titles', () => {
    const idx = new SearchIndex([
      item({ id: 'date-picker', title: 'DatePicker' }),
      item({ id: 'date', title: 'Date' }),
    ])
    expect(idx.search('date picker')[0]?.id).toBe('date-picker')
  })

  it('falls back to a fuzzy (subsequence) title match below every substring tier', () => {
    const idx = new SearchIndex([
      item({ id: 'desc', title: 'Other', description: 'a dtpkr helper' }),
      item({ id: 'fuzzy', title: 'DatePicker' }),
    ])
    expect(ids(idx.search('dtpkr'))).toEqual(['fuzzy', 'desc'])
  })

  it('prefers a tighter fuzzy match', () => {
    const idx = new SearchIndex([
      item({ id: 'loose', title: 'Command line menu' }),
      item({ id: 'tight', title: 'CommandMenu' }),
    ])
    expect(idx.search('cmdmenu')[0]?.id).toBe('tight')
  })

  it('ranks any title match above description, then keywords, then section', () => {
    const idx = new SearchIndex([
      item({ id: 'section', title: 'Alpha', section: 'Tabular' }),
      item({ id: 'kw', title: 'Beta', keywords: 'tabular' }),
      item({ id: 'desc', title: 'Gamma', description: 'Tabular data' }),
      item({ id: 'fuzzy', title: 'Tabs popular' }),
    ])
    expect(ids(idx.search('tabular'))).toEqual(['fuzzy', 'desc', 'kw', 'section'])
  })

  it('returns nothing for an empty query and only title-start matches for one character', () => {
    const idx = new SearchIndex([
      item({ id: 'b', title: 'Badge' }),
      item({ id: 'ab', title: 'Tab', description: 'b in the description' }),
      item({ id: 'menu-button', title: 'MenuButton' }),
    ])
    expect(idx.search('')).toEqual([])
    expect(idx.search('  ')).toEqual([])
    expect(ids(idx.search('b'))).toEqual(['b', 'menu-button'])
  })

  it('honours the limit', () => {
    const idx = new SearchIndex(
      Array.from({ length: 20 }, (_, i) => item({ id: `i${i}`, title: `Item ${i}` })),
    )
    expect(idx.search('item')).toHaveLength(8)
    expect(idx.search('item', 3)).toHaveLength(3)
  })

  it('keeps insertion order for equal scores', () => {
    const idx = new SearchIndex([
      item({ id: 'first', title: 'Card' }),
      item({ id: 'second', title: 'Card' }),
    ])
    expect(ids(idx.search('card'))).toEqual(['first', 'second'])
  })
})

describe('toRankedGroups', () => {
  const ranked = [
    item({ id: 'button', title: 'Button' }),
    item({ id: 'faq', title: 'FAQ', type: 'page' }),
    item({ id: 'menu-button', title: 'MenuButton' }),
  ]

  it('keeps the ranked order, one group per row so CommandMenu cannot re-sort them', () => {
    const groups = toRankedGroups(
      ranked,
      'button',
      () => {},
      () => {},
    )
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([
      ['button'],
      ['faq'],
      ['menu-button'],
    ])
    expect(groups.map((g) => g.scope)).toEqual(['components', 'pages', 'components'])
  })

  it('tags every row with the query so CommandMenu keeps rows its fuzzy filter would drop', () => {
    const groups = toRankedGroups(
      ranked,
      'button',
      () => {},
      () => {},
    )
    for (const g of groups) expect(g.items[0]?.keywords).toContain('button')
  })
})
