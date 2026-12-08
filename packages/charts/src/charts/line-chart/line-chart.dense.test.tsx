import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { LineChart } from './line-chart'

type Row = { x: number; y: number }

const dense = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ x: i, y: Math.sin(i / 50) * 100 + (i % 7) }))

describe('LineChart with dense data', () => {
  // Spreading 200k values into Math.min/Math.max threw RangeError (~125k arguments).
  it('renders 200k points without a RangeError', () => {
    expect(() =>
      render(
        <LineChart
          title="Dense"
          series={[{ id: 'a', label: 'A', data: dense(200_000) }]}
          x={(d: Row) => d.x}
          y={(d: Row) => d.y}
          width={600}
          height={300}
          decimate
        />,
      ),
    ).not.toThrow()
  }, 60_000)
})
