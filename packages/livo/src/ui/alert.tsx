import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { Show } from '../runtime.ts'

export interface AlertProps {
  variant?: 'default' | 'info' | 'success' | 'warning' | 'destructive'
  title?: JSX.Element
  children?: JSX.Element
}

export function Alert(props: AlertProps): JSX.Element {
  return (
    <div
      class={c.alert.alert}
      role={props.variant === 'destructive' || props.variant === 'warning' ? 'alert' : 'status'}
      data-variant={props.variant ?? 'default'}
    >
      <div class={c.alert.body}>
        <Show when={props.title}>
          <div class={c.alert.title}>{props.title}</div>
        </Show>
        <div class={c.alert.content}>{props.children}</div>
      </div>
    </div>
  )
}
