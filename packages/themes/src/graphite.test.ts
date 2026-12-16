import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The graphite pair's one rule that tokens can enforce: lime is a spark, never a surface.
// It may appear only as --cascivo-color-spark, the token that the "new" dot and the "act"
// button read. If it leaks into accent, primary, a chart slot or a focus ring, it becomes
// selection, an area or text, which the kaihuman spec forbids (issue #377).
const LIME = /oklch\(0\.951 0\.196 117\)/

function declarations(file: string): [name: string, value: string][] {
  const css = readFileSync(join(__dirname, file), 'utf8')
  return [...css.matchAll(/^\s*(--cascivo-[a-z0-9-]+)\s*:\s*([^;]+);/gm)].map((m) => [
    m[1]!,
    m[2]!.trim(),
  ])
}

describe.each(['graphite.css', 'graphite-dark.css'])('%s', (file) => {
  it('uses lime only for the spark token', () => {
    const lime = declarations(file).filter(([, value]) => LIME.test(value))
    expect(lime.map(([name]) => name)).toEqual(['--cascivo-color-spark'])
  })

  it('writes ink, not white, on the spark', () => {
    const ink = declarations(file).find(([name]) => name === '--cascivo-color-spark-fg')
    expect(ink?.[1]).toBe('oklch(0.157 0.003 145)')
  })
})

describe('spark edge', () => {
  it('rings the dot on light graphite, where lime alone has no edge', () => {
    const edge = declarations('graphite.css').find(([n]) => n === '--cascivo-color-spark-edge')
    expect(edge?.[1]).not.toBe('transparent')
  })

  it('drops the ring on dark graphite, where lime reads by itself', () => {
    const edge = declarations('graphite-dark.css').find(([n]) => n === '--cascivo-color-spark-edge')
    expect(edge?.[1]).toBe('transparent')
  })
})
