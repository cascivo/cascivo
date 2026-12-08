import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { LineChart } from './line-chart'

type Row = { x: number; y: number }

const dense = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ x: i, y: Math.sin(i / 50) * 100 + (i % 7) }))

const x = (d: Row) => d.x
const y = (d: Row) => d.y

describe('LineChart with dense data', () => {
  // Spreading 200k values into Math.min/Math.max threw RangeError (~125k arguments).
  it('renders 200k points without a RangeError', () => {
    expect(() =>
      render(
        <LineChart
          title="Dense"
          series={[{ id: 'a', label: 'A', data: dense(200_000) }]}
          x={x}
          y={y}
          width={600}
          height={300}
          decimate
        />,
      ),
    ).not.toThrow()
  }, 60_000)

  // The hidden table used to mount every row whatever `decimate` said: 10k points were
  // 30k nodes and 100k points took 2.2s to mount.
  it('builds the fallback table from the decimated series, with an "N of M" caption', () => {
    const { container } = render(
      <LineChart
        title="Dense"
        series={[{ id: 'a', label: 'A', data: dense(200_000) }]}
        x={x}
        y={y}
        width={600}
        height={300}
        decimate
      />,
    )
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1000)
    expect(container.querySelectorAll('tbody td')).toHaveLength(2000)
    expect(container.querySelector('caption')?.textContent).toBe('Dense (1,000 of 200,000 points)')
  })

  it('lists the union of every series’ kept points, in x order', () => {
    const a = dense(2000)
    const b = dense(2000).map((d) => ({ ...d, y: -d.y + (d.x === 1500 ? 1e4 : 0) }))
    const { container } = render(
      <LineChart
        title="Two"
        series={[
          { id: 'a', label: 'A', data: a },
          { id: 'b', label: 'B', data: b },
        ]}
        x={x}
        y={y}
        width={600}
        height={300}
        decimate={{ method: 'minmax', threshold: 100 }}
      />,
    )
    const firstCells = [...container.querySelectorAll('tbody tr')].map((tr) =>
      Number(tr.querySelector('td')?.textContent),
    )
    expect(firstCells.length).toBeGreaterThan(100)
    expect(firstCells.length).toBeLessThan(2000)
    expect(firstCells).toEqual([...firstCells].sort((p, q) => p - q))
    // B's spike is kept by B's decimation, so its row is in the table.
    expect(firstCells).toContain(1500)
    expect(container.querySelector('caption')?.textContent).toBe(
      `Two (${firstCells.length.toLocaleString('en')} of 2,000 points)`,
    )
  })

  it('keeps every row and the bare title when the data fits the threshold', () => {
    const { container } = render(
      <LineChart
        title="Small"
        series={[{ id: 'a', label: 'A', data: dense(50) }]}
        x={x}
        y={y}
        width={600}
        height={300}
        decimate
      />,
    )
    expect(container.querySelectorAll('tbody tr')).toHaveLength(50)
    expect(container.querySelector('caption')?.textContent).toBe('Small')
  })
})
