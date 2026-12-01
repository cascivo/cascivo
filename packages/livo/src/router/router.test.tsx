import { onCleanup, onMount } from 'solid-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '../runtime.ts'
import { Link } from './link.tsx'
import { compareSpecificity, compilePath, matchPath } from './match.ts'
import { createRouter, location, navigate, route, Router } from './router.tsx'

// jsdom traverses history asynchronously; the router's popstate listener was added first, so it has run when ours does.
const back = (): Promise<void> =>
  new Promise((r) => {
    window.addEventListener('popstate', () => r(), { once: true })
    window.history.back()
  })
const host = (): HTMLElement => document.body.appendChild(document.createElement('div'))

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  document.body.textContent = ''
})

describe('match', () => {
  it('extracts and decodes params, splat, rejects bad escapes', () => {
    expect(matchPath(compilePath('/c/:id'), '/c/a%20b')).toEqual({ id: 'a b' })
    expect(matchPath(compilePath('/files/*'), '/files/a/b')).toEqual({ '*': 'a/b' })
    expect(matchPath(compilePath('/files/*'), '/files')).toEqual({ '*': '' })
    expect(matchPath(compilePath('/c/:id'), '/c/%E0')).toBeNull()
    expect(matchPath(compilePath('/c/:id'), '/c/1/2')).toBeNull()
  })
  it('orders static before param before splat', () => {
    const order = ['/c/*', '/c/:id', '/c/new'].map(compilePath).sort(compareSpecificity)
    expect(order.map((c) => c.pattern)).toEqual(['/c/new', '/c/:id', '/c/*'])
  })
})

const text = (name: string) => () => <p class={name}>{name}</p>

function app(base?: string) {
  return createRouter(
    [
      route('/', { component: () => <Link to="/c/7">go</Link> }),
      route('/c/:id', { component: (p) => <p class="detail">{p.params.id}</p> }),
      route('/c/new', { component: text('new') }),
      route('/c/*', { component: (p) => <p class="rest">{p.params['*']}</p> }),
    ],
    base === undefined ? {} : { base },
  )
}

