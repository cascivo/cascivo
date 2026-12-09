/**
 * Merge per-OS AT sweep artifacts into the committed `at-results.json`.
 *
 * ## Why this exists
 *
 * Each OS job in `.github/workflows/a11y-at.yml` writes its own stack column and uploads the
 * whole file as an artifact. Combining the columns was a manual step — "a maintainer reviews
 * the runs, merges the two columns, stamps the date, and commits the file" — and in ~20 green
 * runs between 2026-08-03 and 2026-08-24 nobody ever did. `generatedAt` stayed `null`, every
 * component's `results` stayed `{}`, and the published accessibility page kept saying
 * "pending" while the sweep it describes was passing nightly.
 *
 * A verification loop whose last step depends on someone remembering is not a loop. This
 * closes it: the workflow runs this, opens a PR with the result, and a human reviews the
 * logged phrases — which was always the part that genuinely needed judgement.
 *
 * ## When the file changes
 *
 * Only a changed grade changes the file. The PR asks a human to confirm announcements against
 * the logged phrases; a diff that is only `generatedAt` gives them nothing to confirm, and from
 * 2026-10-11 the bot re-pushed exactly that every night to a PR nobody merged.
 *
 * `generatedAt` is stamped only by a run in which every stack produced results. When NVDA
 * failed (it built nothing on Windows from 2026-11-24), the old NVDA column was carried forward
 * under the new date, so the page claimed a run that never happened. A partial run still merges
 * the grades it has, but leaves the date at the last full run.
 *
 * Usage: node at-merge.mjs <date> <artifact.json…>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Merges per-stack columns from parsed artifacts into `base`.
 *
 * @returns `{ error }` when no artifact carries results; otherwise `{ doc, ran, missing, changed }`,
 *   where `doc` is `base` itself (same reference) when no grade changed.
 */
export function mergeAtResults(base, artifactDocs, date) {
  const knownStacks = new Set(base.stacks.map((s) => s.id))
  /** stackId → { componentName → status } drawn from every artifact that carries results. */
  const columns = new Map()
  const warnings = []
  for (const doc of artifactDocs) {
    for (const component of doc.components ?? []) {
      for (const [stackId, status] of Object.entries(component.results ?? {})) {
        if (!knownStacks.has(stackId)) {
          warnings.push(`skipping unknown stack "${stackId}"`)
          continue
        }
        if (!columns.has(stackId)) columns.set(stackId, new Map())
        columns.get(stackId).set(component.name, status)
      }
    }
  }

  if (columns.size === 0) {
    return {
      error:
        'No stack results found in any artifact — refusing to stamp generatedAt. ' +
        'An empty merge would publish "verified" over a run that produced nothing.',
      warnings,
    }
  }

  let changed = false
  const components = base.components.map((component) => {
    const results = { ...component.results }
    for (const [stackId, byComponent] of columns) {
      const status = byComponent.get(component.name)
      if (status !== undefined && results[stackId] !== status) {
        results[stackId] = status
        changed = true
      }
    }
    return { ...component, results }
  })

  const ran = [...columns.keys()]
  const missing = [...knownStacks].filter((id) => !columns.has(id))
  if (!changed) return { doc: base, ran, missing, changed, warnings }

  // First results ever: a partial run still has to lift the page off "pending".
  const stamp = missing.length === 0 || base.generatedAt === null
  return {
    doc: { ...base, generatedAt: stamp ? date : base.generatedAt, components },
    ran,
    missing,
    changed,
    warnings,
  }
}

function main() {
  const ROOT = fileURLToPath(new URL('../../..', import.meta.url))
  const RESULTS = join(ROOT, 'apps/site/src/marketing/pages/accessibility/at-results.json')

  const [date, ...artifacts] = process.argv.slice(2)
  if (!date || artifacts.length === 0) {
    console.error('usage: node at-merge.mjs <YYYY-MM-DD> <artifact.json…>')
    process.exit(2)
  }

  const base = JSON.parse(readFileSync(RESULTS, 'utf8'))
  const docs = []
  for (const path of artifacts) {
    try {
      docs.push(JSON.parse(readFileSync(path, 'utf8')))
    } catch (error) {
      console.warn(`  skipping ${path}: ${error.message}`)
    }
  }

  const result = mergeAtResults(base, docs, date)
  for (const warning of result.warnings) console.warn(`  ${warning}`)
  if (result.error) {
    console.error(result.error)
    process.exit(1)
  }
  if (result.missing.length > 0) {
    console.warn(
      `  no results from ${result.missing.join(', ')} — generatedAt stays ${base.generatedAt}`,
    )
  }
  if (!result.changed) {
    console.log(`at-merge: ${result.ran.join(', ')} → no grade changed; file left as is`)
    return
  }

  writeFileSync(RESULTS, `${JSON.stringify(result.doc, null, 2)}\n`, 'utf8')
  const covered = result.doc.components.filter((c) => Object.keys(c.results).length > 0).length
  console.log(
    `at-merge: ${result.ran.join(', ')} → ${covered}/${result.doc.components.length} ` +
      `components, generatedAt ${result.doc.generatedAt}`,
  )
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
