import type { ComponentType } from 'preact'
import { Suspense } from 'react'
import { lazyReload } from './lazy-reload'
import { useSignalEffect, useSignals } from '@cascivo/core'
import { AppFrame } from '@cascivo/layouts/app-shell'
import { createShellState } from '@cascivo/layouts/shell-state'
import { SideNav } from '@cascivo/components/side-nav'
import {
  AlertCircle,
  Edit,
  Eye,
  Bell,
  Grid,
  Layers,
  Menu as MenuIcon,
  Server,
  Zap,
  BarChart,
  Check,
} from '@cascivo/icons'
import { buildNav } from './nav'
import { applyDocsSeo } from './docs-seo'
import { currentPath } from './router'
import { Header } from './marketing/sections/Header'
import { DocsNotFound } from './pages/DocsNotFound'
import { routes as guideRoutes } from 'virtual:cascivo-guides'

// Every docs page is its own lazy chunk: a route downloads the page it shows, not all thirty
// of them (with their demos, charts and editors). Pages from one module share its chunk.
const Home = lazyReload(() => import('./pages/Home').then((m) => ({ default: m.Home })))
const InstallationPage = lazyReload(() =>
  import('./pages/InstallationPage').then((m) => ({ default: m.InstallationPage })),
)
const AiPage = lazyReload(() => import('./pages/AiPage').then((m) => ({ default: m.AiPage })))
const ChartsPage = lazyReload(() =>
  import('./pages/ChartsPage').then((m) => ({ default: m.ChartsPage })),
)
const EditorPage = lazyReload(() =>
  import('./pages/EditorPage').then((m) => ({ default: m.EditorPage })),
)
const EmailPage = lazyReload(() =>
  import('./pages/EmailPage').then((m) => ({ default: m.EmailPage })),
)
const EmailComponentsPage = lazyReload(() =>
  import('./pages/EmailComponentsPage').then((m) => ({ default: m.EmailComponentsPage })),
)
const FlowPage = lazyReload(() => import('./pages/FlowPage').then((m) => ({ default: m.FlowPage })))
const ComponentPage = lazyReload(() =>
  import('./pages/ComponentPage').then((m) => ({ default: m.ComponentPage })),
)
const ComponentsIndexPage = lazyReload(() =>
  import('./pages/ComponentsIndexPage').then((m) => ({ default: m.ComponentsIndexPage })),
)
const CategoryPage = lazyReload(() =>
  import('./pages/CategoryPage').then((m) => ({ default: m.CategoryPage })),
)
const ThemePage = lazyReload(() =>
  import('./pages/ThemePage').then((m) => ({ default: m.ThemePage })),
)
const ApiReferencePage = lazyReload(() =>
  import('./pages/ApiReferencePage').then((m) => ({ default: m.ApiReferencePage })),
)
const KeyboardReferencePage = lazyReload(() =>
  import('./pages/KeyboardReferencePage').then((m) => ({ default: m.KeyboardReferencePage })),
)
const PlatformPage = lazyReload(() =>
  import('./pages/PlatformPage').then((m) => ({ default: m.PlatformPage })),
)
const FaqPage = lazyReload(() => import('./pages/FaqPage').then((m) => ({ default: m.FaqPage })))
const ChangelogPage = lazyReload(() =>
  import('./pages/ChangelogPage').then((m) => ({ default: m.ChangelogPage })),
)
const PerfDataTable = lazyReload(() =>
  import('./pages/PerfDataTable').then((m) => ({ default: m.PerfDataTable })),
)
const PlaygroundPage = lazyReload(() =>
  import('./pages/PlaygroundPage').then((m) => ({ default: m.PlaygroundPage })),
)
const Benchmarks = lazyReload(() =>
  import('./pages/Benchmarks').then((m) => ({ default: m.Benchmarks })),
)
const LayoutsPage = lazyReload(() =>
  import('./pages/LayoutsPage').then((m) => ({ default: m.LayoutsPage })),
)
const DirectoryPage = lazyReload(() =>
  import('./pages/DirectoryPage').then((m) => ({ default: m.DirectoryPage })),
)
const MarketplacePage = lazyReload(() =>
  import('./pages/MarketplacePage').then((m) => ({ default: m.MarketplacePage })),
)
const ContextExplorerPage = lazyReload(() =>
  import('./pages/ContextExplorerPage').then((m) => ({ default: m.ContextExplorerPage })),
)
const TokensPage = lazyReload(() =>
  import('./pages/TokensPage').then((m) => ({ default: m.TokensPage })),
)
const IconsPage = lazyReload(() =>
  import('./pages/IconsPage').then((m) => ({ default: m.IconsPage })),
)
const WhyCascadePage = lazyReload(() =>
  import('./pages/WhyCascadePage').then((m) => ({ default: m.WhyCascadePage })),
)
const ParityPage = lazyReload(() =>
  import('./pages/ParityPage').then((m) => ({ default: m.ParityPage })),
)
const MigratingPage = lazyReload(() =>
  import('./pages/MigratingPage').then((m) => ({ default: m.MigratingPage })),
)
const BrandPage = lazyReload(() =>
  import('./pages/BrandPage').then((m) => ({ default: m.BrandPage })),
)
const CliPage = lazyReload(() => import('./pages/CliPage').then((m) => ({ default: m.CliPage })))
const GettingStartedGuide = lazyReload(() =>
  import('./pages/GuidePage').then((m) => ({ default: m.GettingStartedGuide })),
)
const GuidePage = lazyReload(() =>
  import('./pages/GuidePage').then((m) => ({ default: m.GuidePage })),
)
const GuideRedirect = lazyReload(() =>
  import('./pages/GuidePage').then((m) => ({ default: m.GuideRedirect })),
)
const GuidesIndexPage = lazyReload(() =>
  import('./pages/GuidePage').then((m) => ({ default: m.GuidesIndexPage })),
)
const UpgradingGuide = lazyReload(() =>
  import('./pages/GuidePage').then((m) => ({ default: m.UpgradingGuide })),
)

