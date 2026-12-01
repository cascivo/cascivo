import { signal as preactSignal } from '@preact/signals-core'
import { createRenderEffect } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import {
  batch,
  computed,
  ErrorBoundary,
  For,
  Match,
  onCleanup,
  onMount,
  render,
  shared,
  Show,
  signal,
  Switch,
  untrack,
} from './runtime.ts'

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

describe('signal / computed', () => {
  it('reads, writes and peeks; computed is derived and peekable', () => {
    const a = signal(1)
    const d = computed(() => a.value * 2)
    expect(d.peek()).toBe(2)
    a.value = 4
    expect(d.value).toBe(8)
    expect(a.peek()).toBe(4)
  })
  it('stores function values as values, not updaters', () => {
    const f = signal<() => number>(() => 1)
    f.value = () => 2
    expect(f.peek()()).toBe(2)
  })
})

describe('TodoMVC', () => {
  interface Todo {
    id: number
    title: ReturnType<typeof signal<string>>
    done: ReturnType<typeof signal<boolean>>
  }
  function createTodo() {
    let nextId = 1
    const todos = signal<Todo[]>([])
    const filter = signal<'all' | 'active' | 'completed'>('all')
    const remaining = computed(() => todos.value.filter((t) => !t.done.value).length)
    const visible = computed(() => {
      const f = filter.value
      return todos.value.filter((t) => f === 'all' || (f === 'active') === !t.done.value)
    })
    const destroy = (todo: Todo): void => {
      todos.value = todos.peek().filter((t) => t !== todo)
    }
    function Item(props: { todo: Todo }) {
      const todo = props.todo
      const editing = signal(false)
      return (
        <li class={`${todo.done.value ? 'completed' : ''}`}>
          <input
            class="toggle"
            type="checkbox"
            checked={todo.done.value}
            onChange={(e) => (todo.done.value = e.currentTarget.checked)}
          />
          <label onDblClick={() => (editing.value = true)}>{todo.title.value}</label>
          <button class="destroy" onClick={() => destroy(todo)} />
          <Show when={editing.value}>
            <input
              class="edit"
              value={todo.title.peek()}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                editing.value = false
                todo.title.value = e.currentTarget.value
              }}
            />
          </Show>
        </li>
      )
    }
    function App() {
      return (
        <section>
          <input
            class="new-todo"
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              const v = e.currentTarget.value.trim()
              if (v) {
                todos.value = [
                  ...todos.peek(),
                  { id: nextId++, title: signal(v), done: signal(false) },
                ]
              }
              e.currentTarget.value = ''
            }}
          />
          <Show when={todos.value.length > 0}>
            <ul class="todo-list">
              <For each={visible.value}>{(t) => <Item todo={t} />}</For>
            </ul>
            <span class="todo-count">
              {remaining.value} {remaining.value === 1 ? 'item' : 'items'} left
            </span>
            <a
              href="#/active"
              class="active"
              onClick={(e) => {
                e.preventDefault()
                filter.value = 'active'
              }}
            >
              active
            </a>
            <Show when={todos.value.length > remaining.value}>
              <button
                class="clear"
                onClick={() => (todos.value = todos.peek().filter((t) => !t.done.peek()))}
              >
                clear
              </button>
            </Show>
          </Show>
        </section>
      )
    }
    return { mount: (el: Element) => render(() => <App />, el) }
  }

  it('adds, toggles, filters, edits, destroys and clears', () => {
    const el = host()
    const dispose = createTodo().mount(el)
    expect(el.querySelector('.todo-list')).toBeNull()
    const input = q<HTMLInputElement>(el, '.new-todo')
    for (const t of ['one', 'two', '  ', 'three']) enter(input, t)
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
    q(el, '.active').click()
    expect(el.querySelectorAll('.todo-list li')).toHaveLength(2)
    q(el, '.todo-list label').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    enter(q<HTMLInputElement>(el, '.edit'), 'uno')
    expect(el.querySelector('.edit')).toBeNull()
    expect(q(el, '.todo-list label').textContent).toBe('uno')
    q(el, '.clear').click()
    q(el, '.destroy').click()
    expect(q(el, '.todo-count').textContent).toBe('1 item left')
    dispose()
    expect(el.childNodes).toHaveLength(0)
  })
})

