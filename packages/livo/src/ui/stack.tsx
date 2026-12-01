import { c } from './classes.ts'
import type { JSX } from '../jsx.d.ts'

export interface StackProps {
  /** Main axis; a stack is vertical unless told otherwise. */
  direction?: 'vertical' | 'horizontal'
  /** Space step (`--cascivo-space-<n>`); omitted keeps the unit's default. */
  gap?: number
  wrap?: boolean
  children?: JSX.Element
}

// The contract's `stack` unit is a z-axis layer pile; one-axis flow is the `flex` unit.
export function Stack(props: StackProps): JSX.Element {
  return (
    <div
      class={c.flex.flex}
      data-direction={props.direction ?? 'vertical'}
      data-wrap={props.wrap ? '' : undefined}
      style={
        props.gap === undefined ? undefined : { '--_flex-gap': `var(--cascivo-space-${props.gap})` }
      }
    >
      {props.children}
    </div>
  )
}
