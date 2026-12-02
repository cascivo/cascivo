import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as real from '@cascivo/design'
import { design } from './design.js'

type Design = typeof real

/** The real package with the named exports replaced — so a missed call hits a real stub. */
const fake = (overrides: Partial<Design>) => async (): Promise<Design> => ({
  ...real,
  ...overrides,
})

let logs: string[]

beforeEach(() => {
  logs = []
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    logs.push(args.join(' '))
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  process.exitCode = undefined
})

describe('cascivo design', () => {
  it('surfaces the stub error while the package is a skeleton', async () => {
    await expect(design(['plan', 'a pricing page'])).rejects.toThrow(/not implemented/)
    await expect(design(['init'])).rejects.toThrow(/not implemented/)
  })

  const finding = (i: number, level: 'error' | 'warn') => ({
    rule: 'contrast',
    category: 'contrast' as const,
    level,
    message: 'too low',
    fix: `fix ${i}`,
    selector: 'p',
    count: 2,
    selectors: ['p'],
  })
  const score = {
    total: 90,
    categories: { mobile: 100, a11y: 100, contrast: 50, tokens: 100, hierarchy: 100 },
  }

  it('check: prints the compact report capped by --max, and fails on an error finding', async () => {
    const check = vi.fn<Design['check']>(async (target) => ({
      target,
      cascivo: false,
      score,
      findings: [finding(1, 'error'), finding(2, 'warn'), finding(3, 'warn')],
    }))
    await design(['check', 'page.html', '--max', '2'], fake({ check }))
    expect(check).toHaveBeenCalledWith('page.html')
    expect(logs.join('\n').split('\n')).toEqual([
      'score 90/100 — mobile 100 · a11y 100 · contrast 50 · tokens 100 · hierarchy 100 — 1 error, 2 warnings',
      'error contrast p ×2 — too low → fix 1',
      'warn contrast p ×2 — too low → fix 2',
      '… 1 more (raise --max, or --json for all)',
    ])
    expect(process.exitCode).toBe(1)
  })

  it('check --json: prints every finding and passes when none is an error', async () => {
    const check = vi.fn<Design['check']>(async (target) => ({
      target,
      cascivo: true,
      score,
      findings: [finding(1, 'warn'), finding(2, 'warn')],
    }))
    await design(['check', 'page.html', '--max', '1', '--json'], fake({ check }))
    expect(JSON.parse(logs.join('\n'))).toMatchObject({
      target: 'page.html',
      score: { total: 90 },
      findings: [{ fix: 'fix 1' }, { fix: 'fix 2' }],
    })
    expect(process.exitCode).toBeUndefined()
  })

  it('see: passes --width and --out, prints the screenshot path then the digest', async () => {
    const see = vi.fn<Design['see']>(async (url, options) => ({
      url,
      width: options?.width ?? 1280,
      path: '/tmp/shot.png',
      image: { width: 390, height: 800 },
      digest: 'a hero',
    }))
    await design(['see', 'https://example.test', '--width=390', '--out', 's.png'], fake({ see }))
    expect(see).toHaveBeenCalledWith('https://example.test', { width: 390, out: 's.png' })
    expect(logs).toEqual(['screenshot /tmp/shot.png (390×800)\na hero'])
  })

  it('plan: passes --format and prints the plan', async () => {
    const plan = vi.fn<Design['plan']>(() => ({
      archetype: 'pricing',
      format: 'cv',
      output: 'page',
    }))
    await design(['plan', 'a pricing page', '--format', 'cv'], fake({ plan }))
    expect(plan).toHaveBeenCalledWith('a pricing page', { format: 'cv' })
    expect(logs).toEqual(['page'])
  })

  it('theme: passes the seed, mode and name, and prints the stylesheet', async () => {
    const theme = vi.fn<Design['theme']>(() => ({
      seed: '#0079bf',
      mode: 'light',
      name: 'custom',
      css: ':root{}',
    }))
    await design(['theme', '--seed', '#0079bf'], fake({ theme }))
    expect(theme).toHaveBeenCalledWith({ seed: '#0079bf' })
    await design(
      ['theme', '--seed', '#0079bf', '--mode', 'dark', '--name', 'brand'],
      fake({ theme }),
    )
    expect(theme).toHaveBeenLastCalledWith({ seed: '#0079bf', mode: 'dark', name: 'brand' })
    expect(logs).toEqual([':root{}', ':root{}'])
  })

  it('theme: generates a real stylesheet through the real package', async () => {
    await design(['theme', '--seed', '#0079bf'])
    expect(logs.join('\n')).toContain('@layer cascivo.theme {')
    expect(logs.join('\n')).toContain('--cascivo-color-accent:')
  })

  it('rejects bad input before loading the package', async () => {
    const load = vi.fn(fake({}))
    await expect(design(['check'], load)).rejects.toThrow(/Usage: cascivo design check/)
    await expect(design(['check', 'x', '--max', 'many'], load)).rejects.toThrow(/--max/)
    await expect(design(['plan', 'x', '--format', 'pdf'], load)).rejects.toThrow(/cv or view/)
    await expect(design(['theme', '--seed', 'blue'], load)).rejects.toThrow(/--seed <hex>/)
    await expect(design(['theme', '--seed', '#fff', '--mode', 'dim'], load)).rejects.toThrow(
      /light or dark/,
    )
    await expect(design(['nope'], load)).rejects.toThrow(/Unknown design subcommand/)
    expect(load).not.toHaveBeenCalled()
  })
})
