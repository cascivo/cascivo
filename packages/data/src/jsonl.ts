export interface JsonLinesOptions {
  readonly maxLineBytes?: number
  readonly maxBufferBytes?: number
}

export class JsonLinesError extends Error {
  readonly line: number

  constructor(line: number, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'JsonLinesError'
    this.line = line
  }
}

const encoder = new TextEncoder()
const byteLength = (value: string): number => encoder.encode(value).byteLength

export async function* parseJsonLines(
  body: ReadableStream<Uint8Array>,
  options: JsonLinesOptions = {},
): AsyncGenerator<unknown, void, undefined> {
  const maxLineBytes = options.maxLineBytes ?? 1_000_000
  const maxBufferBytes = options.maxBufferBytes ?? maxLineBytes
  if (maxLineBytes < 1 || maxBufferBytes < 1)
    throw new RangeError('JSONL byte limits must be positive.')
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let bufferBytes = 0
  let line = 0
  let first = true
  let finished = false

  try {
    while (true) {
      const { done, value } = await reader.read()
      const text = done ? decoder.decode() : decoder.decode(value, { stream: true })
      buffer += text
      bufferBytes += byteLength(text)
      if (first && buffer.length > 0) {
        if (buffer.charCodeAt(0) === 0xfeff) {
          buffer = buffer.slice(1)
          bufferBytes = byteLength(buffer)
        }
        first = false
      }

      let start = 0
      for (let i = 0; i < buffer.length; i++) {
        const ch = buffer[i]
        if (ch !== '\n' && ch !== '\r') continue
        if (ch === '\r' && i === buffer.length - 1 && !done) break
        const content = buffer.slice(start, i)
        if (ch === '\r' && buffer[i + 1] === '\n') i++
        start = i + 1
        line++
        if (content === '') continue
        if (byteLength(content) > maxLineBytes) {
          throw new JsonLinesError(line, `JSONL line ${line} exceeds ${maxLineBytes} bytes.`)
        }
        let value: unknown
        try {
          value = JSON.parse(content)
        } catch (error) {
          throw new JsonLinesError(line, `Invalid JSON on line ${line}.`, { cause: error })
        }
        yield value
      }
      const consumed = buffer.slice(0, start)
      buffer = buffer.slice(start)
      bufferBytes -= byteLength(consumed)
      if (bufferBytes > maxBufferBytes || bufferBytes > maxLineBytes) {
        throw new JsonLinesError(line + 1, `JSONL line ${line + 1} exceeds the buffer limit.`)
      }
      if (done) {
        if (buffer !== '') {
          line++
          if (bufferBytes > maxLineBytes) {
            throw new JsonLinesError(line, `JSONL line ${line} exceeds ${maxLineBytes} bytes.`)
          }
          let value: unknown
          try {
            value = JSON.parse(buffer)
          } catch (error) {
            throw new JsonLinesError(line, `Invalid JSON on line ${line}.`, { cause: error })
          }
          yield value
        }
        finished = true
        return
      }
    }
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
