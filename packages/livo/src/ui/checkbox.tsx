import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { Show } from '../runtime.ts'
import { createSignal, splitProps } from '../data-runtime.ts'
import { type Ev, type Html, invalid } from './internal.ts'

export interface CheckboxProps extends Omit<
  Html<'input'>,
  'size' | 'type' | 'onInput' | 'onChange'
> {
  label?: JSX.Element
  onInput?: (e: Ev<HTMLInputElement>) => void
  onValueChange?: (checked: boolean) => void
}

export function Checkbox(props: CheckboxProps): JSX.Element {
  const [l, rest] = splitProps(props, [
    'label',
    'onValueChange',
    'class',
    'checked',
    'aria-invalid',
  ])
  // Uncontrolled use still needs `data-state` to follow the box; a `checked` prop wins.
  const [local, setLocal] = createSignal(false)
  const checked = () => l.checked ?? local()
  return (
    <label
      class={c.checkbox.wrapper}
      data-state={checked() ? 'checked' : 'unchecked'}
      data-disabled={rest.disabled ? 'true' : undefined}
    >
      <input
        {...rest}
        type="checkbox"
        class={c.checkbox.input}
        checked={checked()}
        aria-invalid={invalid(l['aria-invalid'], undefined)}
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
  )
}
