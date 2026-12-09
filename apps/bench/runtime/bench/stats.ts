/** Median of the samples; `undefined` for none, so a missing measurement never reads as 0ms. */
export function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

/** Whole milliseconds above 10ms, one decimal below: sub-ms noise is not a result. */
export function formatMs(value: number | undefined): string {
  if (value === undefined) return '—'
  return value >= 10 ? String(Math.round(value)) : value.toFixed(1)
}
