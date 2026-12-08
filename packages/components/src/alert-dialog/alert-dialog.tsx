'use client'

import { useRef } from 'react'
import { focusElement, useEffectPropSignal, useId, useSignalEffect } from '@cascivo/core'
import { builtin, t } from '@cascivo/i18n'
import styles from './alert-dialog.module.css'

export interface AlertDialogLabels {
  confirm?: string
  cancel?: string
}

export interface AlertDialogProps {
  open: boolean
  title: string
  description: string
  onConfirm: () => void
  onCancel?: () => void
  /**
   * Called with the next open state when it changes. Fires `false` after `onConfirm` or
   * `onCancel`, since either choice ends the dialog.
   */
  onOpenChange?: (open: boolean) => void
  labels?: AlertDialogLabels
  /**
   * `destructive` styles the confirm button as a danger action; `default` styles it as the
   * primary action. Use `destructive` for anything that deletes.
   *
   * @defaultValue `default`
   * @see the component manifest
   */
  variant?: 'destructive' | 'default'
}

export function AlertDialog({
  open,
  title,
  description,
  onConfirm,
  onCancel,
  onOpenChange,
  labels,
  variant = 'default',
}: AlertDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId('cascivo-alert-dialog-title')
  const descId = useId('cascivo-alert-dialog-desc')
  const isOpen = useEffectPropSignal(open)

  const cancelRef = useRef<HTMLButtonElement>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel
  const onConfirmRef = useRef(onConfirm)
  onConfirmRef.current = onConfirm
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  useSignalEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (isOpen.value) {
      try {
        el.showPopover()
      } catch {
        /* noop */
      }
      requestAnimationFrame(() => focusElement(cancelRef.current))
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
      ref={dialogRef}
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      popover="manual"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      data-state={open ? 'open' : 'closed'}
      data-variant={variant}
      className={styles.dialog}
    >
      <div className={styles.content}>
        <p id={titleId} className={styles.title}>
          {title}
        </p>
        <p id={descId} className={styles.description}>
          {description}
        </p>
        <div className={styles.actions}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.cancel}
            onClick={() => {
              onCancelRef.current?.()
              onOpenChangeRef.current?.(false)
            }}
          >
            {labels?.cancel ?? t(builtin.alertDialog.cancel)}
          </button>
          <button
            type="button"
            className={styles.confirm}
            onClick={() => {
              onConfirmRef.current()
              onOpenChangeRef.current?.(false)
            }}
          >
            {labels?.confirm ?? t(builtin.alertDialog.confirm)}
          </button>
        </div>
      </div>
    </div>
  )
}