// Singleton shell state — persisted across navigations.
const shell = createShellState({ persistKey: 'cascivo.docs.shell' })

/** Static docs routes, keyed by full path (every docs route lives under /docs). */
const DOCS_ROUTES: Record<string, ComponentType> = {
  '/docs': Home,
  '/docs/installation': InstallationPage,
  '/docs/getting-started': GettingStartedGuide,
  '/docs/components': ComponentsIndexPage,
  '/docs/api': ApiReferencePage,
  '/docs/keyboard': KeyboardReferencePage,
  '/docs/platform': PlatformPage,
  '/docs/faq': FaqPage,
  '/docs/changelog': ChangelogPage,
  '/docs/upgrading': UpgradingGuide,
  '/docs/ai': AiPage,
  '/docs/charts': ChartsPage,
  '/docs/editor': EditorPage,
  '/docs/email': EmailPage,
  '/docs/email/components': EmailComponentsPage,
  '/docs/flow': FlowPage,
  '/docs/playground': PlaygroundPage,
  '/docs/benchmarks': Benchmarks,
  '/docs/layouts': LayoutsPage,
  '/docs/directory': DirectoryPage,
  '/docs/marketplace': MarketplacePage,
  '/docs/context': ContextExplorerPage,
  '/docs/tokens': TokensPage,
  '/docs/icons': IconsPage,
  '/docs/why': WhyCascadePage,
  '/docs/parity': ParityPage,
  '/docs/migrating': MigratingPage,
  '/docs/brand': BrandPage,
  '/docs/guides': GuidesIndexPage,
  '/docs/cli': CliPage,
  '/docs/perf/data-table': PerfDataTable,
}

// Grouped so the sidebar scans as a handful of topics rather than one 30-item list.
const exploreGroups = [
  {
    label: 'Get started',
    icon: <Zap size={16} />,
    items: [
      { label: 'Installation', href: '/docs/installation' },
      { label: 'Getting Started', href: '/docs/getting-started' },
      // The single most useful page for a stuck adopter: right under Getting Started.
      { label: 'Troubleshooting', href: '/docs/guides/troubleshooting' },
      { label: 'Guides', href: '/docs/guides' },
      { label: 'Playground', href: '/docs/playground' },
      { label: 'FAQ', href: '/docs/faq' },
    ],
  },
  {
    label: 'Reference',
    icon: <Grid size={16} />,
    items: [
      { label: 'All components', href: '/docs/components' },
      { label: 'API reference', href: '/docs/api' },
      { label: 'Keyboard reference', href: '/docs/keyboard' },
      { label: 'CLI reference', href: '/docs/cli' },
      { label: 'Design Tokens', href: '/docs/tokens' },
      { label: 'Icons', href: '/docs/icons' },
      { label: 'Layouts', href: '/docs/layouts' },
      { label: 'Charts', href: '/docs/charts' },
      { label: 'Editor', href: '/docs/editor' },
      { label: 'Flow', href: '/docs/flow' },
      { label: 'Email', href: '/docs/email' },
      { label: 'Email components', href: '/docs/email/components' },
    ],
  },
  {
    label: 'AI & tooling',
    icon: <Server size={16} />,
    items: [
      { label: 'AI / MCP', href: '/docs/ai' },
      { label: 'Context Explorer', href: '/docs/context' },
      { label: 'Design tool', href: '/docs/guides/using-cascivo-design' },
      { label: 'Anti-slop UI', href: '/docs/guides/anti-slop-ui' },
      { label: 'cascivo-html', href: '/docs/guides/using-cascivo-html' },
      { label: 'cascivo-web', href: '/docs/guides/using-cascivo-web' },
      { label: 'cascivo-server', href: '/docs/guides/using-cascivo-server' },
      { label: 'cascivo-tui', href: '/docs/guides/using-cascivo-tui' },
      { label: 'Terminal font', href: '/docs/guides/using-cascivo-mono-in-the-terminal' },
      { label: 'cascivo-blitz', href: '/docs/guides/using-cascivo-blitz' },
    ],
  },
  {
    label: 'Ecosystem',
    icon: <Layers size={16} />,
    items: [
      { label: 'Directory', href: '/docs/directory' },
      { label: 'Marketplace', href: '/docs/marketplace' },
      { label: 'Migrating from shadcn', href: '/docs/migrating' },
      { label: 'Compared to StyleX', href: '/docs/guides/compared-to-stylex' },
      { label: 'Parity', href: '/docs/parity' },
    ],
  },
  {
    label: 'About',
    icon: <Check size={16} />,
    items: [
      { label: 'Why cascivo', href: '/docs/why' },
      { label: 'Built on the platform', href: '/docs/platform' },
      { label: 'Benchmarks', href: '/docs/benchmarks' },
      { label: 'Changelog', href: '/docs/changelog' },
      { label: 'Upgrading', href: '/docs/upgrading' },
      { label: 'Brand', href: '/docs/brand' },
    ],
  },
]

