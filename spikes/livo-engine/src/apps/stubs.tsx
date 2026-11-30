/**
 * Trivial router and query stubs, only to estimate runtime + router + query against the
 * 15 kB gzip budget (§3.2). Not a design: the smallest code with the real shape.
 */
import { batch, computed, onCleanup, Show, signal, type JSX } from 'livo'

const path = signal(typeof location === 'undefined' ? '/' : location.pathname)
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => (path.value = location.pathname))
}

export function navigate(to: string): void {
  history.pushState(null, '', to)
  path.value = to
}

export function Route(props: { path: string; children: JSX.Element }): JSX.Element {
  const re = new RegExp(`^${props.path.replace(/:[^/]+/g, '[^/]+')}$`)
  return <Show when={re.test(path.value)}>{props.children}</Show>
}

export function resource<T>(fetcher: (signal: AbortSignal) => Promise<T>) {
  const data = signal<T | undefined>(undefined)
  const error = signal<unknown>(undefined)
  const status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle')
  let ctrl: AbortController | null = null
  const load = (): void => {
    ctrl?.abort()
    const c = (ctrl = new AbortController())
    status.value = 'loading'
    fetcher(c.signal).then(
      (v) => {
        if (!c.signal.aborted)
          batch(() => {
            data.value = v
            status.value = 'ready'
          })
      },
      (e: unknown) => {
        if (!c.signal.aborted)
          batch(() => {
            error.value = e
            status.value = 'error'
          })
      },
    )
  }
  onCleanup(() => ctrl?.abort())
  load()
  return { data, error, status, loading: computed(() => status.value === 'loading'), refetch: load }
}
