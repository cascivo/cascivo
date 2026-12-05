'use client'
import {
  announce,
  cn,
  useEffectPropSignal,
  useSignal,
  useSignalEffect,
  useSignals,
} from '@cascivo/core'
import { builtin, t } from '@cascivo/i18n'
import { useRef } from 'react'
import type { HTMLAttributes, ReactNode } from 'react'
import styles from './alert-list.module.css'
import { filterUnacked, flashFor, isUnacked, liveFor, sortAlerts } from './severity'
import type { AlertRecord, AlertSeverity } from './severity'
import { severityLabel } from './summary'

export * from './severity'
export { alertSummary, severityLabel } from './summary'

export interface AlertListItem extends AlertRecord {
  title: string
  description?: ReactNode
}

export interface AlertListLabels {
  listLabel?: string
  empty?: string
  acknowledge?: string
  unacknowledged?: string
  acknowledged?: string
}

export interface AlertListProps extends Omit<HTMLAttributes<HTMLElement>, 'onSelect'> {
  /** Alerts to show. Sorted by priority (severity, unacknowledged first, newest first). */
  items: readonly AlertListItem[]
  /** Fires with the alert id when its row is activated. */
  onSelect?: (id: string) => void
  /** Fires with the alert id when its Acknowledge button is pressed. Omit to hide the button. */
  onAcknowledge?: (id: string) => void
  /**
   * Show only alerts that still need acknowledgement.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  unackedOnly?: boolean
  /** Override the built-in strings. */
  labels?: AlertListLabels
}

export function AlertList({
  items,
  onSelect,
  onAcknowledge,
  unackedOnly = false,
  labels,
  className,
  ...props
}: AlertListProps) {
  useSignals()
  // The signal carries only an identity-stable key (primitive); the always-current items
  // ride a ref so the effect reads titles without re-running on every new array literal.
  const itemsRef = useRef(items)
  itemsRef.current = items
  const key = useEffectPropSignal(
    items.map((a) => `${a.id}:${a.severity}:${isUnacked(a)}`).join('|'),
  )
  const seen = useSignal<Set<string> | null>(null)

  // Announce alerts that arrive after mount, through the shared live region: critical and
  // unacknowledged interrupts, everything else waits. Rows themselves carry no aria-live
  // (a live region must exist before its content changes, and a row is born with it).
  useSignalEffect(() => {
    void key.value
    const current = itemsRef.current
    const known = seen.peek()
    const next = new Set(current.map((a) => a.id))
    seen.value = next
    if (known === null) return
    for (const alert of current) {
      if (known.has(alert.id)) continue
      announce(`${severityLabel(alert.severity)}: ${alert.title}`, {
        politeness: liveFor(alert),
        batchId: alert.id,
      })
    }
  })

  const sorted = sortAlerts(items)
  const shown = unackedOnly ? filterUnacked(sorted) : sorted
  const ackLabel = labels?.acknowledge ?? t(builtin.alerts.acknowledge)

  return (
    <section
      aria-label={labels?.listLabel ?? t(builtin.alerts.listLabel)}
      className={cn(styles['alertList'], className)}
      {...props}
    >
      {shown.length === 0 ? (
        <p className={styles['empty']}>{labels?.empty ?? t(builtin.alerts.empty)}</p>
      ) : (
        <ul className={styles['list']}>
          {shown.map((alert) => {
            const unacked = isUnacked(alert)
            const flash = flashFor(alert)
            return (
              <li
                key={alert.id}
                className={styles['item']}
                data-severity={alert.severity satisfies AlertSeverity}
                data-unacked={unacked ? '' : undefined}
                data-flash={flash}
              >
                <button
                  type="button"
                  className={styles['select']}
                  onClick={() => onSelect?.(alert.id)}
                >
                  <span className={styles['marker']} aria-hidden="true" />
                  <span className={styles['text']}>
                    <span className={styles['meta']}>
                      <span className={styles['severity']}>{severityLabel(alert.severity)}</span>
                      {unacked && (
                        <span className={styles['state']}>
                          {labels?.unacknowledged ?? t(builtin.alerts.unacknowledged)}
                        </span>
                      )}
                    </span>
                    <span className={styles['title']}>{alert.title}</span>
                    {alert.description !== undefined && (
                      <span className={styles['description']}>{alert.description}</span>
                    )}
                  </span>
                </button>
                {unacked && onAcknowledge && (
                  <button
                    type="button"
                    className={styles['ack']}
                    aria-label={t(builtin.alerts.acknowledgeNamed, { title: alert.title })}
                    onClick={() => onAcknowledge(alert.id)}
                  >
                    {ackLabel}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
