'use client'

import { useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { useEffectPropSignal, useSignalEffect } from '@cascivo/core'
import { builtin, t } from '@cascivo/i18n'
import styles from './sheet.module.css'

export interface SheetProps {
  open: boolean
  onClose?: () => void
  /**
   * Called with the next open state when it changes. Fires `false` on every path that also
   * calls `onClose`.
   */
  onOpenChange?: (open: boolean) => void
  /** Optional heading. Accepts rich nodes; when present it labels the dialog via `aria-labelledby`. */
  title?: ReactNode
  children: ReactNode
  /**
   * Edge the sheet slides in from: `end` (the inline end — right in LTR), `start`, `top` or
   * `bottom`.
   *
   * @defaultValue `end`
   * @see the component manifest
   */
  side?: 'start' | 'end' | 'top' | 'bottom'
}

export function Sheet({ open, onClose, onOpenChange, title, children, side = 'end' }: SheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const isOpen = useEffectPropSignal(open)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  useSignalEffect(() => {
    const el = sheetRef.current
    if (!el) return
    if (isOpen.value) {
      try {
        el.showPopover()
      } catch {
        /* noop */
      }
    } else {
      try {
        el.hidePopover()
      } catch {
        /* noop */
      }
    }
  })

  return (
    <div
      ref={sheetRef}
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      popover="manual"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title != null ? titleId : undefined}
      data-state={open ? 'open' : 'closed'}
      data-side={side}
      className={styles.sheet}
    >
      <div className={styles.header}>
        {title != null && (
          <span id={titleId} className={styles.title}>
            {title}
          </span>
        )}
        <button
          type="button"
          aria-label={t(builtin.sheet.close)}
          onClick={() => {
            onCloseRef.current?.()
            onOpenChangeRef.current?.(false)
          }}
          className={styles.close}
        >
          ✕
        </button>
      </div>
      <div className={styles.body} data-cascivo-sheet-body="">
        {children}
      </div>
    </div>
  )
}
