import { describe, expect, it } from 'vitest'
import { applyA2uiV1Stream } from './stream'
import { createA2uiV1Store } from './store'
import { A2UI_V1_BASIC_CATALOG_ID, basicV1CatalogSpec } from './spec'

describe('applyA2uiV1Stream', () => {
  it('applies messages in order and returns errors and outgoing messages per input', async () => {
    const store = createA2uiV1Store({ catalogs: [basicV1CatalogSpec] })
    async function* messages() {
      yield {
        version: '1.0',
        createSurface: {
          surfaceId: 's',
          catalogId: A2UI_V1_BASIC_CATALOG_ID,
          dataModel: { name: 'Ada' },
        },
      }
      yield { version: '1.0', updateDataModel: { surfaceId: 's', path: '/name' } }
      yield {
        version: '1.0',
        updateDataModel: { surfaceId: 's', path: '/name', value: 'Grace' },
      }
    }
    const results = []
    for await (const result of applyA2uiV1Stream(store, messages())) results.push(result)
    expect(results).toHaveLength(3)
    expect(results[0]?.errors).toEqual([])
    expect(results[1]?.errors).toMatchObject([{ error: { code: 'VALIDATION_FAILED' } }])
    expect(results[2]?.errors).toEqual([])
    expect(store.dataModel('s')).toEqual({ name: 'Grace' })
  })

  it('cancels the source iterator when the consumer stops', async () => {
    const store = createA2uiV1Store({ catalogs: [basicV1CatalogSpec] })
    let cancelled = false
    async function* messages() {
      try {
        yield {
          version: '1.0',
          createSurface: { surfaceId: 's', catalogId: A2UI_V1_BASIC_CATALOG_ID },
        }
        yield { version: '1.0', deleteSurface: { surfaceId: 's' } }
      } finally {
        cancelled = true
      }
    }
    for await (const result of applyA2uiV1Stream(store, messages())) {
      expect(result.errors).toEqual([])
      break
    }
    expect(cancelled).toBe(true)
  })
})
