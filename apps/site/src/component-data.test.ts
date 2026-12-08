import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  type FetchLike,
  componentDataUrl,
  createComponentLoader,
  isSafeComponentName,
  parseRegistryEntry,
} from './component-data'

const registry: unknown = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../../registry.json'), 'utf8'),
)
const all: unknown[] =
  typeof registry === 'object' &&
  registry !== null &&
  'components' in registry &&
  Array.isArray(registry.components)
    ? registry.components
    : []

function valid() {
  return {
    name: 'button',
    type: 'component',
    description: 'A button.',
    category: 'inputs',
    version: '1.0.0',
    files: ['https://example.test/packages/components/src/button/button.tsx'],
    dependencies: [],
    tags: ['action'],
    meta: {
      name: 'Button',
      description: 'A button.',
      category: 'inputs',
      states: ['default'],
      variants: ['primary'],
      sizes: ['md'],
      props: [{ name: 'variant', type: "'primary'", required: false, default: 'primary' }],
      tokens: ['--cascivo-color-primary'],
      accessibility: { role: 'button', wcag: '2.2-AA', keyboard: ['Enter'] },
      examples: [{ title: 'Basic', code: '<Button />' }],
      dependencies: [],
      tags: [],
      intent: {
        whenToUse: ['Actions'],
        antiPatterns: [{ bad: 'div', why: 'not focusable' }],
        related: [{ name: 'link', relationship: 'alternative', reason: 'navigation' }],
      },
    },
  }
}

describe('parseRegistryEntry', () => {
  it('accepts a valid entry and keeps the rendered fields', () => {
    const entry = parseRegistryEntry(valid())
    expect(entry?.name).toBe('button')
    expect(entry?.type).toBe('component')
    expect(entry?.meta.props[0]).toEqual({
      name: 'variant',
      type: "'primary'",
      required: false,
      default: 'primary',
    })
    expect(entry?.meta.intent?.related?.[0]?.name).toBe('link')
  })

  it('accepts every entry in registry.json', () => {
    expect(all.length).toBeGreaterThan(100)
    const rejected = all.filter((e) => parseRegistryEntry(e) === null)
    expect(rejected).toEqual([])
  })

  it('drops fields it does not render', () => {
    const raw = { ...valid(), fileHashes: { a: 'b' }, channels: ['x'] }
    raw.meta = { ...raw.meta, styleHooks: ['x'] } as typeof raw.meta
    const entry = parseRegistryEntry(raw)
    expect(entry).not.toBeNull()
    expect(entry && 'fileHashes' in entry).toBe(false)
    expect(entry && 'styleHooks' in entry.meta).toBe(false)
  })

  it('rejects non-objects', () => {
    for (const v of [null, undefined, 1, 'button', [], [valid()]]) {
      expect(parseRegistryEntry(v)).toBeNull()
    }
  })

  it('rejects a missing or ill-typed top-level field', () => {
    for (const key of ['name', 'description', 'category', 'version', 'files', 'meta'] as const) {
      const raw: Record<string, unknown> = valid()
      delete raw[key]
      expect(parseRegistryEntry(raw), key).toBeNull()
    }
    expect(parseRegistryEntry({ ...valid(), category: 'widgets' })).toBeNull()
    expect(parseRegistryEntry({ ...valid(), type: 'gadget' })).toBeNull()
    expect(parseRegistryEntry({ ...valid(), files: [1] })).toBeNull()
  })

  it('rejects an unsafe name', () => {
    expect(parseRegistryEntry({ ...valid(), name: '../../etc/passwd' })).toBeNull()
    expect(parseRegistryEntry({ ...valid(), name: 'Button' })).toBeNull()
  })

  it('rejects ill-typed nested fields the page renders', () => {
    const cases: [string, (m: ReturnType<typeof valid>['meta']) => unknown][] = [
      ['props not array', (m) => ({ ...m, props: 'x' })],
      ['prop required not boolean', (m) => ({ ...m, props: [{ name: 'a', type: 'b' }] })],
      ['prop default not string', (m) => ({ ...m, props: [{ ...m.props[0], default: 1 }] })],
      ['example code missing', (m) => ({ ...m, examples: [{ title: 't' }] })],
      [
        'keyboard not strings',
        (m) => ({ ...m, accessibility: { role: 'r', wcag: 'w', keyboard: [1] } }),
      ],
      ['accessibility missing', (m) => ({ ...m, accessibility: undefined })],
      ['variants missing', (m) => ({ ...m, variants: undefined })],
      ['intent related bad', (m) => ({ ...m, intent: { related: [{ name: 'x' }] } })],
      ['intent whenToUse bad', (m) => ({ ...m, intent: { whenToUse: 'x' } })],
    ]
    for (const [label, mutate] of cases) {
      const raw = valid()
      expect(parseRegistryEntry({ ...raw, meta: mutate(raw.meta) }), label).toBeNull()
    }
  })
})

