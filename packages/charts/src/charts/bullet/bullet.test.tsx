import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Bullet } from './bullet'

describe('Bullet', () => {
  it('renders a figure with label', () => {
    render(<Bullet value={72} target={80} ranges={[40, 70, 100]} label="Revenue %" />)
    expect(screen.getByText('Revenue %')).toBeDefined()
  })

  it('renders an svg', () => {
    const { container } = render(
      <Bullet value={50} target={60} ranges={[30, 60, 100]} label="Score" />,
    )
    expect(container.querySelector('svg')).toBeDefined()
  })

  it('applies className', () => {
    const { container } = render(
      <Bullet value={50} target={60} ranges={[30, 60, 100]} label="Score" className="my-bullet" />,
    )
    expect(container.querySelector('.my-bullet')).toBeDefined()
  })

  it('renders aria-live region for tooltip', () => {
    render(<Bullet value={72} target={80} ranges={[40, 70, 100]} label="Revenue %" />)
    expect(document.querySelector('[aria-live="polite"]')).toBeTruthy()
  })

  it('draws recommended ranges and announces the trend', () => {
    const { container } = render(
      <Bullet
        value={72}
        target={80}
        ranges={[40, 70, 100]}
        label="Load"
        recommended={[{ from: 60, to: 85 }]}
        trend="up"
      />,
    )
    const rec = container.querySelector('[data-recommended]')!
    expect(Number(rec.getAttribute('x'))).toBeCloseTo(180, 3)
    expect(Number(rec.getAttribute('width'))).toBeCloseTo(75, 3)
    expect(container.querySelector('[data-trend="up"]')).toBeTruthy()
    expect(container.querySelector('figure')!.getAttribute('aria-label')).toBe(
      'Load: value 72, target 80, rising',
    )
  })

  it('keeps the original label without instrument props', () => {
    const { container } = render(<Bullet value={1} target={2} ranges={[3]} label="L" />)
    expect(container.querySelector('figure')!.getAttribute('aria-label')).toBe(
      'L: value 1, target 2',
    )
    expect(container.querySelector('[data-recommended], [data-trend]')).toBeNull()
  })
})
