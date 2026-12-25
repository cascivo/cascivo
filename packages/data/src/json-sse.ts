import { parseSSE } from './sse'
import type { ParseSSEOptions } from './sse'

export class JsonSSEError extends Error {
  readonly event: string
  readonly id: string

  constructor(event: string, id: string, options?: ErrorOptions) {
    super(`Invalid JSON in SSE event "${event}"${id === '' ? '' : ` with id "${id}"`}.`, options)
    this.name = 'JsonSSEError'
    this.event = event
    this.id = id
  }
}

export async function* parseJsonSSE(
  body: ReadableStream<Uint8Array>,
  options: ParseSSEOptions = {},
): AsyncGenerator<unknown, void, undefined> {
  for await (const event of parseSSE(body, options)) {
    let value: unknown
    try {
      value = JSON.parse(event.data)
    } catch (error) {
      throw new JsonSSEError(event.event, event.id, { cause: error })
    }
    yield value
  }
}
