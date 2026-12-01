import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { Show } from '../runtime.ts'

export interface FieldProps {
  label?: JSX.Element
  /** Id of the wrapped control: labels it and names the `${id}-hint` / `${id}-error` nodes. */
  for?: string
  /** Message; presence flips the field to `invalid` and renders it with `role="alert"`. */
  error?: string | undefined
  description?: JSX.Element
  disabled?: boolean
  children?: JSX.Element
}

export function Field(props: FieldProps): JSX.Element {
  return (
    <div
      class={c.field.field}
      data-state={props.disabled ? 'disabled' : props.error ? 'invalid' : 'default'}
      data-disabled={props.disabled ? '' : undefined}
    >
      <Show when={props.label}>
        <label class={c.label.label} for={props.for}>
          {props.label}
        </label>
      </Show>
      {props.children}
      <Show when={props.description}>
        <p class={c.field.description} id={props.for ? `${props.for}-hint` : undefined}>
          {props.description}
        </p>
      </Show>
      <Show when={props.error}>
        <p class={c.field.error} id={props.for ? `${props.for}-error` : undefined} role="alert">
          {props.error}
        </p>
      </Show>
    </div>
  )
}
