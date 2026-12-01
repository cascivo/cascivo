import {
  createComponent,
  createContext,
  createMemo,
  onCleanup,
  untrack,
  useContext,
} from 'solid-js'
import type { Component, JSX } from 'solid-js'
import type { PathParams, Route, Router as RouterType } from '../api.ts'
import { getBase, isOutsideBase, listen, location, setBase } from './history.ts'
import { compareSpecificity, compilePath, matchPath, type CompiledPath } from './match.ts'

export { location, navigate } from './history.ts'

export function route<P extends string>(
  path: P,
  opts: { component: (p: { params: PathParams<P> }) => JSX.Element },
): Route {
  return {
    path,
    // The pattern declares exactly these keys and matchPath fills every one of them.
    // A getter, so the component's reads of `params.id` stay tracked when the URL changes.
    component: (p) =>
      opts.component({
        get params() {
          return p.params as PathParams<P>
        },
      }),
  }
}

interface Internals {
  readonly compiled: readonly { route: Route; path: CompiledPath }[]
  readonly notFound: Component
}
const internals = new WeakMap<RouterType, Internals>()

export function createRouter(
  routes: Route[],
  opts: { base?: string; notFound?: Component } = {},
): RouterType {
  const base = opts.base ?? ''
  const router: RouterType = { routes, base: base === '/' ? '' : base.replace(/\/+$/, '') }
  internals.set(router, {
    compiled: routes
      .map((r) => ({ route: r, path: compilePath(r.path) }))
      .sort((a, b) => compareSpecificity(a.path, b.path)),
    notFound: opts.notFound ?? (() => 'Not found'),
  })
  return router
}

const Ctx = createContext<RouterType>()

export type Router = RouterType
export function Router(props: { router: Router }): JSX.Element {
  const router = untrack(() => props.router)
  // Before children render, so Link hrefs and the first match already see the base.
  const previous = getBase()
  setBase(router.base)
  // The base is module state: leaving it behind would break the next Router and bare Links.
  onCleanup(() => setBase(previous))
  onCleanup(listen())
  return createComponent(Ctx.Provider, {
    value: router,
    get children() {
      return createComponent(Outlet, {})
    },
  })
}

export const Outlet: Component = () => {
  const router = useContext(Ctx)
  const inner = router && internals.get(router)
  if (!inner) throw new Error('<Outlet> must render inside <Router>')
  const hit = createMemo(() => {
    const loc = location.value
    if (isOutsideBase(loc)) return { route: undefined, params: {} }
    const path = loc.path
    for (const c of inner.compiled) {
      const params = matchPath(c.path, path)
      if (params) return { route: c.route, params }
    }
    return { route: undefined, params: {} }
  })
  // Keyed on the route, not the params: /c/1 -> /c/2 keeps the component, and its `params`
  // getter changes underneath it. A different route disposes the old owner (its onCleanups run).
  const current = createMemo(() => hit().route)
  const view = createMemo(() => {
    const r = current()
    const component: Component<{ params: Record<string, string> }> = r
      ? r.component
      : inner.notFound
    return untrack(() =>
      component({
        get params() {
          return hit().params
        },
      }),
    )
  })
  return <>{view()}</>
}
