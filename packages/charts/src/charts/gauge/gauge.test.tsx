import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { Gauge } from './gauge'

describe('Gauge', () => {
  it('points the needle proportionally to (value-min)/(max-min)', () => {
    const { container } = render(
      <Gauge title="G" value={50} min={0} max={100} width={240} height={240} />,
    )
    const needle = container.querySelector('[data-needle]')!
    expect(Number(needle.getAttribute('data-frac'))).toBeCloseTo(0.5, 3)
  })

  it('clamps out-of-range values', () => {
    const { container } = render(
      <Gauge title="G" value={500} min={0} max={100} width={240} height={240} />,
    )
    expect(Number(container.querySelector('[data-needle]')!.getAttribute('data-frac'))).toBe(1)
  })

  it('renders threshold zones', () => {
    const { container } = render(
      <Gauge
        title="G"
        value={40}
        width={240}
        height={240}
        thresholds={[
          { upTo: 50, color: 'green' },
          { upTo: 100, color: 'red' },
        ]}
      />,
    )
    expect(container.querySelectorAll('[data-zone]').length).toBe(2)
  })

  it('renders a readout and an a11y title', () => {
    const { container, getByLabelText } = render(
      <Gauge title="Speed" value={30} unit="%" width={240} height={240} />,
    )
    expect(getByLabelText('Speed')).toBeTruthy()
    expect(container.querySelector('[data-readout]')!.textContent).toBe('30%')
  })

  it('draws a setpoint, recommended ranges and a trend arrow', () => {
    const { container } = render(
      <Gauge
        title="Engine"
        value={40}
        setpoint={60}
        recommended={[
          { from: 30, to: 70 },
          { from: 90, to: 80 },
        ]}
        trend="down"
        width={240}
        height={240}
      />,
    )
    expect(container.querySelector('[data-setpoint]')).toBeTruthy()
    expect(container.querySelectorAll('[data-recommended]').length).toBe(2)
    expect(container.querySelector('[data-trend="down"]')).toBeTruthy()
    const cells = [...container.querySelectorAll('td')].map((n) => n.textContent)
    expect(cells).toEqual(['40', '0–100', '60', '30–70', '90–80', 'falling'])
  })

  it('renders none of the instrument marks by default', () => {
    const { container } = render(<Gauge title="G" value={40} width={240} height={240} />)
    expect(container.querySelector('[data-setpoint], [data-recommended], [data-trend]')).toBeNull()
    expect(container.querySelectorAll('tr').length).toBe(2)
  })
})
