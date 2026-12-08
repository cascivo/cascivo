'use client'
import { useControllableSignal, useSignals, cn } from '@cascivo/core'
import { useRef } from 'react'
import type { HTMLAttributes } from 'react'
import { t, builtin } from '@cascivo/i18n'
import styles from './otp-input.module.css'

export interface OtpInputProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /**
   * Number of input cells.
   *
   * @defaultValue `6`
   * @see the component manifest
   */
  length?: number
  /** Controlled value. Omit it (and pass `defaultValue`) to let the component own the code. */
  value?: string
  /**
   * Initial value when uncontrolled (no `value`). Read once, at mount.
   *
   * @defaultValue `''`
   * @see the component manifest
   */
  defaultValue?: string
  onValueChange?: (v: string) => void
  /**
   * When true, disables the control and removes it from the tab order.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  disabled?: boolean
  type?: 'numeric' | 'alphanumeric'
}

export function OtpInput({
  length = 6,
  value,
  defaultValue = '',
  onValueChange,
  disabled = false,
  type = 'numeric',
  className,
  ...props
}: OtpInputProps) {
  useSignals()
  const [code, setCode] = useControllableSignal<string>({
    value,
    defaultValue,
    onChange: onValueChange,
  })
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  // Slots are derived from the code, never mirrored into their own signal during render.
  const slotsOf = (v: string): string[] => Array.from({ length }, (_, i) => v[i] ?? '')
  // Controlled: read the prop, not the signal, so this render never subscribes to the
  // signal's render-phase mirror write (see `useControllableSignal`).
  const slots = slotsOf(value !== undefined ? value : code.value)

  function notifyChange(updatedSlots: string[]) {
    setCode(updatedSlots.join(''))
  }

  function focusSlot(index: number) {
    const clamped = Math.max(0, Math.min(length - 1, index))
    inputRefs.current[clamped]?.focus()
  }

  function handleInput(index: number, char: string) {
    const pattern = type === 'numeric' ? /^\d$/ : /^[a-zA-Z0-9]$/
    if (!pattern.test(char)) return
    const updated = slotsOf(code.peek())
    updated[index] = char
    notifyChange(updated)
    if (index < length - 1) focusSlot(index + 1)
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace') {
      e.preventDefault()
      const updated = slotsOf(code.peek())
      if (updated[index]) {
        updated[index] = ''
        notifyChange(updated)
      } else if (index > 0) {
        updated[index - 1] = ''
        notifyChange(updated)
        focusSlot(index - 1)
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      focusSlot(index - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      focusSlot(index + 1)
    }
  }

  function handlePaste(index: number, e: React.ClipboardEvent) {
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\s/g, '')
      .slice(0, length - index)
    const pattern = type === 'numeric' ? /^\d+$/ : /^[a-zA-Z0-9]+$/
    // Only intercept when there is valid content to distribute. Leaving empty
    // or invalid pastes to the default action keeps the field paste-friendly
    // (and avoids tripping the "prevents pasting" best-practices audit).
    if (!pattern.test(pasted)) return
    e.preventDefault()
    const updated = slotsOf(code.peek())
    for (let i = 0; i < pasted.length; i++) {
      if (index + i < length) updated[index + i] = pasted[i] ?? ''
    }
    notifyChange(updated)
    focusSlot(Math.min(index + pasted.length, length - 1))
  }

  const ariaLabel = t(builtin.otpInput.label)

  return (
    <div
      className={cn(styles['wrapper'], className)}
      role="group"
      aria-label={ariaLabel}
      {...props}
    >
      {slots.map((slot, i) => (
        <input
          key={i}
          ref={(el) => {
            inputRefs.current[i] = el
          }}
          type={type === 'numeric' ? 'tel' : 'text'}
          inputMode={type === 'numeric' ? 'numeric' : 'text'}
          className={styles['slot']}
          value={slot}
          maxLength={1}
          aria-label={t(builtin.otpInput.digit, { n: String(i + 1) })}
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          disabled={disabled}
          data-filled={slot ? '' : undefined}
          onChange={(e) => {
            const val = e.currentTarget.value.slice(-1)
            if (val) handleInput(i, val)
          }}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          onFocus={(e) => e.currentTarget.select()}
        />
      ))}
    </div>
  )
}
