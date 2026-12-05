import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { BrightnessControl } from './brightness-control'

afterEach(() => document.documentElement.removeAttribute('data-dim'))

describe('BrightnessControl', () => {
  it('renders a labelled slider with spoken percent', () => {
    render(<BrightnessControl defaultValue={70} />)
    const s = screen.getByRole('slider', { name: 'Brightness' })
    expect(s).toHaveAttribute('aria-valuetext', '70 percent')
    expect(s).toHaveAttribute('min', '40')
  })

  it('writes data-dim on <html> and reports the change', () => {
    const onValueChange = vi.fn()
    render(<BrightnessControl onValueChange={onValueChange} />)
    expect(document.documentElement.getAttribute('data-dim')).toBe('100')
    fireEvent.change(screen.getByRole('slider'), { target: { value: '55' } })
    expect(onValueChange).toHaveBeenCalledWith(55)
    expect(document.documentElement.getAttribute('data-dim')).toBe('55')
  })

  it('leaves <html> alone when apply is false', () => {
    render(<BrightnessControl apply={false} />)
    expect(document.documentElement.hasAttribute('data-dim')).toBe(false)
  })

  it('controlled: stays on the prop until the parent updates', () => {
    render(<BrightnessControl value={85} />)
    fireEvent.change(screen.getByRole('slider'), { target: { value: '40' } })
    expect(screen.getByRole('slider')).toHaveValue('85')
  })

  it('accepts a labels override', () => {
    render(<BrightnessControl labels={{ label: 'Dim', valueText: (v) => `${v}%` }} />)
    expect(screen.getByRole('slider', { name: 'Dim' })).toHaveAttribute('aria-valuetext', '100%')
  })
})
