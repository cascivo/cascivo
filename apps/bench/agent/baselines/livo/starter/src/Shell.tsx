'use client'
import { AppShell, ShellHeader, SideNav, type SideNavItem } from '@cascivo/react'
import type { ReactNode } from 'react'

import '@cascivo/themes/light.css'
// No '@cascivo/react/styles.css' here. On a bundler build each component imports its
// own CSS, so you ship exactly what you use — this app emits well under 100 kB of entry
// CSS instead of the ~273 kB aggregate sheet. Import the aggregate ONLY if you drop the
// bundler (CDN / single-file setup). See https://cascivo.com/docs/getting-started.md
// The theme import above is always required — themes are never automatic.

export interface ShellProps {
  /** Side-nav entries. Use `href` for a routed app, `onClick` for local state. */
  navItems: SideNavItem[]
  children: ReactNode
}

/**
 * App shell: header + side nav + a content slot.
 *
 * Adding a router? Keep this file. Delete `App.tsx` and `src/sections/`, render
 * `<Shell navItems={…}>` from your root route's layout with your `<Outlet />` as children,
 * and give each nav item an `href` instead of an `onClick`.
 *
 * For those hrefs to become real router links, call `setLinkComponent` ONCE at startup in
 * `main.tsx` — see the "Adding a router" section of README.md for the exact snippet, or
 * https://cascivo.com/docs/using-with-a-router.md for the full recipe.
 */
export function Shell({ navItems, children }: ShellProps) {
  return (
    <AppShell header={<ShellHeader brand={{ name: 'App' }} />} nav={<SideNav items={navItems} />}>
      {children}
    </AppShell>
  )
}
