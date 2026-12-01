import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { splitProps } from '../data-runtime.ts'
import type { Html } from './internal.ts'

export interface ButtonProps extends Html<'button'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  children?: JSX.Element
}

export function Button(props: ButtonProps): JSX.Element {
  const [l, rest] = splitProps(props, ['variant', 'size', 'loading', 'children', 'class'])
  return (
    <button
      type="button"
      {...rest}
      class={l.class ? `${c.button.button} ${l.class}` : c.button.button}
      data-variant={l.variant ?? 'primary'}
      data-size={l.size ?? 'md'}
      data-state={l.loading ? 'loading' : 'idle'}
      aria-busy={l.loading || undefined}
      disabled={rest.disabled || l.loading}
    >
      <span class={c.button.label}>{l.children}</span>
    </button>
  )
}
