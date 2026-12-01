# app

A [cascivo](https://cascivo.com) app — Vite + React + TypeScript, pre-wired with
the cascivo app shell, side navigation, and the `light` theme.

## Develop

```sh
npm install
npm run dev
```

## Structure

- `src/Shell.tsx` — the app shell (header + side nav + content slot). Router-agnostic.
- `src/App.tsx` — nav items and which section is showing
- `src/sections/` — one component per nav item

Add more components with `npx cascivo add <component>`.

## Adding a router

This app switches sections with a signal, not a router. To add one (React Router,
TanStack Router, …):

1. **Keep `src/Shell.tsx`.** Delete `src/App.tsx` and `src/sections/`.
2. Render `<Shell navItems={…}>` from your root route's layout, with your `<Outlet />`
   as its children.
3. Give each nav item an `href` instead of `onClick`.
4. Register your router's Link **once** at startup, in `src/main.tsx`:

```tsx
import { setLinkComponent } from '@cascivo/react'
import type { LinkComponentProps } from '@cascivo/react'
import { Link } from 'react-router'

setLinkComponent(({ href, ...rest }: LinkComponentProps) => <Link to={href ?? '#'} {...rest} />)
```

That one call makes `SideNav`, `ShellHeader` and `Breadcrumb` render real router links.
Links you write in page content use `<Link asChild>` instead — two kinds of link, two
mechanisms. Full recipe: https://cascivo.com/docs/using-with-a-router.md

## Share a preview

No Cloudflare account needed. Run `npm run build`, then either:

- drag the `dist/` folder onto [Cloudflare Drop](https://www.cloudflare.com/drop/), or
- from a terminal: `npx wrangler deploy --temporary --assets dist --name app --compatibility-date 2026-09-01`

Either way you get a public URL that lasts 60 minutes. Sign in to Cloudflare within that hour
to keep it.

> Bake-off note: this starter is the cascivo scaffold (`cascivo create app --yes`, no `.mcp.json`),
> a placeholder for livo. The livo MVP's starter replaces it before any session runs. See
> `src/bakeoff/sessions/README.md`.
