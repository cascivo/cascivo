import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import { resetStore } from '../src/store'

describe('mail', () => {
  beforeEach(() => resetStore())

  it('lists the inbox with unread rows marked', () => {
    render(<App />)
    const list = screen.getByRole('region', { name: 'Inbox' })
    expect(within(list).getAllByText('Unread')).toHaveLength(2)
    expect(within(list).getAllByText('Graphite review, round two').length).toBeGreaterThan(0)
  })

  it('reads a message: opening it clears its unread dot', () => {
    render(<App />)
    const list = screen.getByRole('region', { name: 'Inbox' })
    fireEvent.click(within(list).getByText('Your boarding pass for Lisbon'))
    expect(within(list).getAllByText('Unread')).toHaveLength(1)
    const reader = screen.getByRole('region', { name: 'Message' })
    expect(
      within(reader).getByRole('heading', { name: 'Your boarding pass for Lisbon' }),
    ).toBeTruthy()
  })

  it('switches views from the pane', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Sent/ }))
    expect(screen.getByRole('heading', { level: 1, name: 'Sent' })).toBeInTheDocument()
    expect(screen.getAllByText('Re: Graphite review').length).toBeGreaterThan(0)
  })

  it('composes, validates the address, and sends into Sent', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Compose' }))
    const sendButton = await screen.findByRole('button', { name: 'Send' })
    fireEvent.click(sendButton)
    expect(screen.getByText('Enter an email address.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'jonas@weber.example' } })
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Thursday works' } })
    fireEvent.click(sendButton)
    expect(await screen.findByText('Message sent')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Sent/ }))
    expect(screen.getAllByText('Thursday works').length).toBeGreaterThan(0)
  })

  it('wears the graphite theme on the document and flips to dark', () => {
    render(<App />)
    expect(document.documentElement.getAttribute('data-theme')).toBe('graphite')
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('graphite-dark')
  })
})
