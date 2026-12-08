import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createMachine, useMachine } from './machine.ts'

afterEach(cleanup)

const a = createMachine({ initial: 'off', states: { off: { on: { go: 'on' } }, on: {} } })
const b = createMachine({ initial: 'off', states: { off: { on: { go: 'alt' } }, alt: {} } })

function setup() {
  const captured: { send: (e: string) => void; state: string }[] = []
  function C({ m }: { m: typeof a | typeof b }) {
    const [state, send] = useMachine(m as typeof a)
    captured.push({ send, state: state.value })
    return null
  }
  return { C, captured }
}

describe('useMachine send', () => {
  it('is referentially stable across renders', () => {
    const { C, captured } = setup()
    const { rerender } = render(<C m={a} />)
    rerender(<C m={a} />)
    rerender(<C m={a} />)
    expect(captured.length).toBeGreaterThan(1)
    expect(new Set(captured.map((c) => c.send)).size).toBe(1)
  })

  it('still transitions after a rerender', () => {
    const { C, captured } = setup()
    const { rerender } = render(<C m={a} />)
    rerender(<C m={a} />)
    act(() => captured[0]!.send('go'))
    expect(captured.at(-1)!.state).toBe('on')
  })

  it('uses the latest machine when it changes', () => {
    const { C, captured } = setup()
    const { rerender } = render(<C m={a} />)
    const first = captured[0]!.send
    rerender(<C m={b} />)
    act(() => first('go'))
    expect(captured.at(-1)!.state).toBe('alt')
  })
})
