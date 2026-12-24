import { describe, expect, it } from 'vitest'
import { JsonLinesError, parseJsonLines } from './jsonl'

function streamOf(...chunks: (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk)
      }
      controller.close()
    },
  })
}

async function collect(stream: ReadableStream<Uint8Array>, options = {}) {
  const values: unknown[] = []
  for await (const value of parseJsonLines(stream, options)) values.push(value)
  return values
}

describe('parseJsonLines', () => {
  it('parses incremental UTF-8, CRLF, blank lines, BOM, and a final line', async () => {
    const encoded = new TextEncoder().encode('{"name":"Ada 🚀"}\r\n\r\n{"ok":true}')
    const split = encoded.findIndex((byte) => byte === 0xf0)
    const values = await collect(
      streamOf(
        new Uint8Array([0xef, 0xbb, 0xbf]),
        encoded.slice(0, split + 2),
        encoded.slice(split + 2),
      ),
    )
    expect(values).toEqual([{ name: 'Ada 🚀' }, { ok: true }])
  })

  it('reports the malformed line and preserves the cause', async () => {
    const error = await collect(streamOf('{"ok":true}\nnope\n')).catch((value: unknown) => value)
    expect(error).toBeInstanceOf(JsonLinesError)
    expect(error).toMatchObject({ line: 2, message: 'Invalid JSON on line 2.' })
    expect((error as JsonLinesError).cause).toBeInstanceOf(SyntaxError)
  })

  it('enforces line limits for complete and unterminated lines', async () => {
    await expect(collect(streamOf('{"long":true}\n'), { maxLineBytes: 4 })).rejects.toMatchObject({
      line: 1,
    })
    await expect(collect(streamOf('{"unterminated":'), { maxLineBytes: 4 })).rejects.toMatchObject({
      line: 1,
    })
  })

  it('cancels the source when iteration stops early', async () => {
    let cancelled = false
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode('{"tick":1}\n'))
      },
      cancel() {
        cancelled = true
      },
    })
    for await (const value of parseJsonLines(stream)) {
      expect(value).toEqual({ tick: 1 })
      break
    }
    expect(cancelled).toBe(true)
  })

  it('rejects invalid limits', async () => {
    await expect(collect(streamOf(''), { maxLineBytes: 0 })).rejects.toThrow(RangeError)
  })
})
