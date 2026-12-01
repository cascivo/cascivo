import { classes as c } from '@cascivo/css'
import { render, signal } from '@cascivo/livo'

const n = signal(0)
render(
  () => (
    <div class={c.card.card}>
      <button type="button" onClick={() => (n.value += 1)}>
        {n.value}
      </button>
    </div>
  ),
  document.body,
)
