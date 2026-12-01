import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { route } from './router/router.tsx'
import { renderRoute } from './testing.ts'

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('renderRoute', () => {
  it('mounts at the path, stubs fetch for the duration and flushes', async () => {
    const original = globalThis.fetch
    function Detail(props: { params: { id: string } }) {
      const [name, setName] = createSignal('…')
      void fetch(`/api/${props.params.id}`)
        .then((r) => r.json() as Promise<{ name: string }>)
        .then((b) => setName(b.name))
      return <p>{name()}</p>
    }
    const r = renderRoute('/c/5', {
      routes: [route('/c/:id', { component: (p) => <Detail params={p.params} /> })],
      fetch: async (input) => Response.json({ name: `got ${String(input)}` }),
    })
    expect(window.location.pathname).toBe('/c/5')
    expect(r.el.isConnected).toBe(true)
    expect(r.el.textContent).toBe('…')
    expect(globalThis.fetch).not.toBe(original)
    await r.flush()
    expect(r.el.textContent).toBe('got /api/5')
    r.dispose()
    expect(globalThis.fetch).toBe(original)
    expect(r.el.isConnected).toBe(false)
  })

  it('supports a base', () => {
    const r = renderRoute('/app/x', {
      base: '/app',
      routes: [route('/x', { component: () => <p>x</p> })],
    })
    expect(r.el.textContent).toBe('x')
    r.dispose()
  })
})
