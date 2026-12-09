'use client'
import { cn, focusElement, useControllableSignal, useSignal, useSignals } from '@cascivo/core'
import { useRef } from 'react'
import type { HTMLAttributes } from 'react'
import { t, builtin } from '@cascivo/i18n'
import styles from './tags-input.module.css'

export interface TagsInputProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /** Controlled value. Omit it (and pass `defaultValue`) to let the component own the tags. */
  value?: string[]
  /**
   * Initial value when uncontrolled (no `value`). Read once, at mount.
   *
   * @defaultValue `[]`
   * @see the component manifest
   */
  defaultValue?: string[]
  onValueChange?: (v: string[]) => void
  placeholder?: string
  validate?: (tag: string) => boolean
  max?: number
  /**
   * When true, disables the control and removes it from the tab order.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  disabled?: boolean
  /**
   * Id for the **inner text input** — the focusable control, so a `<label for>` names the
   * thing that actually takes focus. `Field` supplies this automatically.
   *
   * Naming is unaffected by this: the built-in name is dropped only when something actually
   * names the control (an `ariaLabel`/`label` prop, or the `aria-labelledby` a `Field`
   * supplies), so a standalone `<TagsInput id="x"/>` keeps its built-in name.
   */
  id?: string
  /**
   * Invisible accessible name for the tag entry field. Use when no visible label names it.
   *
   * Inside a `Field` you do not need this — the Field's label is wired through automatically.
   */
  ariaLabel?: string
  /**
   * Alias of `ariaLabel` — the same invisible accessible name under the other spelling. Not
   * rendered. `ariaLabel` is the catalog convention and stays preferred; `label` is the guess
   * an adopter makes when they have not read the convention, and an unaccepted guess costs a
   * compile cycle for nothing.
   */
  label?: string
}

export function TagsInput({
  value,
  defaultValue = [],
  onValueChange,
  placeholder,
  validate,
  max,
  disabled = false,
  className,
  id,
  ariaLabel,
  label,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  ...props
}: TagsInputProps) {
  useSignals()
  const inputValue = useSignal('')
  const [tags, setTags] = useControllableSignal<string[]>({
    value,
    defaultValue,
    onChange: onValueChange,
  })
  // Controlled: read the prop, not the signal, so this render never subscribes to the
  // signal's render-phase mirror write (see `useControllableSignal`).
  const current = value !== undefined ? value : tags.value
  const inputRef = useRef<HTMLInputElement>(null)

  /**
   * Accessible name for the inner input, most specific first.
   *
   * The built-in is LAST, not unconditional. It used to be hardcoded onto the input, and
   * because `aria-label` outranks a `<label for>` association it won even when a `Field`
   * wrapped the control — so `<Field label="Production domains">` produced a control named
   * "Tags", with the Field's hint unannounced. That is a WCAG 1.3.1/4.1.2 failure in the exact
   * composition the library prescribes (2026-08-22 report item 16).
   */
  const resolvedAriaLabel =
    ariaLabel ?? label ?? (ariaLabelledBy !== undefined ? undefined : t(builtin.tagsInput.label))

  function addTag(raw: string) {
    const tag = raw.trim()
    if (!tag) return
    if (max !== undefined && current.length >= max) return
    if (current.includes(tag)) return
    if (validate && !validate(tag)) return
    setTags([...current, tag])
    inputValue.value = ''
  }

  function removeTag(index: number) {
    setTags(current.filter((_, i) => i !== index))
  }

  const placeholderText = placeholder ?? t(builtin.tagsInput.placeholder)

  return (
    <div
      className={cn(styles['wrapper'], className)}
      data-disabled={disabled ? '' : undefined}
      onClick={() => focusElement(inputRef.current)}
      {...props}
    >
      {current.map((tag, i) => {
        const isInvalid = validate ? !validate(tag) : false
        return (
          <span key={i} className={styles['tag']} data-state={isInvalid ? 'invalid' : undefined}>
            {tag}
            <button
              type="button"
              className={styles['dismiss']}
              aria-label={t(builtin.tagsInput.remove, { tag })}
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation()
                removeTag(i)
              }}
            >
              <span aria-hidden="true">×</span>
            </button>
          </span>
        )
      })}
      <input
        ref={inputRef}
        className={styles['input']}
        value={inputValue.value}
        id={id}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-label={resolvedAriaLabel}
        placeholder={current.length === 0 ? placeholderText : undefined}
        disabled={disabled}
        onChange={(e) => {
          inputValue.value = e.currentTarget.value
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            addTag(inputValue.value)
          } else if (e.key === 'Backspace' && !inputValue.value) {
            removeTag(current.length - 1)
          }
        }}
        onBlur={() => {
          if (inputValue.value) addTag(inputValue.value)
        }}
      />
    </div>
  )
}
