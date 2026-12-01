import type { Page } from '@playwright/test'
import { eventually } from '../../tasks/_lib.ts'

/**
 * The prompt: Account / Workspace / Preferences steps, then Review and Submit. Per-step
 * validation that blocks Next, Back keeping values, and one POST /api/signup with the stated
 * body. The API is installed here, so the check sees exactly what the app sends.
 */
const heading = (page: Page, name: RegExp) => page.getByRole('heading', { name }).first()
const next = (page: Page) => page.getByRole('button', { name: /^\s*(next|continue)\s*$/i })
const back = (page: Page) => page.getByRole('button', { name: /^\s*(back|previous)\s*$/i })
const field = (page: Page, name: RegExp) => page.getByLabel(name).first()

const on = (page: Page, name: RegExp) => eventually(() => heading(page, name).isVisible(), 3000)

/** Clicks Next and fails unless the page stayed on `step` with a visible message. */
async function blocked(page: Page, step: RegExp, why: string): Promise<void> {
  await next(page).click({ timeout: 5000 })
  await page.waitForTimeout(400)
  if (!(await heading(page, step).isVisible())) throw new Error(`validation: ${why} left the step`)
  const message = page
    .getByRole('alert')
    .or(page.getByText(/required|invalid|valid|enter|must|at least|between|accept/i))
  if (!(await eventually(() => message.first().isVisible(), 2000)))
    throw new Error(`validation: ${why} showed no message`)
}

async function advance(page: Page, to: RegExp): Promise<void> {
  await next(page).click({ timeout: 5000 })
  if (!(await on(page, to))) throw new Error(`step: Next did not reach ${String(to)}`)
}

const ACCOUNT = /account/i
const WORKSPACE = /workspace/i
const PREFERENCES = /preferences/i
const REVIEW = /review/i

export default async function evaluate(page: Page, baseUrl: string): Promise<void> {
  const posts: unknown[] = []
  await page.route('**/api/signup', (route) => {
    posts.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { id: 's1' } })
  })
  await page.goto(baseUrl)
  if (!(await on(page, ACCOUNT))) throw new Error('step: the first step has no Account heading')

  await blocked(page, ACCOUNT, 'empty fields')
  await field(page, /full name/i).fill('Ada Lovelace')
  await field(page, /^\s*email/i).fill('not-an-email')
  await blocked(page, ACCOUNT, 'an invalid email')
  await field(page, /^\s*email/i).fill('ada@example.test')
  await advance(page, WORKSPACE)

  await field(page, /workspace name/i).fill('ab')
  await field(page, /seats/i).fill('5')
  await blocked(page, WORKSPACE, 'a two-character workspace name')
  await field(page, /workspace name/i).fill('Acme Labs')
  await field(page, /seats/i).fill('0')
  await blocked(page, WORKSPACE, 'zero seats')
  await field(page, /seats/i).fill('51')
  await blocked(page, WORKSPACE, '51 seats')
  await field(page, /seats/i).fill('5')
  await advance(page, PREFERENCES)

  await field(page, /product updates/i).check()
  await blocked(page, PREFERENCES, 'unaccepted terms')
  await field(page, /accept the terms/i).check()
  await advance(page, REVIEW)

  for (const value of ['Ada Lovelace', 'ada@example.test', 'Acme Labs', '5'])
    if (!(await eventually(() => page.getByText(value).first().isVisible(), 2000)))
      throw new Error(`review: "${value}" is not shown`)

  // Back keeps values, all the way to the first step.
  await back(page).click({ timeout: 5000 })
  if (!(await on(page, PREFERENCES)))
    throw new Error('back: Back from Review did not reach Preferences')
  if (
    !(await field(page, /accept the terms/i).isChecked()) ||
    !(await field(page, /product updates/i).isChecked())
  )
    throw new Error('back: the checkboxes lost their state')
  await back(page).click({ timeout: 5000 })
  if (!(await on(page, WORKSPACE))) throw new Error('back: Back did not reach Workspace')
  if (
    (await field(page, /workspace name/i).inputValue()) !== 'Acme Labs' ||
    (await field(page, /seats/i).inputValue()) !== '5'
  )
    throw new Error('back: the Workspace values were lost')
  await back(page).click({ timeout: 5000 })
  if (!(await on(page, ACCOUNT))) throw new Error('back: Back did not reach Account')
  if (
    (await field(page, /full name/i).inputValue()) !== 'Ada Lovelace' ||
    (await field(page, /^\s*email/i).inputValue()) !== 'ada@example.test'
  )
    throw new Error('back: the Account values were lost')

  // Forward again: kept values pass validation without retyping.
  await advance(page, WORKSPACE)
  await advance(page, PREFERENCES)
  await advance(page, REVIEW)

  await page.getByRole('button', { name: /^\s*submit\s*$/i }).click({ timeout: 5000 })
  if (
    !(await eventually(() =>
      page
        .getByText(/signup complete/i)
        .first()
        .isVisible(),
    ))
  )
    throw new Error('submit: no "Signup complete" confirmation')
  if (
    !(await page
      .getByText(/acme labs/i)
      .first()
      .isVisible())
  )
    throw new Error('submit: the confirmation does not name the workspace')
  if (posts.length !== 1)
    throw new Error(`submit: expected one POST /api/signup, saw ${posts.length}`)
  const want = {
    name: 'Ada Lovelace',
    email: 'ada@example.test',
    workspace: 'Acme Labs',
    seats: 5,
    updates: true,
    acceptedTerms: true,
  }
  if (JSON.stringify(posts[0]) !== JSON.stringify(want))
    throw new Error(`submit: body ${JSON.stringify(posts[0])} is not ${JSON.stringify(want)}`)
}
