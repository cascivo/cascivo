import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import userEvent from '@testing-library/user-event'
import type { ToneInput } from '@cascivo/core'
import { ToastProvider, useToast, dismissAllToasts } from './toast'

afterEach(() => dismissAllToasts())

function Trigger({ duration }: { duration?: number }) {
  const { toast } = useToast()
  return (
    <button
      type="button"
      onClick={() => toast({ title: 'Saved', description: 'Your changes are safe', duration })}
    >
      Notify
    </button>
  )
}

describe('Toast icon', () => {
  function Tone({ variant }: { variant?: 'success' | 'default' }) {
    const { toast } = useToast()
    return (
      <button type="button" onClick={() => toast({ title: 'T', ...(variant ? { variant } : {}) })}>
        Go
      </button>
    )
  }

  it('renders an aria-hidden icon for a toned toast', async () => {
    const { container } = render(
      <ToastProvider>
        <Tone variant="success" />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await screen.findByText('T')
    const icon = container.ownerDocument.querySelector('[class*="icon"]')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
  })

  it('renders no icon for the default tone', async () => {
    render(
      <ToastProvider>
        <Tone />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await screen.findByText('T')
    expect(document.querySelector('[class*="icon"]')).toBeNull()
  })
})

describe('Toast', () => {
  it('shows a toast when triggered', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Notify' }))
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(screen.getByText('Your changes are safe')).toBeInTheDocument()
  })

  it('dismisses when the close button is clicked', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Notify' }))
    await screen.findByText('Saved')
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    await waitFor(() => expect(screen.queryByText('Saved')).not.toBeInTheDocument())
  })

  it('auto-dismisses after the duration', async () => {
    render(
      <ToastProvider>
        <Trigger duration={50} />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Notify' }))
    await screen.findByText('Saved')
    await waitFor(() => expect(screen.queryByText('Saved')).not.toBeInTheDocument(), {
      timeout: 2000,
    })
  })

  it('exposes a toast function from the hook', () => {
    let api: ReturnType<typeof useToast> | undefined
    function Probe() {
      api = useToast()
      return null
    }
    render(<Probe />)
    expect(typeof api?.toast).toBe('function')
  })

  it('toast: enqueue during a server render is a no-op', () => {
    // The queue is module state: on a server it would outlive the request and show this
    // toast to the next visitor (and to this one, on the client, uninvited).
    function EnqueueDuringRender() {
      useToast().toast({ title: 'x' })
      return null
    }
    vi.stubGlobal('window', undefined)
    try {
      renderToString(
        <ToastProvider>
          <EnqueueDuringRender />
        </ToastProvider>,
      )
    } finally {
      vi.unstubAllGlobals()
    }
    render(<ToastProvider>{null}</ToastProvider>)
    expect(screen.queryByText('x')).not.toBeInTheDocument()
  })
})

describe('Toast tone vocabulary', () => {
  function Fire({ variant }: { variant: ToneInput }) {
    const { toast } = useToast()
    return (
      <button type="button" onClick={() => toast({ title: 'T', variant })}>
        Go
      </button>
    )
  }

  async function markup(variant: ToneInput): Promise<string> {
    const { unmount } = render(
      <ToastProvider>
        <Fire variant={variant} />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await screen.findByText('T')
    const html = document.querySelector('[data-variant]')!.outerHTML
    unmount()
    dismissAllToasts()
    return html
  }

  const PAIRS = [
    ['danger', 'destructive'],
    ['error', 'destructive'],
    ['neutral', 'default'],
  ] as const

  for (const [canonical, legacy] of PAIRS) {
    it(`variant "${canonical}" renders the same toast as "${legacy}"`, async () => {
      expect(await markup(canonical)).toBe(await markup(legacy))
    })
  }

  it('escalates a danger toast to role="alert"', async () => {
    render(
      <ToastProvider>
        <Fire variant="danger" />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(await screen.findByRole('alert')).toHaveAttribute('data-variant', 'destructive')
  })

  it('renders an info toast with its own look and icon', async () => {
    render(
      <ToastProvider>
        <Fire variant="info" />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await screen.findByText('T')
    const toast = document.querySelector('[data-variant="info"]')
    expect(toast).not.toBeNull()
    expect(toast?.querySelector('[class*="icon"]')).toHaveAttribute('aria-hidden', 'true')
  })
})
