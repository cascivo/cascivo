import { FIELD_ERROR } from '../field-error.ts'
import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { Show } from '../runtime.ts'
import { createUniqueId, splitProps } from '../data-runtime.ts'
import { describedBy, type Ev, type Html, invalid } from './internal.ts'

export interface InputProps extends Omit<Html<'input'>, 'size' | 'onInput'> {
  label?: JSX.Element
  error?: string | undefined
  /** Spread-carried error (`form.field(x).input`); the `error` prop wins. */
  [FIELD_ERROR]?: string | undefined
  description?: JSX.Element
  size?: 'sm' | 'md' | 'lg'
  onInput?: (e: Ev<HTMLInputElement, InputEvent>) => void
  onValueChange?: (value: string) => void
}

export function Input(props: InputProps): JSX.Element {
  const [l, rest] = splitProps(props, [
    'label',
    'error',
    'description',
    'size',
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
    <div class={c.input.wrapper} data-state={err() ? 'error' : 'idle'} data-size={l.size ?? 'md'}>
      <Show when={l.label}>
        <label class={c.input.label} for={id()}>
          {l.label}
        </label>
      </Show>
      <input
        {...rest}
        id={id()}
        class={c.input.input}
        aria-invalid={invalid(l['aria-invalid'], err())}
        aria-describedby={describedBy(l['aria-describedby'], id(), err(), l.description)}
        onInput={(e) => {
          l.onInput?.(e)
          l.onValueChange?.(e.currentTarget.value)
        }}
      />
      <Show when={err()}>
        <span class={c.input.error} id={`${id()}-error`} role="alert">
          {err()}
        </span>
      </Show>
      <Show when={!err() && l.description}>
        <span class={c.input.hint} id={`${id()}-hint`}>
          {l.description}
        </span>
      </Show>
    </div>
  )
}
