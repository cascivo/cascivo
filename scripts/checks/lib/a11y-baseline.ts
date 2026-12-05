/**
 * A11y baseline ratchet. An axe test passes its violations through `assertA11yBaseline`;
 * anything not in `a11y-baseline.json` fails (no new debt), and any baseline entry that no
 * longer reproduces also fails (fixed debt must be deleted, so the list only shrinks).
 * Pure functions over `{id, nodes[].target}`, the shape `axe.run()` returns, so there is no
 * axe import here and any suite can reuse it.
 */
import { readFileSync } from 'node:fs'

export interface AxeViolationLike {
  id: string
  nodes: ReadonlyArray<{ target: ReadonlyArray<unknown> }>
}

export const BASELINE_PATH = new URL('../a11y-baseline.json', import.meta.url)

export function loadBaseline(path: URL = BASELINE_PATH): string[] {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'))
  const known = (raw as { known?: unknown }).known
  if (!Array.isArray(known) || !known.every((k) => typeof k === 'string')) {
    throw new Error('a11y-baseline.json: "known" must be an array of strings')
  }
  return known
}

/** Flatten axe violations into stable `suite::rule::target` keys. */
export function violationKeys(suite: string, violations: readonly AxeViolationLike[]): string[] {
  return violations.flatMap((v) =>
    v.nodes.map((n) => `${suite}::${v.id}::${n.target.map(String).join(' ')}`),
  )
}

export function diffBaseline(suite: string, baseline: readonly string[], found: readonly string[]) {
  const mine = baseline.filter((k) => k.startsWith(`${suite}::`))
  return {
    added: found.filter((k) => !mine.includes(k)),
    stale: mine.filter((k) => !found.includes(k)),
  }
}

export function assertA11yBaseline(
  suite: string,
  violations: readonly AxeViolationLike[],
  baseline: readonly string[] = loadBaseline(),
): void {
  const { added, stale } = diffBaseline(suite, baseline, violationKeys(suite, violations))
  const msgs = [
    ...added.map((k) => `new a11y violation: ${k}`),
    ...stale.map((k) => `fixed, remove from a11y-baseline.json: ${k}`),
  ]
  if (msgs.length) throw new Error(msgs.join('\n'))
}