describe('router', () => {
  it('matches by precedence and passes params', () => {
    window.history.replaceState(null, '', '/c/new')
    const el = host()
    const dispose = render(() => <Router router={app()} />, el)
    expect(el.querySelector('.new')?.textContent).toBe('new')
    navigate('/c/42')
    // `:id` must win over `*`: the markup differs per route, so a splat match would fail here.
    expect(el.querySelector('.detail')?.textContent).toBe('42')
    expect(el.querySelector('.rest')).toBeNull()
    navigate('/c/42/x/y')
    expect(el.querySelector('.rest')?.textContent).toBe('42/x/y')
    expect(el.querySelector('.detail')).toBeNull()
    dispose()
  })

  it('deep link renders and unknown paths render notFound', () => {
    window.history.replaceState(null, '', '/c/9')
    const el = host()
    const dispose = render(() => <Router router={app()} />, el)
    expect(el.textContent).toBe('9')
    navigate('/nope/1')
    expect(el.textContent).toBe('Not found')
    dispose()
    const el2 = host()
    const d2 = render(
      () => <Router router={createRouter([], { notFound: () => <h1 class="nf">custom</h1> })} />,
      el2,
    )
    expect(el2.querySelector('.nf')?.textContent).toBe('custom')
    d2()
  })

  it('Link click pushes state; params update without remount', () => {
    const el = host()
    const dispose = render(() => <Router router={app()} />, el)
    const before = window.history.length
    const a = el.querySelector('a')!
    expect(a.getAttribute('href')).toBe('/c/7')
    a.click()
    expect(window.location.pathname).toBe('/c/7')
    expect(window.history.length).toBe(before + 1)
    expect(location.value.path).toBe('/c/7')
    expect(el.textContent).toBe('7')
    dispose()
  })

  it('Link leaves modified, non-left, targeted, download and prevented clicks native', () => {
    const el = host()
    const dispose = render(
      () => (
        <Router
          router={createRouter([
            route('/', {
              component: () => (
                <div>
                  <Link to="/x" class="plain" aria-current="page">
                    p
                  </Link>
                  <Link to="/x" class="blank" target="_blank">
                    b
                  </Link>
                  <Link to="/x" class="dl" download="">
                    d
                  </Link>
                  <Link to="/x" class="prevented" onClick={(e) => e.preventDefault()}>
                    v
                  </Link>
                </div>
              ),
            }),
          ])}
        />
      ),
      el,
    )
    const click = (sel: string, init: MouseEventInit = {}): MouseEvent => {
      const ev = new MouseEvent('click', { bubbles: true, cancelable: true, ...init })
      // Stop jsdom from "navigating" an anchor the router left alone.
      document.addEventListener('click', (e) => e.preventDefault(), { once: true })
      el.querySelector(sel)!.dispatchEvent(ev)
      return ev
    }
    const p = el.querySelector('.plain')!
    expect(p.getAttribute('aria-current')).toBe('page')
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      click('.plain', init)
      expect(window.location.pathname).toBe('/')
    }
    click('.blank')
    click('.dl')
    click('.prevented')
    expect(window.location.pathname).toBe('/')
    const ev = click('.plain')
    expect(ev.defaultPrevented).toBe(true)
    expect(window.location.pathname).toBe('/x')
    dispose()
  })

  it('Back restores the previous route (popstate)', async () => {
    const el = host()
    const dispose = render(() => <Router router={app()} />, el)
    navigate('/c/1')
    navigate('/c/2')
    expect(el.textContent).toBe('2')
    await back()
    expect(el.textContent).toBe('1')
    await back()
    expect(el.querySelector('a')?.textContent).toBe('go')
    dispose()
  })

  it('replace does not add a history entry', () => {
    const el = host()
    const dispose = render(() => <Router router={app()} />, el)
    const n = window.history.length
    navigate('/c/3', { replace: true })
    expect(window.history.length).toBe(n)
    expect(el.textContent).toBe('3')
    dispose()
  })

  it('base prefixes hrefs, pushes and strips', async () => {
    window.history.replaceState(null, '', '/app/')
    const el = host()
    const dispose = render(() => <Router router={app('/app')} />, el)
    const a = el.querySelector('a')!
    expect(a.getAttribute('href')).toBe('/app/c/7')
    a.click()
    expect(window.location.pathname).toBe('/app/c/7')
    expect(location.value.path).toBe('/c/7')
    expect(el.textContent).toBe('7')
    await back()
    expect(el.querySelector('a')).not.toBeNull()
    dispose()
  })

  it('does not leak after 100 navigations: every route owner is disposed', () => {
    let mounts = 0
    let cleanups = 0
    const probe = (name: string) => () => {
      mounts++
      onMount(() => {})
      onCleanup(() => cleanups++)
      return <p>{name}</p>
    }
    const router = createRouter([
      route('/a', { component: probe('a') }),
      route('/b', { component: probe('b') }),
    ])
    window.history.replaceState(null, '', '/a')
    const el = host()
    const dispose = render(() => <Router router={router} />, el)
    for (let i = 0; i < 100; i++) navigate(i % 2 === 0 ? '/b' : '/a')
    expect(mounts).toBe(101)
    expect(mounts - cleanups).toBe(1)
    expect(el.childNodes.length).toBeLessThanOrEqual(2)
    dispose()
    expect(cleanups).toBe(mounts)
  })

  it('Link leaves external URLs native and does not prefix the base', () => {
    window.history.replaceState(null, '', '/app/')
    const el = host()
    const dispose = render(
      () => (
        <Router
          router={createRouter(
            [
              route('/', {
                component: () => (
                  <div>
                    <Link to="https://example.com/x" class="abs">
                      a
                    </Link>
                    <Link to="//example.com/x" class="proto">
                      p
                    </Link>
                    <Link to="mailto:a@b.c" class="mail">
                      m
                    </Link>
                  </div>
                ),
              }),
            ],
            { base: '/app' },
          )}
        />
      ),
      el,
    )
    expect(el.querySelector('.abs')!.getAttribute('href')).toBe('https://example.com/x')
    expect(el.querySelector('.proto')!.getAttribute('href')).toBe('//example.com/x')
    expect(el.querySelector('.mail')!.getAttribute('href')).toBe('mailto:a@b.c')
    for (const sel of ['.abs', '.proto', '.mail']) {
      const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
      document.addEventListener('click', (e) => e.preventDefault(), { once: true })
      el.querySelector(sel)!.dispatchEvent(ev)
      // Our handler ran first (target phase); it must not have prevented the default itself.
      expect(window.location.pathname).toBe('/app/')
    }
    const push = vi.spyOn(window.history, 'pushState')
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
    let seenPrevented = true
    el.querySelector('.abs')!.addEventListener('click', (e) => (seenPrevented = e.defaultPrevented))
    el.querySelector('.abs')!.dispatchEvent(ev)
    expect(seenPrevented).toBe(false)
    expect(push).not.toHaveBeenCalled()
    push.mockRestore()
    dispose()
  })

  it('navigate() with an external URL leaves pushState alone', () => {
    const push = vi.spyOn(window.history, 'pushState')
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    navigate('https://example.com/x')
    navigate('//example.com/y', { replace: true })
    expect(push).not.toHaveBeenCalled()
    expect(window.location.pathname).toBe('/')
    push.mockRestore()
    err.mockRestore()
  })

  it('Link honours the [handler, data] onClick tuple', () => {
    const seen: [string, string][] = []
    const el = host()
    const dispose = render(
      () => (
        <Router
          router={createRouter([
            route('/', {
              component: () => (
                <Link
                  to="/x"
                  onClick={[(d: string, e: MouseEvent) => seen.push([d, e.type]), 'data']}
                >
                  t
                </Link>
              ),
            }),
          ])}
        />
      ),
      el,
    )
    el.querySelector('a')!.click()
    expect(seen).toEqual([['data', 'click']])
    expect(window.location.pathname).toBe('/x')
    dispose()
  })

  it('a path outside base renders notFound', () => {
    // Un-stripped, `/c/7` would match the route: only the base check can reject it.
    window.history.replaceState(null, '', '/c/7')
    const el = host()
    const dispose = render(
      () => (
        <Router
          router={createRouter([route('/c/:id', { component: text('hit') })], {
            base: '/app',
            notFound: () => <p class="nf">nf</p>,
          })}
        />
      ),
      el,
    )
    expect(el.querySelector('.hit')).toBeNull()
    expect(el.querySelector('.nf')).not.toBeNull()
    navigate('/c/7')
    expect(window.location.pathname).toBe('/app/c/7')
    expect(el.querySelector('.hit')).not.toBeNull()
    // `/application` is not inside `/app` either.
    window.history.pushState(null, '', '/application/c/7')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(el.querySelector('.hit')).toBeNull()
    expect(el.querySelector('.nf')).not.toBeNull()
    dispose()
  })

  it('base does not leak past unmount; sequential routers use their own base', () => {
    const mk = (base: string) =>
      createRouter([route('/', { component: () => <Link to="/c/1">go</Link> })], { base })
    window.history.replaceState(null, '', '/a/')
    const el = host()
    const d1 = render(() => <Router router={mk('/a')} />, el)
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/a/c/1')
    d1()
    el.textContent = ''
    // With the old base leaked, `/b/` would be seen as outside `/a` and render notFound.
    window.history.replaceState(null, '', '/b/')
    const d2 = render(() => <Router router={mk('/b')} />, el)
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/b/c/1')
    d2()
    expect(location.value.path).toBe('/b/')
    // A Link outside any Router has no base.
    const el2 = host()
    const d3 = render(() => <Link to="/z">z</Link>, el2)
    expect(el2.querySelector('a')!.getAttribute('href')).toBe('/z')
    d3()
  })
})
