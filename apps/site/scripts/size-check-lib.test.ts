import { describe, expect, it } from 'vitest'
import {
  htmlAssets,
  lazyImport,
  mapDepsTable,
  normalize,
  registryChunks,
  staticClosure,
  staticImports,
} from './size-check-lib.mjs'

// Shapes copied from a real apps/site build (Vite 8 / Rolldown, minified).
const ENTRY =
  'const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/a.css","assets/DocsApp-x1.js","assets/shared-s1.js","assets/DocsApp-c1.css"])))=>i.map(i=>d[i]);' +
  'import{t as e}from"./jsxRuntime.module-J1.js";import"./side-effect-S1.js";' +
  'var vr=b(()=>R(()=>import(`./DocsApp-x1.js`).then(e=>({default:e.DocsApp})),__vite__mapDeps([1,2,3])));' +
  'const s="from\\"./not-a-chunk.css\\""'

describe('staticImports', () => {
  it('finds `from"./x.js"` and bare `import"./x.js"`, not dynamic imports', () => {
    expect(staticImports(ENTRY)).toEqual(['./jsxRuntime.module-J1.js', './side-effect-S1.js'])
  })
})

describe('mapDepsTable / lazyImport', () => {
  it('reads the dep table', () => {
    expect(mapDepsTable(ENTRY)).toHaveLength(4)
    expect(mapDepsTable('no table')).toEqual([])
  })

  it('resolves a lazy chunk and the deps Vite preloads with it', () => {
    expect(lazyImport(ENTRY, 'DocsApp')).toEqual({
      file: 'assets/DocsApp-x1.js',
      deps: ['assets/DocsApp-x1.js', 'assets/shared-s1.js', 'assets/DocsApp-c1.css'],
    })
    expect(lazyImport(ENTRY, 'Missing')).toBeNull()
  })

  it('handles a lazy import without preload deps', () => {
    expect(lazyImport('import("./highlighter-h1.js").then(m=>m)', 'highlighter')).toEqual({
      file: 'assets/highlighter-h1.js',
      deps: [],
    })
  })

  it('does not match a longer chunk name with the same prefix', () => {
    expect(lazyImport('import(`./DocsAppShell-z.js`)', 'DocsApp')).toBeNull()
  })
})

describe('staticClosure', () => {
  it('follows static imports transitively, once each, relative to the importer', () => {
    const files: Record<string, string> = {
      'assets/a.js': 'import{x}from"./b.js";import"./c.js";import(`./lazy.js`)',
      'assets/b.js': 'import"./c.js"',
      'assets/c.js': 'import{a}from"./a.js"',
    }
    const read = (p: string) => files[p] ?? ''
    expect(staticClosure('assets/a.js', read).sort()).toEqual([
      'assets/a.js',
      'assets/b.js',
      'assets/c.js',
    ])
  })

  it('normalizes ./ and ../ segments', () => {
    expect(normalize('assets/./x.js')).toBe('assets/x.js')
    expect(normalize('assets/sub/../x.js')).toBe('assets/x.js')
  })
})

describe('htmlAssets', () => {
  it('reads the module entry and local stylesheets', () => {
    const html =
      '<script type="application/ld+json">{}</script>' +
      '<script type="module" crossorigin src="/assets/index-1.js"></script>' +
      '<link rel="modulepreload" href="/assets/x.js">' +
      '<link rel="stylesheet" crossorigin href="/assets/index-1.css">' +
      '<link rel="stylesheet" href="https://fonts.example/f.css">'
    expect(htmlAssets(html)).toEqual({
      scripts: ['assets/index-1.js'],
      styles: ['assets/index-1.css'],
    })
  })
})

describe('registryChunks', () => {
  it('flags only chunks that embed many entries', () => {
    const files: Record<string, string> = {
      'assets/registry.js': 'whenNotToUse:[],'.repeat(200),
      'assets/page.js': 'e.intent.whenNotToUse?.length',
    }
    expect(registryChunks(Object.keys(files), (p: string) => files[p] ?? '')).toEqual([
      'assets/registry.js',
    ])
  })
})
