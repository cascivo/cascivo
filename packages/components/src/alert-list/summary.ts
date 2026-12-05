import { builtin, t } from '@cascivo/i18n'
import { ALERT_SEVERITIES } from './severity'
import type { AlertCounts, AlertSeverity } from './severity'

const SEVERITY_MESSAGE = {
  critical: builtin.alerts.critical,
  high: builtin.alerts.high,
  medium: builtin.alerts.medium,
  low: builtin.alerts.low,
  diagnostic: builtin.alerts.diagnostic,
} as const

export function severityLabel(severity: AlertSeverity): string {
  return t(SEVERITY_MESSAGE[severity])
}

/**
 * Accessible one-line summary, e.g. "5 alerts, 2 unacknowledged: 1 Critical, 4 Low".
 * Severities with no alerts are left out so the sentence stays short.
 */
export function alertSummary(counts: AlertCounts): string {
  if (counts.total === 0) return t(builtin.alerts.summaryNone)
  const lead = t(builtin.alerts.summary, { count: counts.total, unacked: counts.unacked })
  const parts = ALERT_SEVERITIES.filter((s) => counts.bySeverity[s] > 0).map((s) =>
    t(builtin.alerts.severityCount, { count: counts.bySeverity[s], severity: severityLabel(s) }),
  )
  return `${lead}: ${parts.join(', ')}`
}
