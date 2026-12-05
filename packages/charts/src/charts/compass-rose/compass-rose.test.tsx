import { describe, expect, it } from 'vitest'
import { act, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { CompassRose } from './compass-rose'

const flush = () => act(async () => {})

describe('CompassRose', () => {
  it('turns the card so the heading sits under the lubber line', () => {
    const { container } = render(
      <CompassRose title="Heading" value={45} width={240} height={240} />,
    )
    expect(container.querySelector('[data-card]')!.getAttribute('data-rotation')).toBe('-45')
    expect(container.querySelector('[data-lubber]')!.getAttribute('data-rotation')).toBe('0')
    expect(container.querySelector('[data-readout]')!.textContent).toBe('045°')
  })

  it('north-up keeps the card still and turns the pointer', () => {
    const { container } = render(
      <CompassRose title="H" value={-90} orientation="north-up" width={240} height={240} />,
    )
    expect(container.querySelector('[data-card]')!.getAttribute('data-rotation')).toBe('0')
    expect(container.querySelector('[data-lubber]')!.getAttribute('data-rotation')).toBe('270')
  })

  it('rotates the short way across north (359 → 1)', async () => {
    const { container, rerender } = render(
      <CompassRose title="H" value={359} orientation="north-up" width={240} height={240} />,
    )
    rerender(<CompassRose title="H" value={1} orientation="north-up" width={240} height={240} />)
    await flush()
    expect(container.querySelector('[data-lubber]')!.getAttribute('data-rotation')).toBe('361')
    expect(container.querySelector('[data-readout]')!.textContent).toBe('001°')
  })

  it('draws ticks with cardinal labels and thins labels on a small dial', () => {
    const { container } = render(<CompassRose title="H" value={0} width={240} height={240} />)
    expect(container.querySelectorAll('[data-tick="major"]').length).toBe(12)
    expect(container.querySelectorAll('[data-tick="minor"]').length).toBe(24)
    const labels = [...container.querySelectorAll('[data-label]')].map((n) => n.textContent)
    expect(labels).toEqual([
      'N',
      '30',
      '60',
      'E',
      '120',
      '150',
      'S',
      '210',
      '240',
      'W',
      '300',
      '330',
    ])

    const small = render(<CompassRose title="H" value={0} width={80} height={80} />)
    const few = small.container.querySelectorAll('[data-label]').length
    expect(few).toBeGreaterThan(0)
    expect(few).toBeLessThan(12)
  })

  it('renders setpoint, recommended sectors and the accessible table', () => {
    const { container, getByLabelText } = render(
      <CompassRose
        title="Autopilot"
        value={350}
        setpoint={10}
        recommended={[{ from: 340, to: 20 }]}
        labels={{ north: 'Nord' }}
        width={240}
        height={240}
      />,
    )
    expect(getByLabelText('Autopilot')).toBeTruthy()
    expect(container.querySelector('[data-setpoint]')).toBeTruthy()
    expect(container.querySelectorAll('[data-recommended]').length).toBe(1)
    expect(container.querySelector('[data-label]')!.textContent).toBe('Nord')
    const cells = [...container.querySelectorAll('td')].map((n) => n.textContent)
    expect(cells).toEqual(['350°', '010°', '-20°', '340°–020°'])
  })

  it('omits labels and readout when plain', () => {
    const { container } = render(
      <CompassRose title="H" value={10} plain width={120} height={120} />,
    )
    expect(container.querySelector('[data-label]')).toBeNull()
    expect(container.querySelector('[data-readout]')).toBeNull()
  })

  it('renders identical, quantized markup on the server', () => {
    const el = (
      <CompassRose
        title="H"
        value={123.456}
        setpoint={77}
        recommended={[{ from: 100, to: 140 }]}
        width={240}
        height={240}
      />
    )
    const a = renderToString(el)
    expect(renderToString(el)).toBe(a)
    for (const m of a.matchAll(/\bd="([^"]*)"/g)) {
      for (const tok of m[1]!.match(/-?\d+\.\d+/g) ?? []) {
        expect(tok.split('.')[1]!.length).toBeLessThanOrEqual(2)
      }
    }
  })
})
