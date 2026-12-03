import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readStorageState } from './storage-state.ts'

const write = (content: string): string => {
  const file = join(mkdtempSync(join(tmpdir(), 'cv-ss-')), 'auth.json')
  writeFileSync(file, content)
  return file
}

describe('readStorageState', () => {
  it('keeps cookies and localStorage, dropping unknown fields', () => {
    const state = readStorageState(
      write(
        JSON.stringify({
          cookies: [
            {
              name: 'sid',
              value: 's3cret',
              domain: 'a.test',
              path: '/',
              extra: 1,
              sameSite: 'Lax',
            },
          ],
          origins: [{ origin: 'http://a.test', localStorage: [{ name: 'k', value: 'v' }] }],
          junk: true,
        }),
      ),
    )
    expect(state.cookies).toEqual([
      { name: 'sid', value: 's3cret', domain: 'a.test', path: '/', sameSite: 'Lax' },
    ])
    expect(state.origins).toEqual([
      { origin: 'http://a.test', localStorage: [{ name: 'k', value: 'v' }] },
    ])
  })

  it('treats missing cookies/origins as empty', () => {
    expect(readStorageState(write('{}'))).toEqual({ cookies: [], origins: [] })
  })

  it('names a missing file', () => {
    expect(() => readStorageState('/nope/auth.json')).toThrow(/cannot read .*auth\.json/)
  })

  it('rejects non-JSON and wrong shapes without echoing values', () => {
    expect(() => readStorageState(write('not json'))).toThrow(/not valid JSON/)
    expect(() => readStorageState(write('[]'))).toThrow(/storage state/)
    const bad = write(JSON.stringify({ cookies: [{ name: 'sid', value: 'TOPSECRET', domain: 1 }] }))
    let message = ''
    try {
      readStorageState(bad)
    } catch (e) {
      message = String(e)
    }
    expect(message).toMatch(/cookies\[0\]\.domain/)
    expect(message).not.toContain('TOPSECRET')
    expect(() =>
      readStorageState(write(JSON.stringify({ cookies: [{ name: 'a', value: 'b' }] }))),
    ).toThrow(/domain/)
    expect(() =>
      readStorageState(
        write(JSON.stringify({ origins: [{ origin: 'x', localStorage: [{ name: 1 }] }] })),
      ),
    ).toThrow(/origins\[0\]\.localStorage\[0\]/)
  })
})
