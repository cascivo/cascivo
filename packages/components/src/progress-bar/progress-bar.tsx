import { cn, normalizeProgress } from '@cascivo/core/pure'
import type { Progress, ProgressInput } from '@cascivo/core'
import type { CSSProperties } from 'react'
import styles from './progress-bar.module.css'

/** The value ProgressBar's stylesheet and glyph key on. */
type ProgressBarLook = 'active' | 'success' | 'error'

/**
 * Canonical {@link Progress} → {@link ProgressBarLook}. A bar has no "not started" look of its
 * own (an empty value already shows that), so `pending` renders as the plain `active` bar.
 */
const PROGRESS_CLASS: Record<Progress, ProgressBarLook> = {
  pending: 'active',
  active: 'active',
  complete: 'success',
  error: 'error',
}

export interface ProgressBarProps {
  /** Current value from 0 to max. Omit for an indeterminate bar. */
  value?: number
  /**
   * Maximum allowed value.
   *
   * @defaultValue `100`
   * @see the component manifest
   */
  max?: number
  label?: string
  helperText?: string
  size?: 'sm' | 'md'
  /**
   * Outcome of the tracked work. Accepts the catalog-wide `Progress` vocabulary (`pending |
   * active | complete | error`, plus `current`/`upcoming`) and ProgressBar's historical
   * `success` (= `complete`). Complete and error tint the fill and show a glyph next to the
   * label.
   *
   * @defaultValue `active`
   * @see the component manifest
   */
  status?: ProgressInput | 'success'
  className?: string
}

export function ProgressBar({
  value,
  max = 100,
  label,
  helperText,
  size = 'md',
  status = 'active',
  className,
}: ProgressBarProps) {
  const indeterminate = value === undefined
  const clamped = indeterminate ? 0 : Math.min(Math.max(value, 0), max)
  const percent = max > 0 ? (clamped / max) * 100 : 0
  const labelId = label ? `cascade-progress-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined
  const look = status === 'success' ? 'success' : PROGRESS_CLASS[normalizeProgress(status)]
  const glyph = look === 'success' ? '✓' : look === 'error' ? '✕' : null

  return (
    <div
      data-status={look}
      data-size={size}
      data-state={indeterminate ? 'indeterminate' : undefined}
      className={cn(styles['progress'], className)}
    >
      {label && (
        <span id={labelId} className={styles['label']}>
          {label}
          {glyph && (
            <span className={styles['glyph']} aria-hidden="true">
              {glyph}
            </span>
          )}
        </span>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={indeterminate ? undefined : clamped}
        aria-labelledby={labelId}
        className={styles['track']}
      >
        <div
          className={styles['fill']}
          style={
            indeterminate
              ? undefined
              : ({ '--cascivo-progress-value': `${percent}%` } as CSSProperties)
          }
        />
      </div>
      {helperText && <span className={styles['helper']}>{helperText}</span>}
    </div>
  )
}
