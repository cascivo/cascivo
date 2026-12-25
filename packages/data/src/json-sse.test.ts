import { describe, expect, it } from 'vitest'
import { JsonSSEError, parseJsonSSE } from './json-sse'

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

describe('parseJsonSSE', () => {
  it('parses JSON events and multi-line data', async () => {
    const values = []
    for await (const value of parseJsonSSE(
      streamOf('event: a2ui\nid: 7\ndata: {"version":"1.0",\ndata: "createSurface":{}}\n\n'),
    )) {
      values.push(value)
    }
    expect(values).toEqual([{ version: '1.0', createSurface: {} }])
  })

  it('reports the event and id for malformed JSON', async () => {
    const error = await (async () => {
      for await (const value of parseJsonSSE(streamOf('event: a2ui\nid: abc\ndata: nope\n\n'))) {
        void value
      }
    })().catch((value: unknown) => value)
    expect(error).toBeInstanceOf(JsonSSEError)
    expect(error).toMatchObject({ event: 'a2ui', id: 'abc' })
    expect((error as JsonSSEError).cause).toBeInstanceOf(SyntaxError)
  })

  it('propagates cancellation through the SSE parser', async () => {
    let cancelled = false
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"tick":1}\n\n'))
      },
      cancel() {
        cancelled = true
      },
    })
    for await (const value of parseJsonSSE(stream)) {
      expect(value).toEqual({ tick: 1 })
      break
    }
    expect(cancelled).toBe(true)
  })
})
