/**
 * Alert severity model, after the priority ladder of ISA-18.2 / IEC 62682 alarm
 * management. Pure data and functions: no React, so it is safe to import from a server,
 * a worker or a test.
 *
 * Ordered most to least urgent. `diagnostic` is the lowest tier: engineering/maintenance
 * messages that need no operator action and never demand acknowledgement.
 */
export const ALERT_SEVERITIES = ['critical', 'high', 'medium', 'low', 'diagnostic'] as const

export type AlertSeverity = (typeof ALERT_SEVERITIES)[number]

export interface AlertRecord {
  id: string
  severity: AlertSeverity
  /** Epoch ms the alert was raised. Newer sorts first within a severity. */
  raisedAt: number
  acknowledged?: boolean
}

/** Rank, 0 = most urgent. */
export function severityRank(severity: AlertSeverity): number {
  return ALERT_SEVERITIES.indexOf(severity)
}

/** Critical and high alerts must be acknowledged by an operator; the rest are informational. */
export function needsAck(severity: AlertSeverity): boolean {
  return severity === 'critical' || severity === 'high'
}

/** True while an alert that needs acknowledgement has not been acknowledged. */
export function isUnacked(alert: Pick<AlertRecord, 'severity' | 'acknowledged'>): boolean {
  return needsAck(alert.severity) && alert.acknowledged !== true
}

/**
 * Priority order: severity first, then unacknowledged before acknowledged, then newest
 * first, then id so equal items keep a stable, deterministic order. Returns a new array.
 */
export function sortAlerts<T extends AlertRecord>(alerts: readonly T[]): T[] {
  return [...alerts].sort(
    (a, b) =>
      severityRank(a.severity) - severityRank(b.severity) ||
      Number(isUnacked(b)) - Number(isUnacked(a)) ||
      b.raisedAt - a.raisedAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
}

/** Keep only alerts that still need an operator's acknowledgement. */
export function filterUnacked<T extends AlertRecord>(alerts: readonly T[]): T[] {
  return alerts.filter(isUnacked)
}

export interface AlertCounts {
  total: number
  unacked: number
  bySeverity: Record<AlertSeverity, number>
  unackedBySeverity: Record<AlertSeverity, number>
}

export function countAlerts(alerts: readonly AlertRecord[]): AlertCounts {
  const zero = (): Record<AlertSeverity, number> => ({
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    diagnostic: 0,
  })
  const counts: AlertCounts = {
    total: alerts.length,
    unacked: 0,
    bySeverity: zero(),
    unackedBySeverity: zero(),
  }
  for (const alert of alerts) {
    counts.bySeverity[alert.severity] += 1
    if (isUnacked(alert)) {
      counts.unacked += 1
      counts.unackedBySeverity[alert.severity] += 1
    }
  }
  return counts
}

/** The most urgent severity present, or undefined for an empty list. */
export function topSeverity(
  alerts: readonly Pick<AlertRecord, 'severity'>[],
): AlertSeverity | undefined {
  let top: AlertSeverity | undefined
  for (const { severity } of alerts) {
    if (top === undefined || severityRank(severity) < severityRank(top)) top = severity
  }
  return top
}

/** Assertive only for alerts that interrupt: unacknowledged critical. Everything else is polite. */
export function liveFor(
  alert: Pick<AlertRecord, 'severity' | 'acknowledged'>,
): 'assertive' | 'polite' {
  return alert.severity === 'critical' && isUnacked(alert) ? 'assertive' : 'polite'
}

/** Which flash tier an alert gets, if any: critical 2 Hz, high 1 Hz, only while unacknowledged. */
export function flashFor(
  alert: Pick<AlertRecord, 'severity' | 'acknowledged'>,
): 'fast' | 'slow' | undefined {
  if (!isUnacked(alert)) return undefined
  return alert.severity === 'critical' ? 'fast' : 'slow'
}
