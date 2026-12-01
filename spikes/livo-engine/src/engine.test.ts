/**
 * One suite, run once per engine (vite.config.ts projects): same compiled apps, same asserts.
 */
import { signal as preactSignal } from '@preact/signals-core'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { mountCounter } from './apps/island.tsx'
import { createSemantics } from './apps/semantics.tsx'
import { createTable } from './apps/table.tsx'
import { createTodo } from './apps/todomvc.tsx'
import { ReactCounter } from './island-react.ts'

const host = (): HTMLElement => document.body.appendChild(document.createElement('div'))
afterEach(() => {
  document.body.textContent = ''
})

const q = <E extends Element = HTMLElement>(el: ParentNode, sel: string): E => {
  const found = el.querySelector<E>(sel)
  if (!found) throw new Error(`no ${sel}`)
  return found
}
const enter = (input: HTMLInputElement, value: string): void => {
  input.value = value
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
}

describe(`engine ${__ENGINE__}`, () => {
  it('runs TodoMVC', () => {
    const el = host()
    const app = createTodo()
    const dispose = app.mount(el)
    expect(el.querySelector('.main')).toBeNull()
    const input = q<HTMLInputElement>(el, '.new-todo')
    enter(input, 'one')
    enter(input, 'two')
    enter(input, '  ')
    enter(input, 'three')
    expect([...el.querySelectorAll('.todo-list label')].map((l) => l.textContent)).toEqual([
      'one',
      'two',
      'three',
    ])
    expect(q(el, '.todo-count').textContent).toBe('3 items left')

    const toggles = el.querySelectorAll<HTMLInputElement>('.toggle')
    toggles[1]!.checked = true
    toggles[1]!.dispatchEvent(new Event('change', { bubbles: true }))
    expect(q(el, '.todo-count').textContent).toBe('2 items left')
    expect(el.querySelectorAll('.todo-list li.completed')).toHaveLength(1)

    q(el, '.filters a[href="#/active"]').click()
    expect(el.querySelectorAll('.todo-list li')).toHaveLength(2)
    q(el, '.filters a[href="#/all"]').click()

    q(el, '.todo-list li label').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    enter(q<HTMLInputElement>(el, '.todo-list li .edit'), 'uno')
    expect(el.querySelector('.edit')).toBeNull()
    expect(q(el, '.todo-list li label').textContent).toBe('uno')

    q(el, '.clear-completed').click()
    expect(el.querySelectorAll('.todo-list li')).toHaveLength(2)
    q(el, '.todo-list li .destroy').click()
    expect(q(el, '.todo-count').textContent).toBe('1 item left')

    const all = q<HTMLInputElement>(el, '.toggle-all')
    all.checked = true
    all.dispatchEvent(new Event('change', { bubbles: true }))
    expect(el.querySelector('.clear-completed')).not.toBeNull()
    q(el, '.clear-completed').click()
    expect(el.querySelector('.main')).toBeNull()
    dispose()
    expect(el.childNodes).toHaveLength(0)
  })

  it('runs the keyed table ops and keeps row nodes on swap', () => {
    const el = host()
    const t = createTable()
    const dispose = t.mount(el)
    t.ops.run(1000)
    const trs = (): HTMLTableRowElement[] => [...el.querySelectorAll('tr')]
    expect(trs()).toHaveLength(1000)
    expect(trs()[0]!.textContent).toBe(`1${t.rows.peek()[0]!.label.peek()}`)

    t.ops.update()
    expect(trs()[0]!.textContent).toMatch(/ !!!$/)
    expect(trs()[1]!.textContent).not.toMatch(/ !!!$/)
    expect(trs()[990]!.textContent).toMatch(/ !!!$/)

    const second = trs()[1]
    const last = trs()[998]
    t.ops.swap()
    expect(trs()[1]).toBe(last)
    expect(trs()[998]).toBe(second)
    expect(t.stats.cleanups).toBe(0)

    q(trs()[5]!, 'a').click()
    expect(el.querySelectorAll('tr.danger')).toHaveLength(1)
    expect(trs()[5]!.className).toBe('danger')

    t.ops.clear()
    expect(trs()).toHaveLength(0)
    expect(t.stats.cleanups).toBe(1000)
    dispose()
  })

  it('disposes every row on unmount: no subscription survives on a global signal', () => {
    const el = host()
    const t = createTable({ probe: true })
    for (let cycle = 0; cycle < 3; cycle++) {
      const dispose = t.mount(el)
      t.ops.run(500)
      dispose()
      expect(el.childNodes).toHaveLength(0)
      t.ops.clear()
    }
    expect(t.stats.cleanups).toBe(1500)
    const runs = t.stats.rowRuns
    t.ops.select(42)
    t.density.value = 'comfy'
    t.density.value = 'compact'
    expect(t.stats.rowRuns).toBe(runs)
  })

  it('honours context, Show disposal, error boundaries, batch and untrack', () => {
    const el = host()
    const s = createSemantics()
    const dispose = s.mount(el)
    expect([...el.querySelectorAll('.theme')].map((n) => n.textContent)).toEqual(['dark', 'light'])

    expect(el.querySelector('.branch')).not.toBeNull()
    s.open.value = false
    expect(el.querySelector('.branch')).toBeNull()
    expect(q(el, '.closed').textContent).toBe('closed')
    expect(s.stats.branchCleanups).toBe(1)
    s.open.value = true
    expect(el.querySelector('.branch')).not.toBeNull()

    expect(q(el, '.ok').textContent).toBe('fine')
    s.boom.value = true
    expect(q(el, '.reset').textContent).toBe('kaboom')
    s.boom.value = false
    q(el, '.reset').click()
    expect(q(el, '.ok').textContent).toBe('fine')

    const runs = s.stats.effectRuns
    s.setBoth(5, 6)
    expect(s.stats.effectRuns).toBe(runs + 1)
    const untrackedRuns = s.stats.untrackedRuns
    s.setB(7)
    expect(s.stats.untrackedRuns).toBe(untrackedRuns)

    dispose()
    expect(s.stats.rootCleanups).toBe(1)
    expect(s.stats.branchCleanups).toBe(2)
    const after = s.stats.effectRuns
    s.setBoth(1, 1)
    expect(s.stats.effectRuns).toBe(after)
  })

  it('shares one signal with a React 19 island, both ways', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const count = preactSignal(0)
    const livoEl = host()
    const reactEl = host()
    const disposeLivo = mountCounter(livoEl, count)
    const root = createRoot(reactEl)
    await act(async () => root.render(createElement(ReactCounter, { count })))
    expect(q(livoEl, 'output').textContent).toBe('0')
    expect(q(reactEl, 'output').textContent).toBe('0')

    await act(async () => q(reactEl, 'button').click())
    expect(count.value).toBe(1)
    expect(q(livoEl, 'output').textContent).toBe('1')

    await act(async () => q(livoEl, 'button').click())
    expect(count.value).toBe(2)
    expect(q(reactEl, 'output').textContent).toBe('2')

    disposeLivo()
    await act(async () => q(reactEl, 'button').click())
    expect(q(reactEl, 'output').textContent).toBe('3')
    await act(async () => root.unmount())
  })
})
