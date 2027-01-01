/**
 * Curated adopter-facing guides. `src` is the docs/ filename, `slug` the served name.
 *
 * One list for every surface a guide is published to: the raw `/docs/<slug>.md` mirror
 * (`generate.ts`), the rendered `/docs/guides/<slug>` pages (`apps/site`'s guides plugin) and
 * the sitemap. A guide added here appears on all three.
 *
 * `route` serves a guide at an existing docs URL instead of `/docs/guides/<slug>` — the guide
 * replaced a hand-built page there, and the URL is linked from too many places to move.
 *
 * `root` also writes the raw file to the site root (`/<slug>.md`): a short, stable URL for a guide
 * that people paste into agent prompts in projects that do not use cascivo.
 */
export const GUIDES: { src: string; slug: string; route?: string; root?: boolean }[] = [
  { src: 'GETTING-STARTED.md', slug: 'getting-started', route: '/docs/getting-started' },
  { src: 'UPGRADING.md', slug: 'upgrading', route: '/docs/upgrading' },
  { src: 'THEMING.md', slug: 'theming' },
  { src: 'HEADLESS.md', slug: 'headless' },
  { src: 'COMPATIBILITY.md', slug: 'compatibility' },
  { src: 'TOKENS.md', slug: 'tokens' },
  { src: 'RECIPE-DASHBOARD.md', slug: 'recipe-dashboard' },
  { src: 'RECIPE-EMAIL.md', slug: 'recipe-email' },
  { src: 'RECIPE-PAYMENTS.md', slug: 'recipe-payments' },
  { src: 'RECIPE-SOCIAL.md', slug: 'recipe-social' },
  { src: 'EMAIL-PRIMITIVES.md', slug: 'email-primitives' },
  { src: 'EMAIL-CLIENT-SUPPORT.md', slug: 'email-client-support' },
  { src: 'MIGRATING-FROM-SHADCN.md', slug: 'migrating-from-shadcn' },
  { src: 'COMPARED-TO-STYLEX.md', slug: 'compared-to-stylex' },
  { src: 'ENTERPRISE-READINESS.md', slug: 'enterprise-readiness' },
  { src: 'AI-RULES.md', slug: 'ai-rules' },
  { src: 'MACHINE-MODE.md', slug: 'machine-mode' },
  { src: 'TROUBLESHOOTING.md', slug: 'troubleshooting' },
  { src: 'TESTING.md', slug: 'testing' },
  { src: 'I18N.md', slug: 'i18n' },
  { src: 'FORMS.md', slug: 'forms' },
  { src: 'DATA-TABLE-SERVER.md', slug: 'data-table-server' },
  { src: 'USING-WITH-A-ROUTER.md', slug: 'using-with-a-router' },
  { src: 'USING-WITH-NEXTJS.md', slug: 'using-with-nextjs' },
  { src: 'USING-WITH-VITE-SSR.md', slug: 'using-with-vite-ssr' },
  { src: 'USING-WITH-TAILWIND.md', slug: 'using-with-tailwind' },
  { src: 'USING-WITH-PREACT.md', slug: 'using-with-preact' },
  { src: 'USING-WITH-ASTRO.md', slug: 'using-with-astro' },
  { src: 'USING-WITH-GHOST.md', slug: 'using-with-ghost' },
  { src: 'CONTRACT.md', slug: 'contract' },
  { src: 'USING-CASCIVO-DESIGN.md', slug: 'using-cascivo-design' },
  { src: 'design-eval.md', slug: 'design-eval' },
  { src: 'ANTI-SLOP-UI.md', slug: 'anti-slop-ui', root: true },
  { src: 'ANTI-SLOP-UI-RESEARCH.md', slug: 'anti-slop-ui-research' },
  { src: 'USING-CASCIVO-HTML.md', slug: 'using-cascivo-html' },
  { src: 'USING-CASCIVO-WEB.md', slug: 'using-cascivo-web' },
  { src: 'USING-CASCIVO-SERVER.md', slug: 'using-cascivo-server' },
  { src: 'USING-HTMX-SOLID.md', slug: 'using-htmx-solid' },
  { src: 'COMPARE-REACT-VS-HTMX-SOLID.md', slug: 'compare-react-vs-htmx-solid' },
  { src: 'USING-CASCIVO-TUI.md', slug: 'using-cascivo-tui' },
  {
    src: 'USING-CASCIVO-MONO-IN-THE-TERMINAL.md',
    slug: 'using-cascivo-mono-in-the-terminal',
  },
  { src: 'USING-CASCIVO-MATH.md', slug: 'using-cascivo-math' },
  { src: 'USING-CASCIVO-BLITZ.md', slug: 'using-cascivo-blitz' },
  { src: 'STYLING-INTERNALS.md', slug: 'styling-internals' },
  { src: 'MOTION.md', slug: 'motion' },
  { src: 'CSS-LAYERS-PITFALL.md', slug: 'css-layers-pitfall' },
  { src: 'THIRD-PARTY-CSS.md', slug: 'third-party-css' },
  { src: 'USING-WITH-STRICT-ESLINT.md', slug: 'using-with-strict-eslint' },
]
