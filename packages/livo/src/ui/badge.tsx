import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'

export interface BadgeProps {
  variant?:
    | 'default'
    | 'secondary'
    | 'success'
    | 'warning'
    | 'destructive'
    | 'outline'
    | 'info'
    | 'primary'
  size?: 'sm' | 'md'
  children?: JSX.Element
}

export function Badge(props: BadgeProps): JSX.Element {
  return (
    <span
      class={c.badge.badge}
      data-variant={props.variant ?? 'default'}
      data-size={props.size ?? 'md'}
    >
      {props.children}
    </span>
  )
}
