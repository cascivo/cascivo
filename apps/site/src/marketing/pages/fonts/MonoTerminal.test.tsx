// @vitest-environment jsdom
import { render } from 'react-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@cascivo/core', async () => {
  const { useMemo, useState } = await import('react')
  return {
    useSignals: () => {},
    useSignal<T>(initial: T) {
      const [, rerender] = useState(0)
      return useMemo(() => {
        let value = initial
        return {
          get value() {
            return value
          },
          set value(next: T) {
            value = next
            rerender((count) => count + 1)
          },
        }
      }, [])
    },
    useComputed<T>(read: () => T) {
      return {
        get value() {
          return read()
        },
      }
    },
  }
})

vi.mock('@cascivo/components/segmented-control', () => ({
  SegmentedControl: (p: {
    options: { label: string; value: string }[]
    value: string
    onValueChange: (value: string) => void
    ariaLabel?: string
  }) => (
    <div role="group" aria-label={p.ariaLabel}>
      {p.options.map((option) => (
        <button
          type="button"
          role="radio"
          aria-checked={option.value === p.value}
          key={option.value}
          onClick={() => p.onValueChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  ),
}))

vi.mock('@cascivo/components/toggle', () => ({
  Toggle: (p: { label: string; checked: boolean; onValueChange: (checked: boolean) => void }) => (
    <button
      type="button"
      role="switch"
      aria-checked={p.checked}
      onClick={() => p.onValueChange(!p.checked)}
    >
      {p.label}
    </button>
  ),
}))

vi.mock('./mono-terminal.css', () => ({}))

import { MonoTerminal, TERMINAL_SAMPLES } from './MonoTerminal'

let host: HTMLElement

function mount() {
  host = document.createElement('div')
  document.body.append(host)
  render(<MonoTerminal />, host)
}

function button(label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => candidate.textContent === label,
  )
  if (!found) throw new Error(`missing button ${label}`)
  return found
}

function root(): HTMLElement {
  return host.querySelector<HTMLElement>('[data-testid="mono-terminal"]')!
}

function output(): HTMLPreElement {
  return host.querySelector<HTMLPreElement>('.cs-terminal-output')!
}

async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

afterEach(() => {
  render(null as never, host)
  host.remove()
})

describe('MonoTerminal', () => {
  it('starts with the shell sample, Regular, dark terminal, and ss04 off', () => {
    mount()
    expect(root().getAttribute('data-sample')).toBe('shell')
    expect(root().getAttribute('data-terminal-theme')).toBe('dark')
    expect(root().getAttribute('data-ligatures')).toBe('off')
    expect(output().style.fontWeight).toBe('400')
    expect(output().style.fontFeatureSettings).toContain('"ss04" 0')
    expect(output().textContent).toContain('git status --short')
  })

  it('changes the sample, weight, theme, and ligature feature', async () => {
    mount()
    button('Code').click()
    button('Bold').click()
    button('Light').click()
    button('Drawn ligatures (ss04)').click()
    await flush()
    expect(root().getAttribute('data-sample')).toBe('code')
    expect(root().getAttribute('data-terminal-theme')).toBe('light')
    expect(root().getAttribute('data-ligatures')).toBe('on')
    expect(output().style.fontWeight).toBe('700')
    expect(output().style.fontFeatureSettings).toContain('ss04')
    expect(output().textContent).toContain("state !== 'idle' && state !== 'loading'")
  })

  it('keeps every TUI row at the same 42-cell width', () => {
    const widths = TERMINAL_SAMPLES.tui.lines.map((line) => Array.from(line.text).length)
    expect(new Set(widths)).toEqual(new Set([42]))
  })

  it('links the captured light, code, and TUI screenshots', () => {
    mount()
    const hrefs = [...host.querySelectorAll<HTMLAnchorElement>('.cs-terminal-shot-links a')].map(
      (link) => link.getAttribute('href'),
    )
    expect(hrefs).toEqual([
      '/screenshots/cascivo-mono/terminal-shell-light.png',
      '/screenshots/cascivo-mono/terminal-code-dark.png',
      '/screenshots/cascivo-mono/terminal-tui-dark.png',
    ])
  })
})
