import { chartCount, themeCount } from './figures'

interface Tile {
  title: string
  body: string
  tag: string
  href: string
}

// Eleven tiles, each ending in a mono receipt link to the page that proves it. This band
// replaced four full sections (email, machine mode, templates, the five differences):
// each still has its own page, and the landing only needs to show that it exists.
const TILES: Tile[] = [
  {
    title: 'Charts',
    body: `${chartCount} chart types with no dependencies. Keyboard-navigable points and a hidden data table for screen readers.`,
    tag: '@cascivo/charts',
    href: '/charts',
  },
  {
    title: 'Email',
    body: `Transactional mail in the same ${themeCount} themes, resolved to plain sRGB and checked against the Can I email matrix.`,
    tag: '@cascivo/email',
    href: '/docs/email',
  },
  {
    title: 'Flow and editor',
    body: 'Node graphs with pan, zoom and a minimap, and a code editor built on a native textarea. Same tokens, same themes.',
    tag: 'flow · editor',
    href: '/docs/flow',
  },
  {
    title: 'Formulas',
    body: 'Cascivo Math is a font for MathML that matches Cascivo Sans. Roots and brackets grow with the formula, and the browser does the layout without a script.',
    tag: 'cascivo math',
    href: '/cascivo-math',
  },
  {
    title: 'Uses the browser',
    body: 'Menus and dialogs sit on native <dialog> and the Popover API — no positioning library, no JavaScript focus trap.',
    tag: 'platform css',
    href: '/modern-css',
  },
  {
    title: 'Upgrades you keep',
    body: 'cascivo update merges upstream fixes into the code you edited. doctor --drift reports what changed under you.',
    tag: 'cascivo update',
    href: '/docs/upgrading',
  },
  {
    title: 'Works with the shadcn CLI',
    body: 'Every component is also published in the shadcn registry format, so npx shadcn add can install it.',
    tag: 'registry interop',
    href: '/docs/parity',
  },
  {
    title: 'Agents operate the UI',
    body: 'Render any view as Markdown or a JSON snapshot, then let an agent act on it through WebMCP tools you gate with allow.',
    tag: 'machine mode · registerViewTools',
    href: '/docs/machine-mode.md',
  },
  {
    title: 'Operational dashboards',
    body: 'Alerts with a five-step severity model that flash on one shared clock, plus gauges, compass roses and bullets with setpoints and recommended ranges.',
    tag: 'alert-list · compass-rose',
    href: '/docs/components/alert-list',
  },
  {
    title: 'Night theme and dimming',
    body: 'A red-amber night-vision theme with no blue, and a brightness control that dims it in steps while keeping text at WCAG AA.',
    tag: 'night · brightness-control',
    href: '/docs/themes/night',
  },
  {
    title: 'Templates',
    body: 'Whole-page starting points — dashboard, auth, landing — that install like a component and are yours to edit.',
    tag: '@cascivo/dashboard',
    href: '/docs/marketplace',
  },
]

export function PosterBreadth() {
  return (
    <section className="pg-section" id="beyond" aria-label="Beyond components">
      <div className="pg-pad pg-head">
        <h2 className="pg-display pg-display--section">More than components</h2>
        <p className="pg-eyebrow">07 / beyond components</p>
      </div>
      <div className="pg-tiles pg-tiles--lead">
        {TILES.map((t, i) => (
          <div key={t.title} className="pg-pad pg-diff">
            <p className="pg-diff-num">{String(i + 1).padStart(2, '0')}</p>
            <h3 className="pg-display pg-display--tile">{t.title}</h3>
            <p className="pg-body">{t.body}</p>
            <a className="pg-diff-tag" href={t.href}>
              {t.tag}
            </a>
          </div>
        ))}
      </div>
    </section>
  )
}
