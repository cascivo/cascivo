'use client'
import { cn, useControllableSignal } from '@cascivo/core'
import type { HTMLAttributes } from 'react'
import styles from './rating-group.module.css'

export interface RatingGroupLabels {
  rating?: (value: number, max: number) => string
}

export interface RatingGroupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /**
   * Controlled value. Omit it (and pass `defaultValue`) to let the component own the rating.
   * A controlled group without `onValueChange` is read-only display.
   */
  value?: number
  /**
   * Initial value when uncontrolled (no `value`). Read once, at mount.
   *
   * @defaultValue `0`
   * @see the component manifest
   */
  defaultValue?: number
  onValueChange?: (v: number) => void
  /**
   * Maximum allowed value.
   *
   * @defaultValue `5`
   * @see the component manifest
   */
  max?: number
  size?: 'sm' | 'md' | 'lg'
  /**
   * When true, disables the control and removes it from the tab order.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  disabled?: boolean
  /**
   * When true, the value is shown but cannot be edited.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  readOnly?: boolean
  labels?: RatingGroupLabels
}

function defaultRatingLabel(value: number, max: number): string {
  return `${value} of ${max} stars`
}

export function RatingGroup({
  value,
  defaultValue = 0,
  onValueChange,
  max = 5,
  size = 'md',
  disabled = false,
  readOnly = false,
  labels,
  className,
  ...props
}: RatingGroupProps) {
  const labelFn = labels?.rating ?? defaultRatingLabel
  const [rating, setRating] = useControllableSignal<number>({
    value,
    defaultValue,
    onChange: onValueChange,
  })
  // Controlled: read the prop, not the signal, so this render never subscribes to the
  // signal's render-phase mirror write (see `useControllableSignal`).
  const current = value !== undefined ? value : rating.value
  // Uncontrolled owns its state, so it is editable even with nobody listening.
  const isInteractive =
    !disabled && !readOnly && (onValueChange !== undefined || value === undefined)

  return (
    <div className={cn(styles['wrapper'], className)} data-size={size} role="radiogroup" {...props}>
      {Array.from({ length: max }, (_, i) => {
        const starValue = i + 1
        const isFilled = starValue <= current
        return (
          <button
            key={starValue}
            type="button"
            role="radio"
            aria-checked={starValue === current}
            aria-label={labelFn(starValue, max)}
            className={styles['star']}
            data-filled={isFilled ? '' : undefined}
            data-value={starValue}
            disabled={disabled}
            tabIndex={isInteractive ? 0 : -1}
            onClick={() => {
              if (isInteractive) setRating(starValue)
            }}
          />
        )
      })}
    </div>
  )
}
