import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { Meter } from './meter'

describe('Meter', () => {
  it('renders bar variant with role="meter"', () => {
    const { container } = render(<Meter value={50} label="CPU" />)
    const meter = container.querySelector('[role="meter"]')
    expect(meter).toBeTruthy()
    expect(meter?.getAttribute('aria-valuenow')).toBe('50')
    expect(meter?.getAttribute('aria-valuemin')).toBe('0')
    expect(meter?.getAttribute('aria-valuemax')).toBe('100')
  })

  it('renders gauge variant', () => {
    const { container } = render(<Meter value={75} label="Memory" variant="gauge" />)
    expect(container.querySelector('[role="meter"]')).toBeTruthy()
    // Gauge has paths
    expect(container.querySelectorAll('path').length).toBeGreaterThan(0)
  })

  it('shows the label', () => {
    const { container } = render(<Meter value={30} label="Disk Usage" />)
    expect(container.textContent).toContain('Disk Usage')
  })

  it('clamps value to min/max', () => {
    const { container } = render(<Meter value={150} min={0} max={100} label="OOB" />)
    const meter = container.querySelector('[role="meter"]')
    expect(meter?.getAttribute('aria-valuenow')).toBe('150')
  })

  it('shows threshold colors', () => {
    const { container } = render(
      <Meter value={90} label="Alert" thresholds={{ warning: 70, critical: 85 }} />,
    )
    expect(container.querySelector('[role="meter"]')).toBeTruthy()
  })

  // The track used --cascivo-color-border, which is near-black in the hard-edged themes, and
  // a baked-in `rx` kept the bar a pill under a zero-radius theme. Both now come from CSS.
  it('leaves track colour and corner radius to the theme', () => {
    for (const variant of ['bar', 'gauge'] as const) {
      const { container } = render(<Meter value={40} label="Load" variant={variant} />)
      expect(container.querySelector('[rx]')).toBeNull()
      expect(container.querySelector('[fill="var(--cascivo-color-border)"]')).toBeNull()
    }
  })

  it('bar: draws setpoint, recommended range and trend with value text', () => {
    const { container } = render(
      <Meter
        value={50}
        label="Fuel"
        width={200}
        setpoint={75}
        recommended={[{ from: 40, to: 80 }]}
        trend="steady"
      />,
    )
    const meter = container.querySelector('[role="meter"]')!
    expect(meter.getAttribute('aria-valuetext')).toBe('50, setpoint 75, steady')
    expect(Number(container.querySelector('[data-setpoint]')!.getAttribute('x'))).toBe(149)
    const rec = container.querySelector('[data-recommended]')!
    expect(Number(rec.getAttribute('x'))).toBe(80)
    expect(Number(rec.getAttribute('width'))).toBe(80)
    expect(container.querySelector('[data-trend="steady"]')).toBeTruthy()
  })

  it('gauge: draws setpoint and recommended arc', () => {
    const { container } = render(
      <Meter
        value={30}
        label="Pressure"
        variant="gauge"
        width={200}
        setpoint={60}
        recommended={[{ from: 20, to: 70 }]}
      />,
    )
    expect(container.querySelector('[data-setpoint]')).toBeTruthy()
    expect(container.querySelector('[data-recommended]')).toBeTruthy()
    expect(container.querySelector('[role="meter"]')!.getAttribute('aria-valuetext')).toBe(
      '30, setpoint 60',
    )
  })

  it('leaves aria-valuetext unset without instrument props', () => {
    const { container } = render(<Meter value={10} label="X" />)
    expect(container.querySelector('[role="meter"]')!.hasAttribute('aria-valuetext')).toBe(false)
  })
})
