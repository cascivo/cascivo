import { useRef } from 'react'
import { useSignal } from '@preact/signals-react'
import { useSignals } from './signals.ts'
import { transition } from './fsm.ts'
import type { Machine } from './types.ts'

export { createMachine } from './fsm.ts'

export function useMachine<S extends string>(machine: Machine<S>) {
  // Self-subscribe so a plain React consumer that reads the state signal in render
  // re-renders on transitions without calling useSignals() itself.
  useSignals()
  const state = useSignal<S>(machine.initial)
  // Always-current machine for a send whose identity never changes, so consumers can
  // list it in effect deps or memo'd children without re-running every render.
  const machineRef = useRef(machine)
  machineRef.current = machine
  const sendRef = useRef<(event: string) => void>(null)
  sendRef.current ??= (event: string) => {
    state.value = transition(machineRef.current, state.value, event)
  }
  return [state, sendRef.current] as const
}
