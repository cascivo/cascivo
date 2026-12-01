/**
 * Browser bench for both engines: bundle sizes (esbuild, minified, gzip -9), op timings and the
 * mount/unmount heap check (Chromium via Playwright, heap via CDP). Writes bench/results.json.
 * Timings are machine-dependent; the leak verdict and sizes are the decision inputs.
 */
import { build, type Plugin } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { chromium, type Page } from 'playwright'
import { compile, ENGINES, facade, moduleName, rxcore, type Engine } from '../src/compile.ts'

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url))

function livo(engine: Engine): Plugin {
  return {
    name: `livo-${engine}`,
    setup(b) {
      b.onResolve({ filter: /^livo$/ }, () => ({ path: facade[engine] }))
      b.onResolve({ filter: /^livo\/web$/ }, () =>
        engine === 'a'
          ? { path: moduleName.a }
          : { path: here('../node_modules/solid-js/web/dist/web.js') },
      )
      b.onResolve({ filter: /^rxcore$/ }, () => ({ path: rxcore }))
      b.onLoad({ filter: /\/src\/apps\/.*\.tsx$/ }, (args) => ({
        contents: compile(readFileSync(args.path, 'utf8'), args.path, engine),
        loader: 'js',
        resolveDir: here('../src/apps'),
      }))
    },
  }
}

async function bundle(entry: string, engine: Engine, format: 'esm' | 'iife'): Promise<string> {
  const out = await build({
    entryPoints: [here(entry)],
    bundle: true,
    write: false,
    minify: true,
    format,
    platform: 'browser',
    target: 'es2022',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [livo(engine)],
    logLevel: 'error',
  })
  return out.outputFiles[0]!.text
}

const gz = (s: string): number => gzipSync(s, { level: 9 }).length

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b)
  return s[s.length >> 1]!
}

async function timeOps(page: Page): Promise<Record<string, number>> {
  const samples = await page.evaluate(() => {
    const el = document.getElementById('app')!
    const layout = (): number => document.body.offsetHeight
    const time = (fn: () => void): number => {
      const t0 = performance.now()
      fn()
      layout()
      return performance.now() - t0
    }
    const out: Record<string, number[]> = {
      'create 10k rows': [],
      'update every 10th': [],
      'swap rows': [],
      'clear 10k rows': [],
      'todomvc add 1k + toggle all + clear': [],
    }
    for (let i = 0; i < 13; i++) {
      const t = window.livoBench.createTable()
      const dispose = t.mount(el)
      const s = [
        time(() => t.ops.run(10_000)),
        time(() => t.ops.update()),
        time(() => t.ops.swap()),
        time(() => t.ops.clear()),
      ]
      dispose()
      const todo = window.livoBench.createTodo()
      const disposeTodo = todo.mount(el)
      const tt = time(() => {
        for (let k = 0; k < 1000; k++) todo.add(`todo ${k}`)
        layout()
        el.querySelector<HTMLInputElement>('.toggle-all')!.click()
        layout()
        el.querySelector<HTMLButtonElement>('.clear-completed')!.click()
      })
      disposeTodo()
      if (i < 3) continue // warm-up
      out['create 10k rows']!.push(s[0]!)
      out['update every 10th']!.push(s[1]!)
      out['swap rows']!.push(s[2]!)
      out['clear 10k rows']!.push(s[3]!)
      out['todomvc add 1k + toggle all + clear']!.push(tt)
    }
    return out
  })
  return Object.fromEntries(Object.entries(samples).map(([k, v]) => [k, +median(v).toFixed(1)]))
}

interface Heap {
  heapMB: number
  nodes: number
  listeners: number
}

async function leakCheck(page: Page, cycles: number, forgetDispose: boolean) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('HeapProfiler.enable')
  const sample = async (): Promise<Heap> => {
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    const dom = await cdp.send('Memory.getDOMCounters')
    return {
      heapMB: +(usedSize / 2 ** 20).toFixed(2),
      nodes: dom.nodes,
      listeners: dom.jsEventListeners,
    }
  }
  const run = (n: number): Promise<number> =>
    page.evaluate(
      ([n, forget]) => {
        // A fresh store per cycle; only the module-level `density` signal, read by every row,
        // outlives it. A row that is not disposed stays reachable from that signal.
        const el = document.getElementById('app')!
        const t0 = performance.now()
        for (let i = 0; i < n; i++) {
          const t = window.livoBench.createTable()
          const dispose = t.mount(el)
          t.ops.run(10_000)
          void document.body.offsetHeight
          if (forget) el.textContent = ''
          else dispose()
        }
        return (performance.now() - t0) / n
      },
      [n, forgetDispose] as const,
    )
  await run(2) // warm-up: JIT, template caches, delegated listeners
  const before = await sample()
  const msPerCycle = await run(cycles)
  const after = await sample()
  await cdp.detach()
  const growthMB = +(after.heapMB - before.heapMB).toFixed(2)
  // Pass: under 1 MB retained after N cycles of 10k rows (a leaked row set is ~5+ MB) and the
  // DOM node count back to its warm baseline.
  const pass = growthMB < 1 && after.nodes - before.nodes < 100
  return { cycles, msPerCycle: +msPerCycle.toFixed(1), before, after, growthMB, pass }
}

const results: Record<string, unknown> = {}
// LIVO_CHROMIUM: a preinstalled Chromium when the pinned Playwright has not downloaded its own.
const executablePath = process.env.LIVO_CHROMIUM
const browser = await chromium.launch(executablePath ? { executablePath } : {})
for (const engine of ENGINES) {
  const app = await bundle('./entry.ts', engine, 'iife')
  const sizes = {
    runtimeGzip: gz(await bundle('./runtime.ts', engine, 'esm')),
    runtimeRouterQueryGzip: gz(await bundle('./runtime-router-query.ts', engine, 'esm')),
    benchAppsGzip: gz(app),
  }
  const fresh = async (): Promise<Page> => {
    const page = await browser.newPage()
    await page.setContent('<!doctype html><body><div id="app"></div></body>')
    await page.addScriptTag({ content: app })
    return page
  }
  let page = await fresh()
  const ops = await timeOps(page)
  await page.close()
  page = await fresh()
  const leak = await leakCheck(page, 20, false)
  await page.close()
  page = await fresh()
  const control = await leakCheck(page, 5, true)
  await page.close()
  results[engine] = { sizes, ops, leak, leakControl: control }
  console.log(engine, JSON.stringify(results[engine], null, 1))
}
await browser.close()
writeFileSync(here('./results.json'), `${JSON.stringify(results, null, 2)}\n`)
