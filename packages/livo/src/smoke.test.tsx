import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { describe, expect, expectTypeOf, it } from 'vitest'
import type { Form, PathParams } from './index.ts'

describe('livo smoke', () => {
  it('renders and updates through vite-plugin-solid', () => {
    const [count, setCount] = createSignal(1)
    const el = document.createElement('div')
    const dispose = render(() => <p>{count()}</p>, el)
    expect(el.textContent).toBe('1')
    setCount(2)
    expect(el.textContent).toBe('2')
    dispose()
  })
  it('types', () => {
    expectTypeOf<PathParams<'/c/:id'>>().toEqualTypeOf<{ id: string }>()
    const probe = (f: Form<{ '~standard': never } & { readonly '~standard': any }>) => (
      <input {...f.field('x').input} />
    )
    expect(typeof probe).toBe('function')
  })
})
