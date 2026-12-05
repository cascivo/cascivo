import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AlertCounter } from './alert-counter'

describe('AlertCounter', () => {
  it('labels the whole control with the summary', () => {
    render(
      <AlertCounter
        items={[
          { id: '1', severity: 'critical', raisedAt: 1 },
          { id: '2', severity: 'low', raisedAt: 1 },
        ]}
      />,
    )
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      '2 alerts, 1 unacknowledged: 1 Critical, 1 Low',
    )
  })

  it('flashes only unacknowledged tiers, by tier', () => {
    const { container } = render(
      <AlertCounter
        items={[
          { id: '1', severity: 'critical', raisedAt: 1 },
          { id: '2', severity: 'high', raisedAt: 1, acknowledged: true },
          { id: '3', severity: 'medium', raisedAt: 1 },
        ]}
      />,
    )
    expect(container.querySelector('[data-severity="critical"]')).toHaveAttribute(
      'data-flash',
      'fast',
    )
    expect(container.querySelector('[data-severity="high"]')).not.toHaveAttribute('data-flash')
    expect(container.querySelector('[data-severity="medium"]')).not.toHaveAttribute('data-unacked')
  })

  it('has no tiers when empty', () => {
    render(<AlertCounter items={[]} />)
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'No alerts')
  })
})
