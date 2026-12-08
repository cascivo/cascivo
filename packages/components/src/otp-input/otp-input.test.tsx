import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { OtpInput } from './otp-input'

describe('OtpInput', () => {
  it('renders 6 inputs by default', () => {
    render(<OtpInput value="" onValueChange={() => {}} />)
    const inputs = screen.getAllByRole('textbox')
    expect(inputs).toHaveLength(6)
  })

  it('renders the specified number of inputs', () => {
    render(<OtpInput length={4} value="" onValueChange={() => {}} />)
    const inputs = screen.getAllByRole('textbox')
    expect(inputs).toHaveLength(4)
  })

  it('fills slots from value prop', () => {
    render(<OtpInput value="123" onValueChange={() => {}} />)
    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[]
    expect(inputs[0]?.value).toBe('1')
    expect(inputs[1]?.value).toBe('2')
    expect(inputs[2]?.value).toBe('3')
    expect(inputs[3]?.value).toBe('')
  })

  it('calls onValueChange when typing', async () => {
    const handler = vi.fn()
    render(<OtpInput value="" onValueChange={handler} />)
    const inputs = screen.getAllByRole('textbox')
    await userEvent.click(inputs[0]!)
    await userEvent.keyboard('5')
    expect(handler).toHaveBeenCalledWith('5')
  })

  it('first input has autocomplete=one-time-code', () => {
    render(<OtpInput value="" onValueChange={() => {}} />)
    const inputs = screen.getAllByRole('textbox')
    expect(inputs[0]).toHaveAttribute('autocomplete', 'one-time-code')
  })

  it('is disabled when disabled prop set', () => {
    render(<OtpInput value="" onValueChange={() => {}} disabled />)
    const inputs = screen.getAllByRole('textbox')
    inputs.forEach((input) => expect(input).toBeDisabled())
  })

  it('has group role with aria-label', () => {
    render(<OtpInput value="" onValueChange={() => {}} />)
    expect(screen.getByRole('group')).toBeTruthy()
  })

  it('each slot has an aria-label', () => {
    render(<OtpInput length={3} value="" onValueChange={() => {}} />)
    expect(screen.getByLabelText('Digit 1')).toBeTruthy()
    expect(screen.getByLabelText('Digit 2')).toBeTruthy()
    expect(screen.getByLabelText('Digit 3')).toBeTruthy()
  })

  it('distributes a valid pasted code across slots', async () => {
    const handler = vi.fn()
    render(<OtpInput value="" onValueChange={handler} />)
    const inputs = screen.getAllByRole('textbox')
    await userEvent.click(inputs[0]!)
    await userEvent.paste('123456')
    expect(handler).toHaveBeenCalledWith('123456')
  })

  it('does not prevent default for an empty or invalid paste', () => {
    render(<OtpInput value="" onValueChange={() => {}} />)
    const input = screen.getAllByRole('textbox')[0]!
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: () => '' },
    })
    input.dispatchEvent(event)
    // A non-prevented paste keeps the input paste-friendly (Lighthouse audit).
    expect(event.defaultPrevented).toBe(false)
  })

  // jsdom has no layout, so the rule is asserted on the stylesheet. A fixed 2.75rem width made
  // six cells (304px with gaps) overflow a padded card on a 320px screen.
  it('lets its cells shrink to fit a narrow container', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const css = readFileSync(join(here, 'otp-input.module.css'), 'utf8')
    const slot = /\.slot \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(slot).toMatch(/flex: 0 1 2\.75rem;/)
    expect(slot).toMatch(/min-inline-size: 0;/)
    expect(slot).not.toMatch(/(^|[^-])width:/)
  })
})

// Regression (2026-12 B7): the controlled value was mirrored into a signal during render.
describe('OtpInput controlled value', () => {
  it('follows a controlled value changed after mount, without render-phase warnings', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onValueChange = vi.fn()
    function Controlled() {
      const [v, setV] = useState('')
      return (
        <>
          <button type="button" onClick={() => setV('1234')}>
            fill
          </button>
          <OtpInput
            length={4}
            value={v}
            onValueChange={(next) => {
              onValueChange(next)
              setV(next)
            }}
          />
        </>
      )
    }
    render(<Controlled />)
    await userEvent.click(screen.getByRole('button', { name: 'fill' }))
    const inputs = screen.getAllByRole('textbox')
    expect(inputs.map((i) => (i as HTMLInputElement).value)).toEqual(['1', '2', '3', '4'])
    await userEvent.click(inputs[3]!)
    await userEvent.keyboard('{Backspace}')
    expect(onValueChange).toHaveBeenLastCalledWith('123')
    expect(screen.getAllByRole('textbox').map((i) => (i as HTMLInputElement).value)).toEqual([
      '1',
      '2',
      '3',
      '',
    ])
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})

describe('OtpInput uncontrolled', () => {
  it('starts from defaultValue, updates on input and still reports changes', async () => {
    const onValueChange = vi.fn()
    render(<OtpInput length={4} defaultValue="12" onValueChange={onValueChange} />)
    const values = () => screen.getAllByRole('textbox').map((i) => (i as HTMLInputElement).value)
    expect(values()).toEqual(['1', '2', '', ''])
    await userEvent.click(screen.getAllByRole('textbox')[2]!)
    await userEvent.keyboard('3')
    expect(values()).toEqual(['1', '2', '3', ''])
    expect(onValueChange).toHaveBeenCalledWith('123')
  })
})
