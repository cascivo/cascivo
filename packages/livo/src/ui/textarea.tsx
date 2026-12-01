import { FIELD_ERROR } from '../field-error.ts'
import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { Show } from '../runtime.ts'
import { createUniqueId, splitProps } from '../data-runtime.ts'
import { describedBy, type Ev, type Html, invalid } from './internal.ts'

export interface TextareaProps extends Omit<Html<'textarea'>, 'onInput'> {
  label?: JSX.Element
  error?: string | undefined
  /** Spread-carried error (`form.field(x).input`); the `error` prop wins. */
  [FIELD_ERROR]?: string | undefined
  description?: JSX.Element
  resize?: 'none' | 'vertical' | 'both'
  onInput?: (e: Ev<HTMLTextAreaElement, InputEvent>) => void
  onValueChange?: (value: string) => void
}

export function Textarea(props: TextareaProps): JSX.Element {
  const [l, rest] = splitProps(props, [
    'label',
    'error',
    'description',
    'resize',
    'id',
    'onInput',
    'onValueChange',
    'aria-invalid',
    'aria-describedby',
  ])
  const uid = createUniqueId()
  const err = () => l.error ?? props[FIELD_ERROR]
  const id = () => l.id ?? rest.name ?? uid
  return (
    <div class={c.textarea.wrapper} data-state={err() ? 'error' : 'idle'} data-resize={l.resize}>
      <Show when={l.label}>
        <label class={c.textarea.label} for={id()}>
          {l.label}
        </label>
      </Show>
      <textarea
        {...rest}
        id={id()}
        class={c.textarea.textarea}
        aria-invalid={invalid(l['aria-invalid'], err())}
        aria-describedby={describedBy(l['aria-describedby'], id(), err(), l.description)}
        onInput={(e) => {
          l.onInput?.(e)
          l.onValueChange?.(e.currentTarget.value)
        }}
      />
      <Show when={err()}>
        <span class={c.textarea.error} id={`${id()}-error`} role="alert">
          {err()}
        </span>
      </Show>
      <Show when={!err() && l.description}>
        <span class={c.textarea.hint} id={`${id()}-hint`}>
          {l.description}
        </span>
      </Show>
    </div>
  )
}