describe('parseRegistryEntry agent-surface fields', () => {
  function withMeta(extra: Record<string, unknown>, a11y: Record<string, unknown> = {}) {
    const v = valid()
    return {
      ...v,
      meta: { ...v.meta, ...extra, accessibility: { ...v.meta.accessibility, ...a11y } },
    }
  }

  it('keeps them when present', () => {
    const entry = parseRegistryEntry(
      withMeta(
        {
          clientJs: 'none',
          contractTier: 'static',
          anatomy: {
            root: { element: ['button', 'a'], data: { 'data-size': ['sm'] } },
            parts: { label: { element: 'span' } },
          },
        },
        { apgPattern: 'button', reducedMotion: true, forcedColors: false },
      ),
    )
    expect(entry?.meta.clientJs).toBe('none')
    expect(entry?.meta.contractTier).toBe('static')
    expect(entry?.meta.anatomy).toEqual({
      root: ['button', 'a'],
      parts: [{ name: 'label', elements: ['span'] }],
    })
    expect(entry?.meta.accessibility).toMatchObject({
      apgPattern: 'button',
      reducedMotion: true,
      forcedColors: false,
    })
  })

  it('leaves them out when absent', () => {
    const meta = parseRegistryEntry(valid())?.meta
    expect(meta).toBeDefined()
    expect(meta && 'clientJs' in meta).toBe(false)
    expect(meta && 'contractTier' in meta).toBe(false)
    expect(meta && 'anatomy' in meta).toBe(false)
    expect(meta && 'apgPattern' in meta.accessibility).toBe(false)
  })

  it('rejects ill-typed values', () => {
    expect(parseRegistryEntry(withMeta({ clientJs: 'always' }))).toBeNull()
    expect(parseRegistryEntry(withMeta({ contractTier: 3 }))).toBeNull()
    expect(parseRegistryEntry(withMeta({ anatomy: 'div' }))).toBeNull()
    expect(parseRegistryEntry(withMeta({ anatomy: { root: { element: 7 } } }))).toBeNull()
    expect(parseRegistryEntry(withMeta({}, { apgPattern: 1 }))).toBeNull()
    expect(parseRegistryEntry(withMeta({}, { reducedMotion: 'yes' }))).toBeNull()
    expect(parseRegistryEntry(withMeta({}, { forcedColors: 'yes' }))).toBeNull()
  })
})

describe('componentDataUrl / isSafeComponentName', () => {
  it('keeps category prefixes as path segments', () => {
    expect(componentDataUrl('chart/area-chart')).toBe('/docs-data/components/chart/area-chart.json')
    expect(isSafeComponentName('chart/area-chart')).toBe(true)
    expect(isSafeComponentName('chart/../x')).toBe(false)
    expect(isSafeComponentName('')).toBe(false)
  })
})

function fakeFetch(
  responses: Record<string, () => Promise<{ ok: boolean; json(): Promise<unknown> }>>,
) {
  const calls: string[] = []
  const fetchImpl: FetchLike = (url) => {
    calls.push(url)
    const respond = responses[url]
    return respond ? respond() : Promise.resolve({ ok: false, json: () => Promise.resolve(null) })
  }
  return { calls, fetchImpl }
}

const ok = (body: unknown) => () => Promise.resolve({ ok: true, json: () => Promise.resolve(body) })

describe('createComponentLoader', () => {
  it('fetches once and caches the parsed entry', async () => {
    const { calls, fetchImpl } = fakeFetch({ '/docs-data/components/button.json': ok(valid()) })
    const loader = createComponentLoader(fetchImpl)
    expect(loader.peek('button')).toBeUndefined()
    const [a, b] = await Promise.all([loader.load('button'), loader.load('button')])
    expect(a?.meta.name).toBe('Button')
    expect(b).toBe(a)
    expect(await loader.load('button')).toBe(a)
    expect(loader.peek('button')).toBe(a)
    expect(calls).toHaveLength(1)
  })

  it('resolves null for a 404, an invalid payload or a non-JSON body', async () => {
    const { fetchImpl } = fakeFetch({
      '/docs-data/components/bad.json': ok({ name: 'bad' }),
      '/docs-data/components/html.json': () =>
        Promise.resolve({ ok: true, json: () => Promise.reject(new SyntaxError('Unexpected <')) }),
    })
    const loader = createComponentLoader(fetchImpl)
    expect(await loader.load('missing')).toBeNull()
    expect(await loader.load('bad')).toBeNull()
    expect(await loader.load('html')).toBeNull()
    expect(loader.peek('missing')).toBeNull()
  })

  it('never fetches an unsafe name', async () => {
    const { calls, fetchImpl } = fakeFetch({})
    const loader = createComponentLoader(fetchImpl)
    expect(await loader.load('../secrets')).toBeNull()
    expect(calls).toEqual([])
  })

  it('rejects on a network error and retries on the next load', async () => {
    let fail = true
    const { calls, fetchImpl } = fakeFetch({
      '/docs-data/components/button.json': () =>
        fail ? Promise.reject(new TypeError('Failed to fetch')) : ok(valid())(),
    })
    const loader = createComponentLoader(fetchImpl)
    await expect(loader.load('button')).rejects.toThrow('Failed to fetch')
    expect(loader.peek('button')).toBeUndefined()
    fail = false
    expect((await loader.load('button'))?.name).toBe('button')
    expect(calls).toHaveLength(2)
  })
})
