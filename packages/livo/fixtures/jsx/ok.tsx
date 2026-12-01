import { signal } from '@cascivo/livo'

const n = signal(0)
export const ok = (
  <label for="x" class="a">
    <input id="x" value={n.value} onInput={(e) => (n.value = e.currentTarget.value.length)} />
  </label>
)
