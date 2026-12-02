/**
 * Keyword scoring for `plan()`: a tokenizer and BM25. No model, no randomness, no locale: the
 * same text scores the same on every machine, which is what makes a plan reproducible.
 */

// Words a brief uses to ask, not to describe. `page` and `screen` are here because every
// brief has one and neither tells two archetypes apart; counts (`three plans`) size a
// slot, which is the caller's call, and name nothing.
const STOP = new Set(
  'a an and are as at be build by can create design for from has have i in into is it its make me my need of on or our page screen should show so some that the their this to ui use want we with you your one two three four five six'.split(
    ' ',
  ),
)

/** Lower-case words of `text`, without stop words, plurals folded (`plans` → `plan`). */
export function tokenize(text: string): string[] {
  const out: string[] = []
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 2 || STOP.has(raw)) continue
    out.push(raw.length > 3 && raw.endsWith('s') && !raw.endsWith('ss') ? raw.slice(0, -1) : raw)
  }
  return out
}

/** A scorer over a fixed set of documents. */
export interface Scorer {
  /** BM25 score of document `index` for `terms`; 0 when no term occurs in it. */
  score(index: number, terms: readonly string[]): number
  /** Whether document `index` contains `term`. */
  has(index: number, term: string): boolean
}

const K1 = 1.2
const B = 0.75

/** Index `docs` (each already tokenized) for BM25. */
export function bm25(docs: readonly (readonly string[])[]): Scorer {
  const counts = docs.map((doc) => {
    const tf = new Map<string, number>()
    for (const t of doc) tf.set(t, (tf.get(t) ?? 0) + 1)
    return tf
  })
  const df = new Map<string, number>()
  for (const tf of counts) for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1)
  const n = docs.length
  const mean = docs.reduce((sum, d) => sum + d.length, 0) / Math.max(n, 1) || 1
  return {
    has: (index, term) => counts[index]?.has(term) === true,
    score(index, terms) {
      const tf = counts[index]
      const length = docs[index]?.length ?? 0
      if (!tf) return 0
      let total = 0
      for (const term of terms) {
        const f = tf.get(term)
        if (f === undefined) continue
        const d = df.get(term) ?? 0
        const idf = Math.log(1 + (n - d + 0.5) / (d + 0.5))
        total += (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * length) / mean))
      }
      return total
    },
  }
}