const CATEGORY_ICONS = {
  Inputs: <Edit size={16} />,
  Display: <Eye size={16} />,
  Overlay: <Bell size={16} />,
  Navigation: <MenuIcon size={16} />,
  Feedback: <AlertCircle size={16} />,
  Layout: <Layers size={16} />,
  Chart: <BarChart size={16} />,
}

/** Resolve the docs page component for the current path. */
function pageFor(path: string) {
  const Static = DOCS_ROUTES[path]
  if (Static) return <Static />
  if (path.startsWith('/docs/components/')) {
    // Registry names can contain a category prefix (e.g. `chart/area-chart`,
    // `layout/flex`, `block/login-page`), so the full remainder after the
    // prefix IS the name — do not split on `/` or slashed entries 404.
    const name = decodeURIComponent(path.slice('/docs/components/'.length).replace(/\/+$/, ''))
    // Keyed: component → component navigation mounts a fresh page that loads its own entry.
    return <ComponentPage key={name} name={name} />
  }
  if (path.startsWith('/docs/guides/')) {
    const slug = decodeURIComponent(path.slice('/docs/guides/'.length).replace(/\/+$/, ''))
    const moved = guideRoutes[slug]
    if (moved) return <GuideRedirect to={moved} />
    // Keyed: guide → guide navigation mounts a fresh page that loads its own HTML.
    return <GuidePage key={slug} slug={slug} />
  }
  if (path.startsWith('/docs/categories/')) {
    const category = decodeURIComponent(path.slice('/docs/categories/'.length).replace(/\/+$/, ''))
    return <CategoryPage category={category} />
  }
  if (path.startsWith('/docs/themes/')) {
    const theme = decodeURIComponent(path.slice('/docs/themes/'.length).replace(/\/+$/, ''))
    return <ThemePage theme={theme} />
  }
  return <DocsNotFound />
}

export function DocsApp() {
  useSignals()
  const nav = buildNav()
  const path = currentPath.value

  // Per-navigation side effects: update head + scroll the main pane to top.
  // The unified router (router.ts) handles link interception + view transitions.
  useSignalEffect(() => {
    const p = currentPath.value
    applyDocsSeo(p)
    document.getElementById('cascade-main')?.scrollTo(0, 0)
  })

  const sideNavItems = [
    ...exploreGroups.map((group) => ({
      label: group.label,
      icon: group.icon,
      items: group.items.map((item) => ({
        label: item.label,
        href: item.href,
        active: path === item.href,
      })),
    })),
    ...nav.map((group) => ({
      label: group.label,
      icon: CATEGORY_ICONS[group.label as keyof typeof CATEGORY_ICONS],
      items: group.items.map((item) => ({
        label: item.label,
        href: item.href,
        active: path === item.href,
      })),
    })),
  ]

  return (
    <AppFrame
      state={shell}
      // The single, app-wide navbar — identical to every marketing page.
      header={<Header />}
      sideNav={
        <SideNav
          items={sideNavItems}
          collapsed={shell.sideNavCollapsed.value}
          onCollapsedChange={(c) => {
            shell.sideNavCollapsed.value = c
          }}
        />
      }
    >
      {/* Mobile-only affordance to open the component rail (the navbar's own
          hamburger drives the primary nav drawer, so the sidenav needs its own). */}
      <button
        type="button"
        class="docs-nav-toggle"
        onClick={() => {
          shell.sideNavOpen.value = true
        }}
      >
        <MenuIcon size={16} /> Browse components
      </button>
      <div class="page">
        <Suspense fallback={<div class="doc-page" aria-busy="true" />}>{pageFor(path)}</Suspense>
      </div>
    </AppFrame>
  )
}
