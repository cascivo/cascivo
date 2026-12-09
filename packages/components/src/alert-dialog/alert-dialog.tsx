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
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId('cascivo-alert-dialog-title')
  const descId = useId('cascivo-alert-dialog-desc')
  const isOpen = useEffectPropSignal(open)

  const cancelRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel
  const onConfirmRef = useRef(onConfirm)
  onConfirmRef.current = onConfirm
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  // A modal `<dialog>`: `showModal()` puts it in the top layer, traps Tab inside it and makes
  // the page behind it inert. It was a `popover="manual"` div that claimed `aria-modal` while
  // the page stayed clickable and Tab walked out of it.
  useSignalEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (isOpen.value) {
      const active = el.ownerDocument.activeElement
      if (active instanceof HTMLElement && !el.contains(active)) openerRef.current = active
      if (!el.open) {
        // Feature-checked: jsdom (and so an adopter's unit tests) has no `showModal()`.
        if (typeof el.showModal === 'function') el.showModal()
        else el.setAttribute('open', '')
      }
      focusElement(cancelRef.current)
    } else if (el.open) {
      if (typeof el.close === 'function') el.close()
      else el.removeAttribute('open')
      restoreFocus(el, openerRef.current)
      openerRef.current = null
    }
  })

  // Escape is blocked on purpose: the decision has to be explicit. `cancel` is the dialog's
  // close request, but Chromium skips `cancel` for a second Escape with no user activation in
  // between and closes outright, so a close while the prop still says open re-opens it.
  useSignalEffect(() => {
    const el = dialogRef.current
    if (!el) return
    const onCancelEvent = (e: Event) => e.preventDefault()
    // Cancelling the keydown stops the close request before it is made.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') e.preventDefault()
    }
    const onClose = () => {
      if (!isOpen.peek() || !el.isConnected || el.open) return
      try {
        el.showModal()
      } catch {
        el.setAttribute('open', '')
      }
    }
    el.addEventListener('cancel', onCancelEvent)
    el.addEventListener('keydown', onKeyDown)
    el.addEventListener('close', onClose)
    return () => {
      el.removeEventListener('cancel', onCancelEvent)
      el.removeEventListener('keydown', onKeyDown)
      el.removeEventListener('close', onClose)
    }
  })

  return (
    <dialog
      ref={dialogRef}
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
    </dialog>
  )
}

/**
 * Browsers restore focus on `close()`; this covers engines (and test DOMs) that do not, and
 * never steals focus the app has already moved somewhere deliberate.
 */
function restoreFocus(el: HTMLDialogElement, opener: HTMLElement | null): void {
  if (!opener || !opener.isConnected) return
  const active = el.ownerDocument.activeElement
  if (active === null || active === el.ownerDocument.body || el.contains(active)) {
    opener.focus()
  }
}
