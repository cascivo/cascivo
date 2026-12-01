import { FIELD_ERROR } from '../field-error.ts'
import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { Show } from '../runtime.ts'
import { createSignal, createUniqueId, splitProps } from '../data-runtime.ts'
import { describedBy, type Ev, type Html, invalid } from './internal.ts'

export interface CheckboxProps extends Omit<
  Html<'input'>,
  'size' | 'type' | 'onInput' | 'onChange'
> {
  label?: JSX.Element
  error?: string | undefined
  /** Spread-carried error (`form.field(x).input`); the `error` prop wins. */
  [FIELD_ERROR]?: string | undefined
  description?: JSX.Element
  onInput?: (e: Ev<HTMLInputElement>) => void
  onValueChange?: (checked: boolean) => void
}

export function Checkbox(props: CheckboxProps): JSX.Element {
  const [l, rest] = splitProps(props, [
    'label',
    'error',
    'description',
    'id',
    'onValueChange',
    'class',
    'checked',
    'aria-invalid',
    'aria-describedby',
  ])
  const uid = createUniqueId()
  const err = () => l.error ?? props[FIELD_ERROR]
  const id = () => l.id ?? rest.name ?? uid
  // Uncontrolled use still needs `data-state` to follow the box; a `checked` prop wins.
  const [local, setLocal] = createSignal(false)
  const checked = () => l.checked ?? local()
  // The checkbox contract has no error/description slot, so these reuse the field-level parts
  // (`cv-field-error` / `cv-field-description`), rendered as siblings of the label.
  return (
    <>
      <label
        class={c.checkbox.wrapper}
        data-state={checked() ? 'checked' : 'unchecked'}
        data-disabled={rest.disabled ? 'true' : undefined}
      >
        <input
          {...rest}
          type="checkbox"
          id={id()}
          class={c.checkbox.input}
          checked={checked()}
          aria-invalid={invalid(l['aria-invalid'], err())}
          aria-describedby={describedBy(l['aria-describedby'], id(), err(), l.description)}
          onChange={(e) => {
            const next = e.currentTarget.checked
            // Controlled: the parent owns the value, so undo a toggle it did not accept.
            if (l.checked !== undefined) e.currentTarget.checked = l.checked
            else setLocal(next)
            l.onValueChange?.(next)
          }}
        />
        <span class={c.checkbox.control} aria-hidden="true" />
        <Show when={l.label}>
          <span class={c.checkbox.label}>{l.label}</span>
        </Show>
      </label>
      <Show when={err()}>
        <p class={c.field.error} id={`${id()}-error`} role="alert">
          {err()}
        </p>
      </Show>
      <Show when={!err() && l.description}>
        <p class={c.field.description} id={`${id()}-hint`}>
          {l.description}
        </p>
      </Show>
    </>
  )
}
