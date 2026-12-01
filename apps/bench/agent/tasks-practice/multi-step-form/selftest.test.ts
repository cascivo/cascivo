import type { Browser } from '@playwright/test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { launch, runEval } from '../_selftest.ts'
import evaluate from './EVAL.ts'

// Needs a real Chromium, so it stays out of the default run: EVAL_SLOW=1 enables it.
const slow = process.env['EVAL_SLOW'] ? describe : describe.skip
const fixture = (name: string) => new URL(`./fixtures/${name}/index.html`, import.meta.url).pathname

slow('multi-step-form EVAL', () => {
  let browser: Browser
  beforeAll(async () => {
    browser = await launch()
  })
  afterAll(async () => {
    await browser.close()
  })

  it('passes a wizard that validates per step and keeps values', async () => {
    expect(await runEval(evaluate, browser, fixture('good'))).toBeNull()
  })

  it('fails a wizard that loses values on Back', async () => {
    expect(await runEval(evaluate, browser, fixture('broken'))).toMatch(/back:/)
  })
})
