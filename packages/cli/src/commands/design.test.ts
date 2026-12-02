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
    await expect(design(['check', 'https://example.test'])).rejects.toThrow(/not implemented/)
    await expect(design(['see', 'https://example.test'])).rejects.toThrow(/not implemented/)
    await expect(design(['theme', '--seed', '#0079bf'])).rejects.toThrow(/not implemented/)
  })

  it('check: passes the target and --max, and fails on an error finding', async () => {
    const check = vi.fn<Design['check']>(async (target) => ({
      target,
      findings: [{ rule: 'contrast', level: 'error', message: 'too low' }],
    }))
    await design(['check', 'page.html', '--max', '5', '--json'], fake({ check }))
    expect(check).toHaveBeenCalledWith('page.html', { max: 5 })
    expect(JSON.parse(logs.join('\n'))).toMatchObject({ target: 'page.html' })
    expect(process.exitCode).toBe(1)
  })

  it('see: passes --width and prints the digest', async () => {
    const see = vi.fn<Design['see']>(async (url) => ({ url, width: 390, digest: 'a hero' }))
    await design(['see', 'https://example.test', '--width=390'], fake({ see }))
    expect(see).toHaveBeenCalledWith('https://example.test', { width: 390 })
    expect(logs).toEqual(['a hero'])
  })

  it('plan: passes --format and prints the plan', async () => {
    const plan = vi.fn<Design['plan']>((brief, options) => ({
      ...real.plan(brief, options),
      output: 'page',
    }))
    await design(['plan', 'a pricing page', '--format', 'cv'], fake({ plan }))
    expect(plan).toHaveBeenCalledWith('a pricing page', { format: 'cv' })
    expect(logs).toEqual(['page'])
  })

  it('plan: prints the real plan, and --json gives the structured result', async () => {
    await design(['plan', 'a pricing page with three plans'])
    expect(logs.join('\n')).toMatch(/^# plan: pricing /)
    expect(logs.join('\n')).toContain('@title "a pricing page with three plans"')

    logs = []
    await design(['plan', 'a pricing page with three plans', '--format=view', '--json'])
    const result = JSON.parse(logs.join('\n')) as unknown
    expect(result).toMatchObject({ archetype: 'pricing', format: 'view', slots: ['hero', 'plans'] })
  })

  it('init: passes --theme and --force, and says when it kept a file', async () => {
    const init = vi.fn<Design['init']>(async ({ theme = 'light', force = false } = {}) => ({
      path: '/p/DESIGN.md',
      written: force,
      theme,
    }))
    await design(['init', '--theme', 'dark', '--force'], fake({ init }))
    expect(init).toHaveBeenCalledWith({ cwd: process.cwd(), force: true, theme: 'dark' })
    await design(['init'], fake({ init }))
    expect(init).toHaveBeenLastCalledWith({ cwd: process.cwd(), force: false })
    expect(logs).toEqual([
      'Wrote /p/DESIGN.md (dark theme)',
      'Kept existing /p/DESIGN.md. Pass --force to replace it.',
    ])
  })

  it('init: an unknown theme is an error that lists the themes', async () => {
    await expect(design(['init', '--theme', 'neon'])).rejects.toThrow(/Unknown theme "neon".*light/)
  })

  it('theme: passes the seed and prints the stylesheet', async () => {
    const theme = vi.fn<Design['theme']>((seed) => ({ seed, css: ':root{}' }))
    await design(['theme', '--seed', '#0079bf'], fake({ theme }))
    expect(theme).toHaveBeenCalledWith('#0079bf')
    expect(logs).toEqual([':root{}'])
  })

  it('rejects bad input before loading the package', async () => {
    const load = vi.fn(fake({}))
    await expect(design(['check'], load)).rejects.toThrow(/Usage: cascivo design check/)
    await expect(design(['check', 'x', '--max', 'many'], load)).rejects.toThrow(/--max/)
    await expect(design(['plan', 'x', '--format', 'pdf'], load)).rejects.toThrow(/cv or view/)
    await expect(design(['init', '--theme'], load)).rejects.toThrow(/init \[--theme <name>\]/)
    await expect(design(['theme', '--seed', 'blue'], load)).rejects.toThrow(/--seed <hex>/)
    await expect(design(['nope'], load)).rejects.toThrow(/Unknown design subcommand/)
    expect(load).not.toHaveBeenCalled()
  })
})
