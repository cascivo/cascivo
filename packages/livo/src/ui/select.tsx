import { FIELD_ERROR } from '../field-error.ts'
import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { For, Show } from '../runtime.ts'
import { createEffect, createUniqueId, splitProps } from '../data-runtime.ts'
import { describedBy, type Ev, type Html, invalid } from './internal.ts'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends Omit<Html<'select'>, 'size' | 'onInput' | 'value'> {
  label?: JSX.Element
  error?: string | undefined
  /** Spread-carried error (`form.field(x).input`); the `error` prop wins. */
  [FIELD_ERROR]?: string | undefined
  description?: JSX.Element
  size?: 'sm' | 'md' | 'lg'
  options?: readonly SelectOption[]
  value?: string | number | undefined
  onInput?: (e: Ev<HTMLSelectElement>) => void
  onValueChange?: (value: string) => void
  /** Raw `<option>`s, used when `options` is not given. */
  children?: JSX.Element
}

export function Select(props: SelectProps): JSX.Element {
  const [l, rest] = splitProps(props, [
    'label',
    'error',
    'description',
    'size',
    'id',
    'options',
    'value',
    'children',
    'onInput',
    'onValueChange',
    'aria-invalid',
    'aria-describedby',
  ])
  const uid = createUniqueId()
  const err = () => l.error ?? props[FIELD_ERROR]
  const id = () => l.id ?? rest.name ?? uid
  let el: HTMLSelectElement | undefined
  // `value` as an attribute runs before the options exist; set it once they are in the DOM.
  createEffect(() => {
    // Track the options themselves: a same-length swap remounts the <option>s and drops the selection.
    for (const o of l.options ?? []) void o.value
    void l.children
    if (el && l.value !== undefined) el.value = String(l.value)
  })
  return (
    <div class={c.select.wrapper} data-state={err() ? 'error' : 'idle'} data-size={l.size ?? 'md'}>
      <Show when={l.label}>
        <label class={c.select.label} for={id()}>
          {l.label}
        </label>
      </Show>
      <div class={c.select.field}>
        <select
          {...rest}
          ref={(e) => (el = e)}
          id={id()}
          class={c.select.select}
          aria-invalid={invalid(l['aria-invalid'], err())}
          aria-describedby={describedBy(l['aria-describedby'], id(), err(), l.description)}
          onInput={(e) => {
            l.onInput?.(e)
            l.onValueChange?.(e.currentTarget.value)
          }}
        >
          <Show when={l.options} fallback={l.children}>
            <For each={l.options}>
              {(o) => (
                <option value={o.value} disabled={o.disabled}>
                  {o.label}
                </option>
              )}
            </For>
          </Show>
        </select>
        <span class={c.select.chevron} aria-hidden="true" />
      </div>
      <Show when={err()}>
        <span class={c.select.error} id={`${id()}-error`} role="alert">
          {err()}
        </span>
      </Show>
      <Show when={!err() && l.description}>
        <span class={c.select.hint} id={`${id()}-hint`}>
          {l.description}
        </span>
      </Show>
    </div>
  )
}
