/** Levenshtein edit distance. Only reached for names already known to be wrong. */
export function levenshtein(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    previous = current
  }
  return previous[b.length]!
}

/**
 * The candidates nearest to `name`, closest first, at most `max` of them.
 *
 * A namespaced candidate (`layout/flex`) is also matched by its last segment, since that
 * is what people type. The budget grows with the name so a long typo still finds its
 * target while a short unrelated word stays quiet.
 */
export function suggestNames(name: string, candidates: Iterable<string>, max = 3): string[] {
  const wanted = name.toLowerCase()
  const budget = Math.min(4, Math.max(2, Math.floor(wanted.length / 3)))
  const scored = new Map<string, number>()
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase()
    const tail = lower.split('/').pop() ?? lower
    const d = Math.min(levenshtein(wanted, lower), levenshtein(wanted, tail))
    if (d > budget) continue
    const prev = scored.get(candidate)
    if (prev === undefined || d < prev) scored.set(candidate, d)
  }
  return [...scored]
    .sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0]))
    .slice(0, max)
    .map(([candidate]) => candidate)
}
