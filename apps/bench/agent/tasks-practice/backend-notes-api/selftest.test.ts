import { afterEach, describe, expect, it } from 'vitest'
import evaluate from './EVAL.ts'
import { type Flaws, startReference } from './reference.ts'

const open: { close(): void }[] = []
afterEach(() => {
  while (open.length > 0) open.pop()?.close()
})

async function verdict(flaws?: Flaws): Promise<string | null> {
  const { url, server } = await startReference(flaws)
  open.push(server)
  try {
    await evaluate(url)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

describe('backend-notes-api EVAL', () => {
  it('passes a server that follows the contract', async () => {
    expect(await verdict()).toBeNull()
  })

  it('fails a server that ignores If-Match', async () => {
    expect(await verdict({ ignoreIfMatch: true })).toMatch(/stale update: status/)
  })

  it('needs a base URL', async () => {
    await expect(evaluate('')).rejects.toThrow(/BASE_URL/)
  })
})
