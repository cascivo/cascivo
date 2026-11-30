/** js-framework-benchmark-shaped keyed table. Every row also reads the global `selected` signal. */
import { batch, For, onCleanup, render, signal, type State } from 'livo'

export interface Row {
  id: number
  label: State<string>
}

const ADJ = ['pretty', 'large', 'big', 'small', 'tall', 'short', 'long', 'handsome', 'plain']
const COL = ['red', 'yellow', 'blue', 'green', 'pink', 'brown', 'purple', 'orange', 'white']
const NOUN = ['table', 'chair', 'house', 'bbq', 'desk', 'car', 'pony', 'cookie', 'sandwich']

/**
 * Module-level state that outlives every table (think theme or session). Every row reads it,
 * so a row that is not disposed stays reachable from here: this is the leak test's probe.
 */
export const density = signal<'compact' | 'comfy'>('compact')

export function createTable(options: { probe?: boolean } = {}) {
  let nextId = 1
  let seed = 1
  // Park-Miller: deterministic labels, so both engines render identical text.
  const pick = (list: readonly string[]): string => {
    seed = (seed * 16807) % 2147483647
    return list[seed % list.length]!
  }
  const rows = signal<Row[]>([])
  const selected = signal(0)
  const stats = { cleanups: 0, rowRuns: 0 }

  const build = (n: number): Row[] =>
    Array.from({ length: n }, () => ({
      id: nextId++,
      label: signal(`${pick(ADJ)} ${pick(COL)} ${pick(NOUN)}`),
    }))

  const ops = {
    run(n = 10_000) {
      rows.value = build(n)
    },
    update() {
      batch(() => {
        const r = rows.peek()
        for (let i = 0; i < r.length; i += 10) r[i]!.label.value = `${r[i]!.label.peek()} !!!`
      })
    },
    swap() {
      const r = rows.peek().slice()
      if (r.length < 999) return
      const t = r[1]!
      r[1] = r[998]!
      r[998] = t
      rows.value = r
    },
    clear() {
      rows.value = []
    },
    select(id: number) {
      selected.value = id
    },
  }

  function RowView(props: { row: Row }) {
    onCleanup(() => stats.cleanups++)
    const row = props.row
    return (
      <tr
        class={(options.probe ? stats.rowRuns++ : 0, selected.value === row.id ? 'danger' : '')}
        data-density={density.value}
      >
        <td>{row.id}</td>
        <td>
          <a onClick={() => ops.select(row.id)}>{row.label.value}</a>
        </td>
      </tr>
    )
  }

  function Table() {
    return (
      <table>
        <tbody>
          <For each={rows.value}>{(row) => <RowView row={row} />}</For>
        </tbody>
      </table>
    )
  }

  return {
    rows,
    selected,
    density,
    stats,
    ops,
    mount: (el: Element) => render(() => <Table />, el),
  }
}
