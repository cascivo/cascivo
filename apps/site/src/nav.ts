import { CATEGORY_LABELS, CATEGORY_ORDER, type Category } from './category-head'
import { docsIndex } from './docs-index'

export interface NavItem {
  name: string
  label: string
  href: string
}

export interface NavGroup {
  category: Category
  label: string
  items: NavItem[]
}

/** Navigation tree grouped by component category, derived from the registry. */
export function buildNav(): NavGroup[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    items: docsIndex
      .filter((c) => c.category === category)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({
        name: c.name,
        label: c.title,
        href: `/docs/components/${c.name}`,
      })),
  })).filter((group) => group.items.length > 0)
}
