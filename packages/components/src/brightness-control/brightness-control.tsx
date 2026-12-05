'use client'
import { cn, useControllableSignal, useSignalEffect, useSignals } from '@cascivo/core'
import { builtin, t } from '@cascivo/i18n'
import { Slider } from '../slider/slider'
import styles from './brightness-control.module.css'

export interface BrightnessControlLabels {
  label?: string
  valueText?: (value: number) => string
}

export interface BrightnessControlProps {
  /** Controlled dim level in percent: 40, 55, 70, 85 or 100 (100 = full brightness). */
  value?: number
  /**
   * The initial level when uncontrolled.
   *
   * @defaultValue `100`
   * @see the component manifest
   */
  defaultValue?: number
  /** Called with the new level in percent. */
  onValueChange?: (value: number) => void
  /**
   * Writes the level to `data-dim` on `<html>`. Set false to drive the attribute yourself.
   *
   * @defaultValue `true`
   * @see the component manifest
   */
  apply?: boolean
  /** Replaces the built-in strings. */
  labels?: BrightnessControlLabels
  disabled?: boolean
  className?: string
}

/** The steps `[data-dim]` styles in `@cascivo/themes/night`; the floor keeps WCAG AA. */
const MIN = 40
const MAX = 100
const STEP = 15

export function BrightnessControl({
  value,
  defaultValue = MAX,
  onValueChange,
  apply = true,
  labels,
  disabled,
  className,
}: BrightnessControlProps) {
  useSignals()
  const [level, setLevel] = useControllableSignal<number>({
    value,
    defaultValue,
    onChange: onValueChange,
  })

  // DOM side effect on <html>, so it lives in a signal effect, not render.
  useSignalEffect(() => {
    if (!apply) return
    document.documentElement.setAttribute('data-dim', String(level.value))
  })

  const label = labels?.label ?? t(builtin.brightnessControl.label)
  const valueText =
    labels?.valueText?.(level.value) ??
    t(builtin.brightnessControl.valueText, { value: level.value })

  return (
    <div className={cn(styles['root'], className)}>
      <Slider
        label={label}
        min={MIN}
        max={MAX}
        step={STEP}
        value={level.value}
        disabled={disabled}
        aria-valuetext={valueText}
        onChange={(e) => setLevel(Number(e.target.value))}
      />
    </div>
  )
}
