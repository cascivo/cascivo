import { createSignal } from 'solid-js'
import type { Derived } from '../api.ts'

interface Loc {
  path: string
  search: URLSearchParams
}

// Module-level on purpose: `location` and `navigate` are free functions, so the one browser
// history they describe is one signal. A Router sets `base` and listens for popstate.
let base = ''

const inside = (pathname: string): boolean =>
  !base || pathname === base || pathname.startsWith(`${base}/`)

// A flag on the Loc would change the public `location` type; a WeakSet keeps it out of sight.
const outside = new WeakSet<Loc>()
/** True when the URL this location came from is not under the router's `base`. */
export const isOutsideBase = (loc: Loc): boolean => outside.has(loc)

const read = (): Loc => {
  if (typeof window === 'undefined') return { path: '/', search: new URLSearchParams() }
  const { pathname, search } = window.location
  const loc: Loc = {
    path: base && inside(pathname) ? pathname.slice(base.length) || '/' : pathname,
    search: new URLSearchParams(search),
  }
  if (!inside(pathname)) outside.add(loc)
  return loc
}

const [get, set] = createSignal(read())

export const location: Derived<Loc> = {
  get value() {
    return get()
  },
  peek: () => get(),
}

/** Re-read the browser URL; an unchanged URL keeps the same object so nothing reruns. */
export function sync(): void {
  const next = read()
  const cur = get()
  if (
    next.path !== cur.path ||
    next.search.toString() !== cur.search.toString() ||
    outside.has(next) !== outside.has(cur)
  )
    set(next)
}

export function setBase(b: string): void {
  base = b === '/' ? '' : b.replace(/\/+$/, '')
  sync()
}

/** A scheme (`https:`, `mailto:`) or a protocol-relative `//host`: the browser's, not ours. */
export const isExternal = (to: string): boolean =>
  /^[a-z][a-z0-9+.-]*:/i.test(to) || to.startsWith('//')

/** The `href` for `to`: app paths get the base, external URLs stay as written. */
export const hrefFor = (to: string): string =>
  to.startsWith('/') && !isExternal(to) ? base + to : to
export const getBase = (): string => base

/** Start following back/forward; returns the unsubscribe. */
export function listen(): () => void {
  window.addEventListener('popstate', sync)
  return () => window.removeEventListener('popstate', sync)
}

export function navigate(to: string, opts: { replace?: boolean } = {}): void {
  if (isExternal(to)) {
    // pushState would throw cross-origin, and a full navigation is what the caller means.
    window.location.assign(to)
    return
  }
  const url = hrefFor(to)
  if (opts.replace) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)
  sync()
}
