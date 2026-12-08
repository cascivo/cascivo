// Deterministic data so every run (and every before/after comparison) renders the same DOM.

function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export interface Row {
  id: string
  name: string
  email: string
  amount: number
  status: string
}

const FIRST = ['Ada', 'Grace', 'Alan', 'Edsger', 'Barbara', 'Ken', 'Linus', 'Margaret']
const LAST = ['Lovelace', 'Hopper', 'Turing', 'Dijkstra', 'Liskov', 'Thompson', 'Hamilton']
const STATUS = ['active', 'pending', 'archived']

export function makeRows(n: number): Row[] {
  const rand = lcg(42)
  return Array.from({ length: n }, (_, i) => {
    const first = FIRST[Math.floor(rand() * FIRST.length)] ?? 'Ada'
    const last = LAST[Math.floor(rand() * LAST.length)] ?? 'Lovelace'
    return {
      id: `r${i}`,
      name: `${first} ${last} ${i}`,
      email: `${first.toLowerCase()}.${i}@example.com`,
      amount: Math.round(rand() * 100_000) / 100,
      status: STATUS[i % STATUS.length] ?? 'active',
    }
  })
}

export function makeOptions(n: number): { value: string; label: string }[] {
  return Array.from({ length: n }, (_, i) => ({ value: `o${i}`, label: `Option ${i}` }))
}

export function makePoints(n: number): { x: number; y: number }[] {
  const rand = lcg(7)
  let y = 50
  return Array.from({ length: n }, (_, i) => {
    y += rand() * 2 - 1
    return { x: i, y }
  })
}