describe('keyed table', () => {
  it('keeps row nodes on swap and disposes every row on clear and unmount', () => {
    let cleanups = 0
    let rowRuns = 0
    const density = signal<'compact' | 'comfy'>('compact')
    const rows = signal(Array.from({ length: 1000 }, (_, id) => ({ id, label: signal(`r${id}`) })))
    const selected = signal(-1)
    function Row(props: { row: { id: number; label: { value: string } } }) {
      onCleanup(() => cleanups++)
      return (
        <tr
          class={(rowRuns++, selected.value === props.row.id ? 'danger' : '')}
          data-d={density.value}
        >
          <td>{props.row.id}</td>
          <td>
            <a onClick={() => (selected.value = props.row.id)}>{props.row.label.value}</a>
          </td>
        </tr>
      )
    }
    const el = host()
    const dispose = render(
      () => (
        <table>
          <tbody>
            <For each={rows.value}>{(r) => <Row row={r} />}</For>
          </tbody>
        </table>
      ),
      el,
    )
    const trs = (): HTMLTableRowElement[] => [...el.querySelectorAll('tr')]
    expect(trs()).toHaveLength(1000)
    batch(() => {
      for (const r of rows.peek()) if (r.id % 10 === 0) r.label.value += ' !'
    })
    expect(trs()[0]!.textContent).toMatch(/ !$/)
    expect(trs()[1]!.textContent).not.toMatch(/ !$/)

    const second = trs()[1]
    const last = trs()[998]
    const next = rows.peek().slice()
    ;[next[1], next[998]] = [next[998]!, next[1]!]
    rows.value = next
    expect(trs()[1]).toBe(last)
    expect(trs()[998]).toBe(second)
    expect(cleanups).toBe(0)

    q(trs()[5]!, 'a').click()
    expect(el.querySelectorAll('tr.danger')).toHaveLength(1)
    rows.value = []
    expect(cleanups).toBe(1000)
    rows.value = next.slice(0, 5)
    dispose()
    expect(cleanups).toBe(1005)
    const runs = rowRuns
    selected.value = 3
    density.value = 'comfy'
    expect(rowRuns).toBe(runs)
  })
})

describe('semantics', () => {
  it('Show disposal, ErrorBoundary, batch and untrack', () => {
    const open = signal(true)
    const boom = signal(false)
    const a = signal(1)
    const b = signal(2)
    const stats = { branch: 0, effect: 0, untracked: 0, root: 0 }
    function Branch() {
      onCleanup(() => stats.branch++)
      return <p class="branch">open</p>
    }
    function Bomb() {
      if (boom.value) throw new Error('kaboom')
      return <p class="ok">fine</p>
    }
    function App() {
      onCleanup(() => stats.root++)
      createRenderEffect(() => {
        void (a.value + b.value)
        stats.effect++
      })
      createRenderEffect(() => {
        void a.value
        untrack(() => b.value)
        stats.untracked++
      })
      return (
        <div>
          <Show when={open.value} fallback={<p class="closed">closed</p>}>
            <Branch />
          </Show>
          <ErrorBoundary
            fallback={(err, reset) => (
              <button class="reset" onClick={reset}>
                {(err as Error).message}
              </button>
            )}
          >
            {(() => {
              void boom.value
              return <Bomb />
            })()}
          </ErrorBoundary>
        </div>
      )
    }
    const el = host()
    const dispose = render(() => <App />, el)
    open.value = false
    expect(el.querySelector('.branch')).toBeNull()
    expect(q(el, '.closed').textContent).toBe('closed')
    expect(stats.branch).toBe(1)
    open.value = true
    expect(q(el, '.branch')).not.toBeNull()
    boom.value = true
    expect(q(el, '.reset').textContent).toBe('kaboom')
    boom.value = false
    q(el, '.reset').click()
    expect(q(el, '.ok').textContent).toBe('fine')

    const runs = stats.effect
    batch(() => {
      a.value = 5
      b.value = 6
    })
    expect(stats.effect).toBe(runs + 1)
    const u = stats.untracked
    b.value = 7
    expect(stats.untracked).toBe(u)
    dispose()
    expect(stats.root).toBe(1)
    expect(stats.branch).toBe(2)
    const after = stats.effect
    a.value = 1
    expect(stats.effect).toBe(after)
  })

  it('Switch/Match picks the first truthy branch and onMount runs once', () => {
    const n = signal(1)
    let mounted = 0
    function Probe() {
      onMount(() => mounted++)
      return <i />
    }
    const el = host()
    const dispose = render(
      () => (
        <Switch fallback={<b>none</b>}>
          <Match when={n.value === 1}>
            <Probe />
          </Match>
          <Match when={n.value === 2}>two</Match>
        </Switch>
      ),
      el,
    )
    expect(el.innerHTML).toBe('<i></i>')
    n.value = 2
    expect(el.textContent).toBe('two')
    n.value = 3
    expect(el.textContent).toBe('none')
    expect(mounted).toBe(1)
    dispose()
  })
})

describe('shared', () => {
  it('reads a Preact signal reactively, read-only, and unsubscribes on dispose', () => {
    const p = preactSignal(1)
    const el = host()
    let d!: ReturnType<typeof shared<number>>
    const dispose = render(() => {
      d = shared(p)
      return <output>{d.value}</output>
    }, el)
    expect(el.textContent).toBe('1')
    p.value = 2
    expect(el.textContent).toBe('2')
    expect(d.peek()).toBe(2)
    dispose()
    p.value = 3
    expect(el.textContent).toBe('')
  })
})
