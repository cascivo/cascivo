/**
 * The reactive primitives the data layer (query, mutation, cache, live, form) uses. Imported from
 * solid-js here and nowhere else in W2's files, so W1 can rewire the data layer onto
 * `runtime.ts` by changing this one module.
 */
export { batch, createComputed, createRoot, createSignal, onCleanup, untrack } from 'solid-js'
export type { Accessor, Setter } from 'solid-js'
