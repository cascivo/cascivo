import { render, screen, fireEvent, cleanup } from '@testing-library/preact'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import { count, modalOpen } from '../src/store'

afterEach(() => {
  cleanup()
  count.value = 0
  modalOpen.value = false
})

describe('cascivo under Preact 11 (preact/compat)', () => {
  it('a module-level @preact/signals store drives a cascivo Badge', async () => {
    render(<App />)
    expect(screen.getByText('Count: 0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Increment' }))
    expect(await screen.findByText('Count: 1')).toBeTruthy()
    count.value = 5
    expect(await screen.findByText('Count: 5')).toBeTruthy()
  })

  it('opens the Modal overlay from the store', async () => {
    render(<App />)
    const dialog = document.querySelector('dialog') as HTMLDialogElement
    expect(dialog.open).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }))
    await screen.findByText('Hello from Preact 11')
    expect(modalOpen.value).toBe(true)
    expect(dialog.hasAttribute('open')).toBe(true)
  })
})
