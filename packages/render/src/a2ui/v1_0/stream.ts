import type { A2uiV1Store } from './store'
import type { A2uiV1ErrorMessage, A2uiV1RendererMessage } from './types'

export interface A2uiV1StreamResult {
  readonly message: unknown
  readonly errors: readonly A2uiV1ErrorMessage[]
  readonly outgoing: readonly A2uiV1RendererMessage[]
}

export async function* applyA2uiV1Stream(
  store: A2uiV1Store,
  messages: AsyncIterable<unknown>,
): AsyncGenerator<A2uiV1StreamResult, void, undefined> {
  for await (const message of messages) {
    const errors = store.apply(message)
    yield { message, errors, outgoing: store.drainMessages() }
  }
}
