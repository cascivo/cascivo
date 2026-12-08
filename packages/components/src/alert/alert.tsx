'use client'
import { cn, normalizeTone, useSignal, useSignals } from '@cascivo/core'
import type { ToneInput } from '@cascivo/core'
import { builtin, t } from '@cascivo/i18n'
import type { HTMLAttributes, ReactNode } from 'react'
import styles from './alert.module.css'

export interface AlertProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /**
   * Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral | info | success |
   * warning | danger`) plus Alert's historical spellings (`default` → neutral,
   * `destructive`/`error` → danger). Alert used to take a private union, so a domain enum
   * that drove Badge or Notification needed a lookup table here; the aliases keep every
   * existing call site rendering exactly as before. Sets the icon and the accent colour.
   *
   * @defaultValue `default`
   * @see the component manifest
   */
  variant?: ToneInput
  title?: string
  icon?: ReactNode
  /**
   * When true, shows a control to dismiss the component.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  dismissible?: boolean
  onDismiss?: () => void
  action?: { label: string; onClick: () => void }
}

/**
 * Canonical tone → the value Alert's stylesheet keys on. The stylesheet keeps its historical
 * names so the markup of every existing call site is unchanged.
 */
const TONE_CLASS: Record<string, string> = {
  neutral: 'default',
  info: 'info',
  success: 'success',
  warning: 'warning',
  danger: 'destructive',
}

const assertiveVariants = new Set(['warning', 'destructive'])

export function Alert({
  variant = 'default',
  title,
  icon,
  dismissible = false,
  onDismiss,
  action,
  className,
  children,
  ...props
}: AlertProps) {
  useSignals()
  const dismissed = useSignal(false)
  if (dismissed.value) return null
  const look = TONE_CLASS[normalizeTone(variant)] ?? variant

  return (
    <div
      role={assertiveVariants.has(look) ? 'alert' : 'status'}
      data-variant={look}
      className={cn(styles['alert'], className)}
      {...props}
    >
      {icon && (
        <span className={styles['icon']} aria-hidden="true">
          {icon}
        </span>
      )}
      <div className={styles['body']}>
        {title && <div className={styles['title']}>{title}</div>}
        {children && <div className={styles['content']}>{children}</div>}
        {action && (
          <button type="button" className={styles['action']} onClick={action.onClick}>
            {action.label}
          </button>
        )}
      </div>
      {dismissible && (
        <button
          type="button"
          className={styles['dismiss']}
          aria-label={t(builtin.alert.dismiss)}
          onClick={() => {
            dismissed.value = true
            onDismiss?.()
          }}
        >
          ✕
        </button>
      )}
    </div>
  )
}
