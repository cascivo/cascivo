import { createComponent } from 'solid-js'
import type { Route } from './api.ts'
import { render } from './runtime.ts'
import { createRouter, Router } from './router/router.tsx'

export interface RenderedRoute {
  el: HTMLElement
  /** Unmount, restore `fetch` and remove the element. */
  dispose: () => void
  /** Let pending fetches and queries settle. */
  flush: () => Promise<void>
}

type Fetch = typeof globalThis.fetch

/** Wait for microtasks and a few timer turns, so a stubbed fetch and what chains on it resolve. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await Promise.resolve()
    await new Promise<void>((r) => setTimeout(r, 0))
  }
}

/**
 * Mount a router at `path` (pushState) in a fresh attached element, with `fetch` stubbed for
 * the duration. `path` is the full browser path, so include `base` when you pass one.
 */
export function renderRoute(
  path: string,
  opts: { routes: Route[]; fetch?: Fetch; base?: string },
): RenderedRoute {
  const original = globalThis.fetch
  if (opts.fetch) globalThis.fetch = opts.fetch
  window.history.pushState(null, '', path)
  const el = document.body.appendChild(document.createElement('div'))
  const router = createRouter(opts.routes, opts.base === undefined ? {} : { base: opts.base })
  const unmount = render(() => createComponent(Router, { router }), el)
  return {
    el,
    flush,
    dispose() {
      unmount()
      el.remove()
      globalThis.fetch = original
    },
  }
}

export { fakeRoom } from './fake-room.ts'
