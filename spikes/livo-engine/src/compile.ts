/** Compile livo TSX for one engine. Shared by the Vitest plugin and the browser bench. */
import { transformSync } from '@babel/core'
import tsPreset from '@babel/preset-typescript'
import jsxDomExpressions from 'babel-plugin-jsx-dom-expressions'
import { fileURLToPath } from 'node:url'

export type Engine = 'a' | 'b'
export const ENGINES: readonly Engine[] = ['a', 'b']

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url))

/** Module the compiled `livo` import resolves to. */
export const facade: Record<Engine, string> = { a: here('./a/livo.ts'), b: here('./b/livo.ts') }
/** dom-expressions' reactive core for Engine A. */
export const rxcore = here('./a/core.ts')
/** Where the compiler's helper imports (template, insert, ...) point. */
export const moduleName: Record<Engine, string> = { a: here('./a/web.ts'), b: 'solid-js/web' }

export function compile(code: string, filename: string, engine: Engine): string {
  const out = transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    sourceMaps: false,
    presets: [[tsPreset, { isTSX: true, allExtensions: true }]],
    // The same options babel-preset-solid passes, so both engines run the same compiled code.
    plugins: [
      [
        jsxDomExpressions,
        {
          moduleName: moduleName[engine],
          builtIns: [],
          contextToCustomElements: true,
          wrapConditionals: true,
          generate: 'dom',
        },
      ],
    ],
  })
  if (!out?.code) throw new Error(`babel produced no code for ${filename}`)
  return out.code
}
