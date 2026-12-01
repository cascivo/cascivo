/** The livo half of the island test: reads and writes a Preact signal owned outside livo. */
import type { Signal } from '@preact/signals-core'
import { render, shared } from 'livo'

function Counter(props: { count: Signal<number> }) {
  const count = shared(props.count)
  return (
    <div class="livo-counter">
      <output>{count.value}</output>
      <button onClick={() => (count.value = count.peek() + 1)}>livo +1</button>
    </div>
  )
}

export function mountCounter(el: Element, count: Signal<number>): () => void {
  return render(() => <Counter count={count} />, el)
}
