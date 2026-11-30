/** TodoMVC (behaviour, not CSS): add, toggle, toggle all, edit, destroy, filter, clear. */
import { batch, computed, For, Show, render, signal, type State } from 'livo'

type Filter = 'all' | 'active' | 'completed'
interface Todo {
  id: number
  title: State<string>
  done: State<boolean>
}

export function createTodo() {
  let nextId = 1
  const todos = signal<Todo[]>([])
  const filter = signal<Filter>('all')
  const remaining = computed(() => todos.value.filter((t) => !t.done.value).length)
  const visible = computed(() => {
    const f = filter.value
    return todos.value.filter((t) => f === 'all' || (f === 'active') === !t.done.value)
  })

  const add = (title: string): void => {
    todos.value = [...todos.peek(), { id: nextId++, title: signal(title), done: signal(false) }]
  }
  const destroy = (todo: Todo): void => {
    todos.value = todos.peek().filter((t) => t !== todo)
  }
  const toggleAll = (done: boolean): void =>
    batch(() => {
      for (const t of todos.peek()) t.done.value = done
    })
  const clearCompleted = (): void => {
    todos.value = todos.peek().filter((t) => !t.done.peek())
  }

  function TodoItem(props: { todo: Todo }) {
    const todo = props.todo
    const editing = signal(false)
    const save = (input: HTMLInputElement): void => {
      const v = input.value.trim()
      editing.value = false
      if (v) todo.title.value = v
      else destroy(todo)
    }
    return (
      <li class={`${todo.done.value ? 'completed' : ''} ${editing.value ? 'editing' : ''}`.trim()}>
        <div class="view">
          <input
            class="toggle"
            type="checkbox"
            checked={todo.done.value}
            onChange={(e) => (todo.done.value = e.currentTarget.checked)}
          />
          <label onDblClick={() => (editing.value = true)}>{todo.title.value}</label>
          <button class="destroy" onClick={() => destroy(todo)} />
        </div>
        <Show when={editing.value}>
          <input
            class="edit"
            value={todo.title.peek()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save(e.currentTarget)
              else if (e.key === 'Escape') editing.value = false
            }}
          />
        </Show>
      </li>
    )
  }

  function App() {
    return (
      <section class="todoapp">
        <header class="header">
          <h1>todos</h1>
          <input
            class="new-todo"
            placeholder="What needs to be done?"
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              const v = e.currentTarget.value.trim()
              if (v) add(v)
              e.currentTarget.value = ''
            }}
          />
        </header>
        <Show when={todos.value.length > 0}>
          <section class="main">
            <input
              class="toggle-all"
              type="checkbox"
              checked={remaining.value === 0}
              onChange={(e) => toggleAll(e.currentTarget.checked)}
            />
            <ul class="todo-list">
              <For each={visible.value}>{(todo) => <TodoItem todo={todo} />}</For>
            </ul>
          </section>
          <footer class="footer">
            <span class="todo-count">
              <strong>{remaining.value}</strong> {remaining.value === 1 ? 'item' : 'items'} left
            </span>
            <ul class="filters">
              {(['all', 'active', 'completed'] as const).map((f) => (
                <li>
                  <a
                    href={`#/${f}`}
                    class={filter.value === f ? 'selected' : ''}
                    onClick={(e) => {
                      e.preventDefault()
                      filter.value = f
                    }}
                  >
                    {f}
                  </a>
                </li>
              ))}
            </ul>
            <Show when={todos.value.length > remaining.value}>
              <button class="clear-completed" onClick={clearCompleted}>
                Clear completed
              </button>
            </Show>
          </footer>
        </Show>
      </section>
    )
  }

  return { todos, add, mount: (el: Element) => render(() => <App />, el) }
}
