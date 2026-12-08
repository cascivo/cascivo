'use client'
import {
  createMachine,
  normalizeTone,
  signal,
  useMachine,
  useSignalEffect,
  useSignals,
} from '@cascivo/core'
import type { ToneInput } from '@cascivo/core'
import { builtin, t } from '@cascivo/i18n'
import { useRef } from 'react'
import type { ReactNode } from 'react'
import styles from './toast.module.css'

/** The value Toast's stylesheet and icon set key on. */
export type ToastVariant = 'default' | 'info' | 'success' | 'warning' | 'destructive'

/**
 * Canonical tone → {@link ToastVariant}. The stylesheet keeps its historical names so the
 * markup of every existing call site is unchanged.
 */
const TONE_CLASS: Record<string, ToastVariant> = {
  neutral: 'default',
  info: 'info',
  success: 'success',
  warning: 'warning',
  danger: 'destructive',
}

// Decorative glyph per tone; the default tone has none.
const ICONS: Partial<Record<ToastVariant, string>> = {
  info: 'i',
  success: '✓',
  warning: '▲',
  destructive: '✕',
}

export interface ToastOptions {
  title: string
  description?: string
  /**
   * Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral | info | success |
   * warning | danger`) plus Toast's historical spellings (`default` → neutral,
   * `destructive`/`error` → danger). Toast used to take a private union, so a domain enum
   * that drove Badge or Notification needed a lookup table here; the aliases keep every
   * existing call site rendering exactly as before. Sets the icon, the accent colour and,
   * for danger, an assertive live region.
   *
   * @defaultValue `default`
   * @see the component manifest
   */
  variant?: ToneInput
  /**
   * How long (ms) the toast stays visible before auto-dismiss.
   *
   * @defaultValue `5000`
   * @see the component manifest
   */
  duration?: number
}

interface ToastRecord extends ToastOptions {
  id: number
}

const MAX_VISIBLE = 3
const DEFAULT_DURATION = 5000
// must outlast --cascivo-motion-exit (150ms)
const EXIT_DURATION = 160

// App-global queue: toasts are not tied to a single render tree, so a module
// signal lets useToast() enqueue from anywhere without React context.
let nextToastId = 0
const toastQueue = signal<ToastRecord[]>([])

function enqueue(options: ToastOptions) {
  // On a server the queue outlives the request: a toast enqueued while rendering would be
  // shown to the next visitor. Toasts are client-only feedback.
  if (typeof window === 'undefined') return
  toastQueue.value = [...toastQueue.value, { id: nextToastId++, ...options }]
}

function dequeue(id: number) {
  toastQueue.value = toastQueue.value.filter((toast) => toast.id !== id)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  useSignals()
  const visible = toastQueue.value.slice(-MAX_VISIBLE)

  return (
    <>
      {children}
      <div className={styles['viewport']} role="region" aria-label={t(builtin.toast.region)}>
        {visible.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={() => dequeue(toast.id)} />
        ))}
      </div>
    </>
  )
}

const machine = createMachine({
  initial: 'visible' as const,
  states: {
    visible: { on: { DISMISS: 'dismissing' } },
    dismissing: { on: { END: 'gone' } },
  },
})

function ToastItem({ toast, onDismiss }: { toast: ToastRecord; onDismiss: () => void }) {
  useSignals()
  const [state, send] = useMachine(machine)
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  const duration = toast.duration ?? DEFAULT_DURATION
  const look = TONE_CLASS[normalizeTone(toast.variant ?? 'default')] ?? 'default'
  const assertive = look === 'destructive'

  useSignalEffect(() => {
    const phase = state.value
    if (phase === 'visible') {
      const timer = setTimeout(() => send('DISMISS'), duration)
      return () => clearTimeout(timer)
    }
    if (phase === 'dismissing') {
      const timer = setTimeout(() => onDismissRef.current(), EXIT_DURATION)
      return () => clearTimeout(timer)
    }
    return undefined
  })

  const icon = ICONS[look]

  return (
    <div
      role={assertive ? 'alert' : 'status'}
      aria-live={assertive ? 'assertive' : 'polite'}
      data-variant={look}
      data-state={state.value}
      className={styles['toast']}
    >
      {icon && (
        <span className={styles['icon']} aria-hidden="true">
          {icon}
        </span>
      )}
      <div className={styles['body']}>
        <div className={styles['title']}>{toast.title}</div>
        {toast.description && <div className={styles['description']}>{toast.description}</div>}
      </div>
      <button
        type="button"
        className={styles['close']}
        aria-label={t(builtin.toast.dismiss)}
        onClick={() => send('DISMISS')}
      >
        ✕
      </button>
    </div>
  )
}

/**
 * Returns `{ toast }` — an object, not a callable. Destructure it and call
 * `toast(...)`:
 *
 * ```tsx
 * const { toast } = useToast()
 * toast({ title: 'Saved' })
 * ```
 *
 * (`useToast()(...)` is a type error — the hook returns the namespace object so
 * more helpers can be added without changing its shape.)
 */
export function useToast() {
  return { toast: enqueue }
}

export function dismissAllToasts() {
  toastQueue.value = []
}
