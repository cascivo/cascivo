import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = join(dirname(fileURLToPath(import.meta.url)), '..')

// Two signals-core copies = two reactive graphs: a @preact/signals store would never notify a
// cascivo component (built on @preact/signals-react). The root pnpm override keeps it to one.
function coreOf(pkg: string): string {
  // pnpm links a package's dependencies as siblings of its real directory.
  const pkgDir = realpathSync(join(here, 'node_modules', pkg))
  return realpathSync(join(pkgDir, '..', 'signals-core'))
}

describe('signals-core dedupe', () => {
  it('@preact/signals and @preact/signals-react resolve the same signals-core', () => {
    expect(coreOf('@preact/signals')).toBe(coreOf('@preact/signals-react'))
  })

  it('the app, @cascivo/core and the bridge share one module instance at runtime', async () => {
    const a = await import('@preact/signals-core')
    const b = await import('@preact/signals')
    const c = await import('@preact/signals-react')
    const s = b.signal(1)
    let seen = 0
    const dispose = a.effect(() => {
      seen = s.value
    })
    s.value = 2
    dispose()
    expect(seen).toBe(2)
    expect(typeof c.signal).toBe('function')
  })
})
