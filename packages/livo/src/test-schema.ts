import type { StandardSchemaV1 } from './api.ts'

/**
 * Test-only: a Standard Schema that passes any value through as `T`. Endpoints now need an
 * `output` to claim a type; the tests' stubbed responses are data the test itself produced.
 */
export function fixture<T>(): StandardSchemaV1<T> {
  return {
    '~standard': {
      version: 1,
      vendor: 'livo-test',
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test-produced data
      validate: (value) => ({ value: value as T }),
    },
  }
}
