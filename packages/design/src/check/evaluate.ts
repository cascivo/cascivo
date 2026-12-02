import type { InPageResult } from '../shared/inpage.ts'
import { loadTokens, staticScales } from '../shared/tokens.ts'
import {
  axeRule,
  contrastRule,
  group,
  hierarchyRule,
  overflowRule,
  pageScales,
  parseAxe,
  targetRule,
  tokenRule,
  usesCascivo,
} from './rules.ts'
import { score } from './score.ts'
import type { Finding, RawFinding, Score } from './types.ts'

/** Apply every rule to what the two passes measured. Pure: no browser. */
export function evaluate(input: {
  desktop: InPageResult
  overflow: Parameters<typeof overflowRule>[0]
  targets: Parameters<typeof targetRule>[0]
  axe: unknown
}): { cascivo: boolean; score: Score; findings: Finding[] } {
  const cascivo = usesCascivo(input.desktop.scales)
  const scales = cascivo ? pageScales(input.desktop.scales) : staticScales(loadTokens())
  const declared = pageScales(input.desktop.declared)
  const raw: RawFinding[] = [
    ...overflowRule(input.overflow),
    ...targetRule(input.targets),
    ...axeRule(parseAxe(input.axe)),
    // Off a cascivo page a token name is not a usable fix, so suggest a literal colour.
    ...contrastRule(input.desktop.elements, cascivo ? scales.color : []),
    ...tokenRule(input.desktop.elements, scales, cascivo, declared),
    ...hierarchyRule(input.desktop.headings, input.desktop.elements),
  ]
  const findings = group(raw)
  return { cascivo, score: score(findings), findings }
}
