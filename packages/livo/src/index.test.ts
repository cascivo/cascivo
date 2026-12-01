import { describe, expect, it } from 'vitest'
import type { PathParams, Query, State } from './index.ts'

describe('@cascivo/livo skeleton', () => {
  it('exposes the frozen API types', () => {
    const params: PathParams<'/c/:id'> = { id: 'a' }
    const s: State<number> = { value: 1, peek: () => 1 }
    const q: Pick<Query<string>, 'status'> = { status: 'pending' }
    expect([params.id, s.peek(), q.status]).toEqual(['a', 1, 'pending'])
  })
})
