import { cn } from '@cascivo/core/pure'
import type { HTMLAttributes } from 'react'
import { ALERT_SEVERITIES, countAlerts, flashFor } from '../alert-list/severity'
import type { AlertRecord } from '../alert-list/severity'
import { alertSummary, severityLabel } from '../alert-list/summary'
import styles from './alert-counter.module.css'

export interface AlertCounterProps extends HTMLAttributes<HTMLSpanElement> {
  /** Alerts to count. */
  items: readonly AlertRecord[]
}

/**
 * Compact severity tally for a header or status bar. Each non-empty severity shows its
 * count; the whole control carries one accessible summary label. Unacknowledged tiers
 * flash on the shared clock (critical 2 Hz, high 1 Hz).
 */
export function AlertCounter({ items, className, ...props }: AlertCounterProps) {
  const counts = countAlerts(items)
  return (
    <span
      role="img"
      aria-label={alertSummary(counts)}
      className={cn(styles['alertCounter'], className)}
      {...props}
    >
      {ALERT_SEVERITIES.filter((s) => counts.bySeverity[s] > 0).map((s) => (
        <span
          key={s}
          className={styles['tier']}
          data-severity={s}
          data-unacked={counts.unackedBySeverity[s] > 0 ? '' : undefined}
          data-flash={counts.unackedBySeverity[s] > 0 ? flashFor({ severity: s }) : undefined}
          title={severityLabel(s)}
        >
          <span className={styles['dot']} aria-hidden="true" />
          <span aria-hidden="true">{counts.bySeverity[s]}</span>
        </span>
      ))}
    </span>
  )
}
