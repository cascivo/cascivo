import type { CommandGroup, CommandItem, CommandScope } from '@cascivo/components/command-menu'

export interface SearchItem {
  id: string
  title: string
  section?: string
  description?: string
  href: string
  type: 'component' | 'page'
  category?: string
  /**
   * Extra searchable terms not shown as the title/description — prop names,
   * variant/size values, and naming aliases (e.g. `flex`/`box` → Stack). Lets a
   * query like "loading" or "flex" surface the components that expose them.
   */
  keywords?: string
  /**
   * Heading of the page group this item sits under in the default (empty-query) list, e.g.
   * `Guides` or `Blog`; pages without one go under `Pages`. Ignored for components.
   */
  group?: string
}

/** Lower-cased letters and digits only: `Date picker`, `date-picker` and `DatePicker` agree. */
function compact(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

/** Lower-cased words, splitting on punctuation, spaces and camelCase (`MenuButton` → menu, button). */
function words(text: string): string[] {
  return text
    .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, '$1 $2')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/**
 * Span of the leftmost subsequence match of `query` in `text`, or -1. A span far wider than the
 * query (letters scattered across a long title) is noise, so the caller caps it.
 */
function subsequenceSpan(query: string, text: string): number {
  let qi = 0
  let first = -1
  for (let ti = 0; ti < text.length && qi < query.length; ti++) {
    if (text[ti] !== query[qi]) continue
    if (first < 0) first = ti
    qi++
    if (qi === query.length) return ti - first + 1
  }
  return -1
}

// Tiers, best first. Every title tier outranks every description/keyword/section tier.
const EXACT = 1000
const PREFIX = 900
const WORD_PREFIX = 800
const CONTAINS = 700
const FUZZY = 500
const DESCRIPTION = 400
const KEYWORDS = 300
const SECTION = 200

function titleScore(title: string, q: string, qc: string, single: boolean): number {
  const tl = title.toLowerCase()
  const tc = compact(title)
  if (tl === q || tc === qc) return EXACT
  if (tl.startsWith(q) || tc.startsWith(qc)) return PREFIX
  // A run of whole words starting with the query: "button" in MenuButton, "date picker" in
  // "Use a date picker".
  const ws = words(title)
  for (let i = 1; i < ws.length; i++) if (ws.slice(i).join('').startsWith(qc)) return WORD_PREFIX
  // One character matches almost everything below this line.
  if (single) return 0
  if (tl.includes(q) || tc.includes(qc)) return CONTAINS
  const span = subsequenceSpan(qc, tc)
  if (span > 0 && span <= qc.length * 2 + 2) return FUZZY + Math.max(0, 99 - (span - qc.length))
  return 0
}

export class SearchIndex {
  private items: SearchItem[]

  constructor(items: SearchItem[]) {
    this.items = items
  }

  /** All indexed items (used by consumers that do their own filtering). */
  all(): SearchItem[] {
    return this.items
  }

  /**
   * Ranked matches: exact title, title prefix, a title word starting with the query, title
   * substring, fuzzy (subsequence) title, then description, keywords and section/category. Ties
   * go to the shorter title, then index order. An empty query matches nothing; a one-character
   * query matches only title and title-word starts.
   */
  search(query: string, limit = 8): SearchItem[] {
    const q = query.toLowerCase().trim()
    if (q.length === 0) return []
    const qc = compact(q) || q
    const single = qc.length < 2

    const score = (item: SearchItem): number => {
      const title = titleScore(item.title, q, qc, single)
      if (title > 0 || single) return title
      if (item.description?.toLowerCase().includes(q)) return DESCRIPTION
      if (item.keywords?.toLowerCase().includes(q)) return KEYWORDS
      if (item.section?.toLowerCase().includes(q) || item.category?.toLowerCase().includes(q)) {
        return SECTION
      }
      return 0
    }

    return this.items
      .map((item, index) => ({ item, index, score: score(item) }))
      .filter(({ score }) => score > 0)
      .sort(
        (a, b) =>
          b.score - a.score || a.item.title.length - b.item.title.length || a.index - b.index,
      )
      .slice(0, limit)
      .map(({ item }) => item)
  }
}

/** Filter scopes for the search dialog: components (`c:`) and pages (`p:`). */
export const searchScopes: CommandScope[] = [
  { id: 'components', label: 'Components', prefix: 'c' },
  { id: 'pages', label: 'Pages', prefix: 'p' },
]

type OpenHandler = (href: string) => void

function toCommandItem(
  item: SearchItem,
  onOpen: OpenHandler,
  onOpenNewTab: OpenHandler,
  extraKeywords: string[] = [],
): CommandItem {
  return {
    id: item.id,
    label: item.title,
    ...(item.description ? { description: item.description } : {}),
    keywords: [
      item.section,
      item.description,
      item.category,
      item.keywords,
      ...extraKeywords,
    ].filter((k): k is string => Boolean(k)),
    actions: [
      { id: `${item.id}-open`, label: 'Open', shortcut: ['↵'], onSelect: () => onOpen(item.href) },
      {
        id: `${item.id}-tab`,
        label: 'New tab',
        shortcut: ['⌘', '↵'],
        onSelect: () => onOpenNewTab(item.href),
      },
    ],
  }
}

const scopeOf = (item: SearchItem) => (item.type === 'page' ? 'pages' : 'components')

/**
 * Build CommandMenu groups from search items for the empty-query list: page groups first (scope
 * `pages`: `Pages`, then each `group` in first-seen order), then components grouped by category
 * (scope `components`). Each row shows the item description as a mono metadata line and reveals
 * Open (↵) / New tab (⌘↵) inline actions. CommandMenu handles keyboard navigation, focus, and
 * the overlay panel.
 */
export function toGroups(
  items: SearchItem[],
  onOpen: OpenHandler,
  onOpenNewTab: OpenHandler,
): CommandGroup[] {
  const pageGroups = new Map<string, SearchItem[]>([['Pages', []]])
  const byCategory = new Map<string, SearchItem[]>()
  for (const item of items) {
    const [map, key] =
      item.type === 'page'
        ? [pageGroups, item.group ?? 'Pages']
        : [byCategory, item.category ?? 'Components']
    const list = map.get(key)
    if (list) list.push(item)
    else map.set(key, [item])
  }

  const groups: CommandGroup[] = []
  const toItem = (item: SearchItem) => toCommandItem(item, onOpen, onOpenNewTab)
  for (const [heading, list] of pageGroups) {
    if (list.length > 0) groups.push({ heading, scope: 'pages', items: list.map(toItem) })
  }
  for (const [heading, list] of byCategory) {
    groups.push({ heading, scope: 'components', items: list.map(toItem) })
  }
  return groups
}

/**
 * CommandMenu groups for results already ranked by `SearchIndex.search`. CommandMenu always runs
 * its own fuzzy filter and sorts each group's rows by it, so the order is kept by giving every
 * row a group of its own (nothing to sort) and its filter is made a no-op by adding the query as
 * a keyword (a query always fuzzy-matches itself). `query` must be the text CommandMenu filters
 * by: the value its `onQueryChange` reports, after any scope prefix.
 */
export function toRankedGroups(
  ranked: SearchItem[],
  query: string,
  onOpen: OpenHandler,
  onOpenNewTab: OpenHandler,
): CommandGroup[] {
  return ranked.map((item) => ({
    scope: scopeOf(item),
    items: [toCommandItem(item, onOpen, onOpenNewTab, [query])],
  }))
}
