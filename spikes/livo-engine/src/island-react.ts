/** The React 19 half of the island test, through @preact/signals-react like @cascivo/core. */
import type { Signal } from '@preact/signals-core'
import { useSignals } from '@preact/signals-react/runtime'
import { createElement, type ReactElement } from 'react'

export function ReactCounter(props: { count: Signal<number> }): ReactElement {
  useSignals()
  return createElement(
    'div',
    { className: 'react-counter' },
    createElement('output', null, props.count.value),
    createElement('button', { onClick: () => props.count.value++ }, 'react +1'),
  )
}
