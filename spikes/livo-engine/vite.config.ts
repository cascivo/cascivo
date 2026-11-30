import { defineConfig, type Plugin } from 'vite-plus'
import { compile, facade, rxcore, type Engine } from './src/compile.ts'

/** Compile src/apps TSX for one engine and point `livo` at that engine's facade. */
function livo(engine: Engine): Plugin {
  return {
    name: `livo-engine-${engine}`,
    enforce: 'pre',
    resolveId(id) {
      if (id === 'livo') return facade[engine]
      if (id === 'rxcore') return rxcore
      return null
    },
    transform(code, id) {
      if (!/\/src\/apps\/[^?]+\.tsx$/.test(id)) return null
      return { code: compile(code, id, engine), map: null }
    },
  }
}

const project = (engine: Engine) => ({
  plugins: [livo(engine)],
  resolve: { conditions: ['browser'] },
  define: { __ENGINE__: JSON.stringify(engine) },
  test: {
    name: `engine-${engine}`,
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    server: { deps: { inline: [/solid-js/, /dom-expressions/] } },
  },
})

export default defineConfig({
  test: { projects: [project('a'), project('b')] },
})
