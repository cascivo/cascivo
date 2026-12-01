/** Ownership semantics both engines must honour: context, error boundary, Show disposal, batch. */
import {
  batch,
  createContext,
  effect,
  ErrorBoundary,
  onCleanup,
  render,
  Show,
  signal,
  untrack,
  useContext,
} from 'livo'

export function createSemantics() {
  const Theme = createContext('light')
  const open = signal(true)
  const boom = signal(false)
  const a = signal(1)
  const b = signal(2)
  const stats = { branchCleanups: 0, effectRuns: 0, untrackedRuns: 0, rootCleanups: 0 }

  function ThemeLabel() {
    return <span class="theme">{useContext(Theme)}</span>
  }
  function Branch() {
    onCleanup(() => stats.branchCleanups++)
    return <p class="branch">open</p>
  }
  function Bomb() {
    if (boom.value) throw new Error('kaboom')
    return <p class="ok">fine</p>
  }

  function App() {
    onCleanup(() => stats.rootCleanups++)
    effect(() => {
      void (a.value + b.value)
      stats.effectRuns++
    })
    effect(() => {
      void a.value
      untrack(() => b.value)
      stats.untrackedRuns++
    })
    return (
      <div>
        <Theme.Provider value="dark">
          <ThemeLabel />
        </Theme.Provider>
        <ThemeLabel />
        <Show when={open.value} fallback={<p class="closed">closed</p>}>
          <Branch />
        </Show>
        <ErrorBoundary
          fallback={(err, reset) => (
            <button class="reset" onClick={reset}>
              {String((err as Error).message)}
            </button>
          )}
        >
          {(() => {
            // A boundary only sees errors from children it renders; read boom in here.
            void boom.value
            return <Bomb />
          })()}
        </ErrorBoundary>
      </div>
    )
  }

  return {
    open,
    boom,
    stats,
    setBoth: (x: number, y: number) =>
      batch(() => {
        a.value = x
        b.value = y
      }),
    setB: (y: number) => (b.value = y),
    mount: (el: Element) => render(() => <App />, el),
  }
}
