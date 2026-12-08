import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AlertDialog } from './alert-dialog'

// jsdom has no top layer and no `showModal()`. A modal `<dialog>` is the whole point of this
// component (focus trap, inert page, focus return), so stand in for it the way the platform
// behaves: `showModal()` sets `open`, `close()` clears it and fires `close`.
const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute('open', '')
})
HTMLDialogElement.prototype.showModal = showModal
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.removeAttribute('open')
  this.dispatchEvent(new Event('close'))
}

describe('AlertDialog', () => {
  it('shows on open=true', () => {
    const { container } = render(
      <AlertDialog
        open={true}
        title="Delete item"
        description="This cannot be undone."
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )
    const el = container.querySelector('[role="alertdialog"]')
    expect(el).not.toBeNull()
    expect(el?.getAttribute('data-state')).toBe('open')
  })

  it('is hidden when open=false', () => {
    const { container } = render(
      <AlertDialog
        open={false}
        title="Delete item"
        description="This cannot be undone."
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )
    const el = container.querySelector('[role="alertdialog"]')
    expect(el?.getAttribute('data-state')).toBe('closed')
  })

  it('calls onCancel on cancel button click', async () => {
    const onCancel = vi.fn()
    render(
      <AlertDialog
        open={true}
        title="Delete item"
        description="This cannot be undone."
        onConfirm={() => {}}
        onCancel={onCancel}
      />,
    )
    await userEvent.click(screen.getByText('Cancel'))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('calls onConfirm on confirm button click', async () => {
    const onConfirm = vi.fn()
    render(
      <AlertDialog
        open={true}
        title="Delete item"
        description="This cannot be undone."
        onConfirm={onConfirm}
        onCancel={() => {}}
      />,
    )
    await userEvent.click(screen.getByText('Confirm'))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('wires aria to the rendered title/description with unique ids per instance', () => {
    const { container } = render(
      <>
        <AlertDialog
          open
          title="Delete A"
          description="Desc A"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
        <AlertDialog
          open
          title="Delete B"
          description="Desc B"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      </>,
    )
    const dialogs = container.querySelectorAll('[role="alertdialog"]')
    expect(dialogs).toHaveLength(2)
    const [a, b] = Array.from(dialogs)
    // Each dialog's aria targets resolve to its own title/description.
    expect(document.getElementById(a!.getAttribute('aria-labelledby')!)).toHaveTextContent(
      'Delete A',
    )
    expect(document.getElementById(b!.getAttribute('aria-labelledby')!)).toHaveTextContent(
      'Delete B',
    )
    // Ids are unique across instances (no duplicate-id aria breakage).
    const ids = [
      a!.getAttribute('aria-labelledby'),
      a!.getAttribute('aria-describedby'),
      b!.getAttribute('aria-labelledby'),
      b!.getAttribute('aria-describedby'),
    ]
    expect(new Set(ids).size).toBe(4)
  })

  it('supports custom labels', () => {
    render(
      <AlertDialog
        open={true}
        title="Archive?"
        description="This will archive the item."
        onConfirm={() => {}}
        onCancel={() => {}}
        labels={{ confirm: 'Archive', cancel: 'Keep' }}
      />,
    )
    expect(screen.getByText('Archive')).toBeDefined()
    expect(screen.getByText('Keep')).toBeDefined()
  })
})

describe('AlertDialog onOpenChange', () => {
  it('fires onOpenChange(false) after onCancel on cancel', async () => {
    const calls: string[] = []
    const onCancel = vi.fn(() => calls.push('cancel'))
    const onOpenChange = vi.fn((open: boolean) => calls.push(`open:${open}`))
    render(
      <AlertDialog
        open
        title="Delete item"
        description="This cannot be undone."
        onConfirm={() => {}}
        onCancel={onCancel}
        onOpenChange={onOpenChange}
      />,
    )
    await userEvent.click(screen.getByText('Cancel'))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledOnce()
    expect(calls).toEqual(['cancel', 'open:false'])
  })

  it('fires onOpenChange(false) after onConfirm on confirm', async () => {
    const calls: string[] = []
    const onConfirm = vi.fn(() => calls.push('confirm'))
    const onOpenChange = vi.fn((open: boolean) => calls.push(`open:${open}`))
    render(
      <AlertDialog
        open
        title="Delete item"
        description="This cannot be undone."
        onConfirm={onConfirm}
        onCancel={() => {}}
        onOpenChange={onOpenChange}
      />,
    )
    await userEvent.click(screen.getByText('Confirm'))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledOnce()
    expect(calls).toEqual(['confirm', 'open:false'])
  })

  it('cancels with only onOpenChange', async () => {
    const onOpenChange = vi.fn()
    render(
      <AlertDialog
        open
        title="Delete item"
        description="This cannot be undone."
        onConfirm={() => {}}
        onOpenChange={onOpenChange}
      />,
    )
    await userEvent.click(screen.getByText('Cancel'))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('still calls onConfirm and onCancel alone when onOpenChange is not given', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <AlertDialog
        open
        title="Delete item"
        description="This cannot be undone."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )
    await userEvent.click(screen.getByText('Cancel'))
    await userEvent.click(screen.getByText('Confirm'))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})

describe('AlertDialog modality', () => {
  const props = {
    title: 'Delete item',
    description: 'This cannot be undone.',
    onConfirm: () => {},
  }

  it('is a modal <dialog>, not a popover', async () => {
    showModal.mockClear()
    const { container } = render(<AlertDialog open {...props} />)
    await act(async () => {})
    const el = container.querySelector('[role="alertdialog"]')
    // A `popover="manual"` div had aria-modal but no focus trap and a clickable page behind it.
    expect(el?.tagName).toBe('DIALOG')
    expect(el?.hasAttribute('popover')).toBe(false)
    expect(showModal).toHaveBeenCalledOnce()
    expect(el).toHaveAttribute('open')
  })

  it('focuses Cancel on open (the safe default)', async () => {
    render(<AlertDialog open {...props} />)
    await act(async () => {})
    expect(document.activeElement).toBe(screen.getByText('Cancel'))
  })

  it('blocks Escape: the cancel event is prevented and no callback fires', async () => {
    const onCancel = vi.fn()
    const onOpenChange = vi.fn()
    const { container } = render(
      <AlertDialog open {...props} onCancel={onCancel} onOpenChange={onOpenChange} />,
    )
    await act(async () => {})
    const el = container.querySelector('dialog') as HTMLDialogElement
    const cancel = new Event('cancel', { cancelable: true })
    el.dispatchEvent(cancel)
    expect(cancel.defaultPrevented).toBe(true)
    fireEvent.keyDown(el, { key: 'Escape' })
    expect(el).toHaveAttribute('open')
    expect(onCancel).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('returns focus to the opener when it closes', async () => {
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const { rerender, container } = render(<AlertDialog open={false} {...props} />)
    rerender(<AlertDialog open {...props} />)
    await act(async () => {})
    expect(document.activeElement).toBe(screen.getByText('Cancel'))
    rerender(<AlertDialog open={false} {...props} />)
    await act(async () => {})
    expect(container.querySelector('dialog')).not.toHaveAttribute('open')
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('still opens where showModal is missing (adopter jsdom tests)', async () => {
    const original = HTMLDialogElement.prototype.showModal
    // @ts-expect-error simulating an engine without the method
    delete HTMLDialogElement.prototype.showModal
    try {
      const { container } = render(<AlertDialog open {...props} />)
      await act(async () => {})
      expect(container.querySelector('dialog')).toHaveAttribute('open')
    } finally {
      HTMLDialogElement.prototype.showModal = original
    }
  })
})
