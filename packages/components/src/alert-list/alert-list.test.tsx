import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { AlertList, type AlertListItem } from './alert-list'
import { alertSummary } from './summary'
import { countAlerts } from './severity'

const items: AlertListItem[] = [
  { id: 'l', severity: 'low', raisedAt: 1, title: 'Door open' },
  { id: 'c', severity: 'critical', raisedAt: 2, title: 'Engine fire' },
  { id: 'h', severity: 'high', raisedAt: 3, title: 'Bilge high', acknowledged: true },
]

describe('AlertList', () => {
  it('orders by priority', () => {
    render(<AlertList items={items} />)
    const titles = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(titles[0]).toContain('Engine fire')
    expect(titles[1]).toContain('Bilge high')
    expect(titles[2]).toContain('Door open')
  })

  it('shows state as text and flash tier only while unacked', () => {
    render(<AlertList items={items} />)
    const [crit, high] = screen.getAllByRole('listitem')
    expect(crit).toHaveAttribute('data-flash', 'fast')
    expect(crit).toHaveTextContent('Unacknowledged')
    expect(high).not.toHaveAttribute('data-flash')
  })

  it('fires onSelect and onAcknowledge', () => {
    const onSelect = vi.fn()
    const onAcknowledge = vi.fn()
    render(<AlertList items={items} onSelect={onSelect} onAcknowledge={onAcknowledge} />)
    fireEvent.click(screen.getByText('Engine fire').closest('button')!)
    expect(onSelect).toHaveBeenCalledWith('c')
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge Engine fire' }))
    expect(onAcknowledge).toHaveBeenCalledWith('c')
    expect(screen.getAllByRole('button', { name: /^Acknowledge / })).toHaveLength(1)
  })

  it('filters to unacked', () => {
    render(<AlertList items={items} unackedOnly />)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('renders the empty state', () => {
    render(<AlertList items={[]} />)
    expect(screen.getByText('No active alerts')).toBeInTheDocument()
  })

  it('announces arrivals assertively for unacked critical, not the initial set', async () => {
    vi.useFakeTimers()
    const { rerender } = render(<AlertList items={items} />)
    vi.advanceTimersByTime(100)
    expect(document.querySelector('[aria-live="assertive"]')?.textContent ?? '').toBe('')
    rerender(
      <AlertList
        items={[...items, { id: 'n', severity: 'critical', raisedAt: 9, title: 'Flooding' }]}
      />,
    )
    await act(async () => {
      await Promise.resolve()
    })
    vi.advanceTimersByTime(100)
    expect(document.querySelector('[aria-live="assertive"]')).toHaveTextContent(
      'Critical: Flooding',
    )
    vi.useRealTimers()
  })
})

describe('alertSummary', () => {
  it('summarises totals, unacked and tiers', () => {
    expect(alertSummary(countAlerts(items))).toBe(
      '3 alerts, 1 unacknowledged: 1 Critical, 1 High, 1 Low',
    )
    expect(alertSummary(countAlerts([]))).toBe('No alerts')
  })
})
