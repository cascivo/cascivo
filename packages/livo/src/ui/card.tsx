import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'
import { Show } from '../runtime.ts'

export interface CardProps {
  variant?: 'default' | 'outlined' | 'elevated'
  padding?: 'none' | 'sm' | 'md' | 'lg'
  title?: JSX.Element
  footer?: JSX.Element
  children?: JSX.Element
}

export function Card(props: CardProps): JSX.Element {
  return (
    <div
      class={c.card.card}
      data-cascivo-card=""
      data-variant={props.variant ?? 'default'}
      data-padding={props.padding ?? 'md'}
    >
      <Show when={props.title}>
        <div class={c.card.header}>
          <h3 class={c.card.title}>{props.title}</h3>
        </div>
      </Show>
      <div class={c.card.content}>{props.children}</div>
      <Show when={props.footer}>
        <div class={c.card.footer}>{props.footer}</div>
      </Show>
    </div>
  )
}
