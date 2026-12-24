/**
 * Post-build for @cascivo/mcp: make the published package self-contained.
 *
 * `npx -y @cascivo/mcp` runs with no repo checkout and possibly no network,
 * so every data file a tool depends on is bundled next to the built server
 * (the loaders in src/ probe `join(HERE, '<file>')` before falling back to
 * the network). Missing bundle files are a build error, not a silent skip —
 * shipping without them regresses tools to network-only (or, for templates,
 * to an empty catalog).
 */
import { chmodSync, copyFileSync, cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO_ROOT = join(PKG_ROOT, '..', '..')
const DIST = join(PKG_ROOT, 'dist')

// Keep the CLI shebang.
const entry = join(DIST, 'index.mjs')
let content = readFileSync(entry, 'utf8')
content = content
  .replaceAll('from"ajv/dist/2020"', 'from"ajv/dist/2020.js"')
  .replaceAll("from 'ajv/dist/2020'", "from 'ajv/dist/2020.js'")
  .replaceAll('from "ajv/dist/2020"', 'from "ajv/dist/2020.js"')
if (!content.startsWith('#!/')) content = `#!/usr/bin/env node\n${content}`
writeFileSync(entry, content)
chmodSync(entry, 0o755)

const DATA_FILES = [
  ['registry.json', join(REPO_ROOT, 'registry.json')],
  ['tokens.catalog.json', join(REPO_ROOT, 'apps', 'site', 'public', 'tokens.catalog.json')],
  ['icons.catalog.json', join(REPO_ROOT, 'apps', 'site', 'public', 'icons.catalog.json')],
  ['tokens.variants.json', join(REPO_ROOT, 'apps', 'site', 'public', 'tokens.variants.json')],
  ['context.json', join(REPO_ROOT, 'apps', 'site', 'public', 'context.json')],
  ['marketplace.json', join(REPO_ROOT, 'apps', 'site', 'public', 'marketplace.json')],
  // get_component {target: "html"}: the cv-* classes and anatomy of every unit.
  ['contract.json', join(REPO_ROOT, 'packages', 'css', 'contract.json')],
]

for (const [name, src] of DATA_FILES) {
  if (!existsSync(src)) {
    console.error(`postbuild: missing ${src} — run \`pnpm regen\` first`)
    process.exit(1)
  }
  copyFileSync(src, join(DIST, name))
}

for (const version of ['v0_9', 'v1_0']) {
  const fixtures = join(REPO_ROOT, 'packages', 'render', 'src', '__fixtures__', 'a2ui', version)
  const catalog = join(REPO_ROOT, 'packages', 'render', 'schema', 'a2ui', version, 'catalog.json')
  if (!existsSync(fixtures) || !existsSync(catalog)) {
    console.error(`postbuild: missing A2UI ${version} schemas — run \`pnpm schema:generate\` first`)
    process.exit(1)
  }
  const output = join(DIST, 'a2ui', version)
  cpSync(fixtures, output, { recursive: true })
  copyFileSync(catalog, join(output, 'cascivo_catalog.json'))
}

const contextDir = join(REPO_ROOT, 'apps', 'site', 'public', 'context')
if (!existsSync(contextDir)) {
  console.error(`postbuild: missing ${contextDir} — run \`pnpm regen\` first`)
  process.exit(1)
}
cpSync(contextDir, join(DIST, 'context'), { recursive: true })

// Concept guides, so the offline `get_guide` MCP tool works with no repo checkout
// and no network (the loader probes dist/guides among its candidates).
const guidesDir = join(REPO_ROOT, 'apps', 'site', 'public', 'docs')
if (!existsSync(guidesDir)) {
  console.error(`postbuild: missing ${guidesDir} — run \`pnpm regen\` first`)
  process.exit(1)
}
cpSync(guidesDir, join(DIST, 'guides'), { recursive: true })

// The CLI version the tools that run `npx cascivo@<version>` pin to (src/run-cli.ts): the one
// built from the same commit, so a published server always writes the files it was tested with.
const cliPkg = JSON.parse(readFileSync(join(REPO_ROOT, 'packages', 'cli', 'package.json'), 'utf8'))
writeFileSync(join(DIST, 'cli-version.json'), `${JSON.stringify({ version: cliPkg.version })}\n`)

console.log(`Bundled ${DATA_FILES.length} data files + context/ + guides/ into dist/`)
