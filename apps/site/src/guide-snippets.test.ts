/**
 * Type-checks every ```tsx block of the guides that teach an API with real code (I18N, FORMS,
 * DATA-TABLE-SERVER). `docs-imports.test.ts` proves an import resolves; nothing else proves the
 * snippet around it compiles, which is how a guide ends up teaching a prop that was renamed.
 *
 * A block is compiled on its own, under the strict flags adopters use. A block whose first line is
 * `// file: <path>` is written to that path instead, so one block can import another.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../../..')
// A guide with other, illustrative snippets names the one section that must compile.
const GUIDES: { file: string; section?: string }[] = [
  { file: 'I18N.md' },
  { file: 'FORMS.md' },
  { file: 'DATA-TABLE-SERVER.md' },
  { file: 'THEMING.md', section: 'Custom theme with the CLI' },
]
const VIRTUAL = '/virtual'
// Snippets are React code, so they resolve React's types the way packages/react does.
const REACT_TYPES = dirname(
  createRequire(resolve(ROOT, 'packages/react/package.json')).resolve('@types/react/package.json'),
)

interface Snippet {
  path: string
  code: string
}

function snippets(guide: string, section?: string): Snippet[] {
  let text = readFileSync(resolve(ROOT, 'docs', guide), 'utf8')
  if (section) {
    const start = text.indexOf(`## ${section}\n`)
    expect(start, `${guide} lost its "${section}" section`).toBeGreaterThanOrEqual(0)
    const rest = text.slice(start + 3)
    const end = rest.search(/\n## /)
    text = end === -1 ? rest : rest.slice(0, end)
  }
  const out: Snippet[] = []
  const fence = /```tsx\n([\s\S]*?)```/g
  for (let m = fence.exec(text); m; m = fence.exec(text)) {
    const code = m[1] ?? ''
    const named = /^\/\/ file: (\S+)\n/.exec(code)
    out.push({
      path: `${VIRTUAL}/${guide.replace('.md', '')}/${named?.[1] ?? `snippet-${out.length}.tsx`}`,
      code,
    })
  }
  return out
}

const SHIM = `declare module '*.module.css' { const c: Record<string, string>; export default c }`

function check(files: Snippet[]): string[] {
  const sources = new Map(files.map((f) => [f.path, f.code]))
  sources.set(`${VIRTUAL}/shim.d.ts`, SHIM)
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    skipLibCheck: true,
    noEmit: true,
    allowImportingTsExtensions: true,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    types: [],
    paths: {
      react: [resolve(REACT_TYPES, 'index.d.ts')],
      'react/jsx-runtime': [resolve(REACT_TYPES, 'jsx-runtime.d.ts')],
      '@cascivo/react': [resolve(ROOT, 'packages/react/src/index.ts')],
      '@cascivo/core': [resolve(ROOT, 'packages/core/src/index.ts')],
      '@cascivo/core/pure': [resolve(ROOT, 'packages/core/src/pure.ts')],
      '@cascivo/tokens/tokens': [resolve(ROOT, 'packages/tokens/src/tokens.d.ts')],
      '@cascivo/tokens/style-contract': [resolve(ROOT, 'packages/tokens/src/style-contract.d.ts')],
      '@cascivo/i18n': [resolve(ROOT, 'packages/i18n/src/index.ts')],
    },
    baseUrl: ROOT,
    typeRoots: [resolve(ROOT, 'apps/site/node_modules/@types')],
  }
  const host = ts.createCompilerHost(options)
  const { fileExists, readFile, getSourceFile } = host
  host.fileExists = (f) => sources.has(f) || fileExists(f)
  const { directoryExists } = host
  host.directoryExists = (d) => d.startsWith(VIRTUAL) || (directoryExists?.(d) ?? false)
  host.readFile = (f) => sources.get(f) ?? readFile(f)
  host.getSourceFile = (f, lang, onError) => {
    const src = sources.get(f)
    return src === undefined
      ? getSourceFile(f, lang, onError)
      : ts.createSourceFile(f, src, lang, true)
  }
  const roots = [...sources.keys()]
  const program = ts.createProgram(roots, options, host)
  const found: string[] = []
  for (const root of roots) {
    const file = program.getSourceFile(root)
    if (!file) continue
    for (const d of ts.getPreEmitDiagnostics(program, file)) {
      const pos =
        d.start === undefined ? '' : `:${file.getLineAndCharacterOfPosition(d.start).line + 1}`
      found.push(
        `${root.replace(`${VIRTUAL}/`, '')}${pos} ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`,
      )
    }
  }
  return found
}

describe('guide snippets', () => {
  for (const { file: guide, section } of GUIDES) {
    it(`${guide}: every tsx block type-checks`, () => {
      const blocks = snippets(guide, section)
      expect(blocks.length).toBeGreaterThan(0)
      expect(check(blocks)).toEqual([])
    }, 120_000)
  }
})
