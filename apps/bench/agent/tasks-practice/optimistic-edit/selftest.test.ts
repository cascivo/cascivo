import type { Browser } from '@playwright/test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { launch, runEval } from '../_selftest.ts'
import evaluate from './EVAL.ts'

// Needs a real Chromium, so it stays out of the default run: EVAL_SLOW=1 enables it.
const slow = process.env['EVAL_SLOW'] ? describe : describe.skip
const fixture = (name: string) => new URL(`./fixtures/${name}/index.html`, import.meta.url).pathname

slow('optimistic-edit EVAL', () => {
  let browser: Browser
  beforeAll(async () => {
    browser = await launch()
  })
  afterAll(async () => {
    await browser.close()
  })

  it('passes an optimistic fixture that rolls back with an alert', async () => {
    expect(await runEval(evaluate, browser, fixture('good'))).toBeNull()
  })

  it('fails a fixture that keeps the refused status', async () => {
    expect(await runEval(evaluate, browser, fixture('broken'))).toMatch(/rollback:/)
  })

  it('fails a fixture that waits for the API before changing the screen', async () => {
    expect(await runEval(evaluate, browser, fixture('broken-pessimistic'))).toMatch(/optimistic:/)
  })
})
