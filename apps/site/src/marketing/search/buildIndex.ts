import { SearchIndex, type SearchItem } from '@cascivo/search'
import { keywords } from 'virtual:cascivo-docs-keywords'
import { docsIndex } from '../../docs-index'

// Built from the slim docs index plus the search-only keywords (prop names, variants, sizes and
// naming aliases, precomputed at build time by src/docs-index-build.ts), not registry.json.
const componentItems: SearchItem[] = docsIndex.map((e) => {
  const terms = keywords[e.name]
  return {
    // e.name is the kebab-case registry slug (e.g. "shell-header"); title is the PascalCase
    // display name. Docs URLs use the kebab slug.
    id: `component-${e.name}`,
    title: e.title,
    section: e.category,
    ...(e.description ? { description: e.description } : {}),
    href: `/docs/components/${e.name}`,
    type: 'component' as const,
    category: e.category,
    ...(terms ? { keywords: terms } : {}),
  }
})

const PAGE_SECTIONS: SearchItem[] = [
  { id: 'page-home', title: 'Home', section: 'Landing', href: '/', type: 'page' },
  {
    id: 'page-a11y',
    title: 'Accessibility',
    section: 'Landing',
    href: '/accessibility',
    type: 'page',
  },
  { id: 'page-perf', title: 'Performance', section: 'Landing', href: '/performance', type: 'page' },
  { id: 'page-evals', title: 'Agent evals', section: 'Landing', href: '/evals', type: 'page' },
  { id: 'page-guides', title: 'Guides', section: 'Landing', href: '/guides', type: 'page' },
  { id: 'page-examples', title: 'Examples', section: 'Landing', href: '/examples', type: 'page' },
  {
    id: 'page-ai',
    title: 'AI layer',
    section: 'Landing',
    href: '/ai',
    type: 'page',
    description: 'Manifests, MCP server, skills, and llms.txt — the AI-first layer',
  },
  {
    id: 'page-design-tool',
    title: 'Design tool',
    section: 'Guides',
    href: '/docs/guides/using-cascivo-design',
    type: 'page',
    description: 'cascivo design: plan a page from a brief, then check and see the rendered result',
    keywords:
      'design plan check see init theme audit score design_plan design_check blitz native cascivo-blitz screenshot',
  },
  {
    id: 'page-quickstart',
    title: 'Quick Start',
    section: 'Home',
    href: '/#quickstart',
    type: 'page',
    description: 'Get up and running in three steps',
  },
  {
    id: 'page-theming',
    title: 'Theming',
    section: 'Home',
    href: '/#advantages',
    type: 'page',
    description: 'Token-driven themes — swap data-theme to restyle everything',
  },
  {
    id: 'page-charts',
    title: 'Charts',
    section: 'Landing',
    href: '/examples#charts',
    type: 'page',
    description: 'Data visualisation built with cascivo',
  },
  {
    id: 'page-tech',
    title: 'Modern CSS',
    section: 'Landing',
    href: '/modern-css',
    type: 'page',
    description: '@layer, @container, :has() explained',
  },
  {
    id: 'page-cascivo-sans',
    title: 'Cascivo Sans',
    section: 'Landing',
    href: '/cascivo-sans',
    type: 'page',
    description: 'The cascivo variable typeface — try it and download it',
  },
  {
    id: 'page-fonts',
    title: 'Cascivo fonts',
    section: 'Landing',
    href: '/fonts',
    type: 'page',
    description: 'All Cascivo typefaces: Sans, Mono, Serif and Condensed',
  },
  {
    id: 'page-cascivo-mono',
    title: 'Cascivo Mono',
    section: 'Landing',
    href: '/cascivo-mono',
    type: 'page',
    description: 'Monospaced variable font — try it and download it',
  },
  {
    id: 'page-cascivo-serif',
    title: 'Cascivo Serif',
    section: 'Landing',
    href: '/cascivo-serif',
    type: 'page',
    description: 'Serif variable font — try it and download it',
  },
  {
    id: 'page-cascivo-condensed',
    title: 'Cascivo Condensed',
    section: 'Landing',
    href: '/cascivo-condensed',
    type: 'page',
    description: 'Condensed variable font — try it and download it',
  },
  {
    id: 'page-cascivo-sans-specimen',
    title: 'Cascivo Sans specimen',
    section: 'Landing',
    href: '/cascivo-sans/specimen',
    type: 'page',
    description: 'QA specimen: live width drift, reflow, glyphs, punctuation, spacing, small sizes',
  },
]

export const landingIndex = new SearchIndex([...componentItems, ...PAGE_SECTIONS])
