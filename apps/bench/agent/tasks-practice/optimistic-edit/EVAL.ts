import type { Locator, Page, Route } from '@playwright/test'
import { eventually } from '../../tasks/_lib.ts'

/**
 * The prompt: a ticket list with a status select per ticket (name "Status for <title>"), an
 * optimistic update, a PATCH to /api/tickets/:id, rollback plus an alert on failure ("blocked" is
 * the magic value the API refuses with 500).
 *
 * The API is installed here and holds every PATCH until the check releases it, so "immediately,
 * before the API has answered" is observable and not a race against a timer.
 */
interface Ticket {
  id: string
  title: string
  status: string
}

const SEED: Ticket[] = [
  { id: 't1', title: 'Fix login bug', status: 'open' },
  { id: 't2', title: 'Update billing page', status: 'open' },
  { id: 't3', title: 'Write release notes', status: 'done' },
]

const LABEL: Record<string, string> = {
  open: 'Open',
  'in-progress': 'In progress',
  done: 'Done',
  blocked: 'Blocked',
}

interface Api {
  patches: { id: string; body: unknown }[]
  /** Hold the next PATCH answer; call the returned function to let it through. */
  hold(): () => void
}

async function installApi(page: Page): Promise<Api> {
  const db = SEED.map((t) => ({ ...t }))
  const api: Api = { patches: [], hold: () => () => {} }
  let gate: Promise<void> = Promise.resolve()
  api.hold = () => {
    let release = () => {}
    gate = new Promise<void>((done) => {
      release = done
    })
    return release
  }
  await page.route('**/api/tickets**', async (route: Route) => {
    const request = route.request()
    const id = new URL(request.url()).pathname.replace(/\/+$/, '').split('/').pop() ?? ''
    if (request.method() === 'GET') return route.fulfill({ json: db })
    if (request.method() !== 'PATCH')
      return route.fulfill({ status: 405, json: { error: 'method' } })
    const body: unknown = request.postDataJSON()
    api.patches.push({ id, body })
    await gate
    const ticket = db.find((t) => t.id === id)
    const status = (body as { status?: unknown } | null)?.status
    if (ticket === undefined || typeof status !== 'string')
      return route.fulfill({ status: 400, json: { error: 'bad request' } })
    if (status === 'blocked')
      return route.fulfill({ status: 500, json: { error: 'Could not save' } })
    ticket.status = status
    return route.fulfill({ json: ticket })
  })
  return api
}

const statusBox = (page: Page, title: string) =>
  page.getByRole('combobox', { name: new RegExp(`status.*${title}`, 'i') }).first()

/** What the control shows: the selected option of a native select, else the control's own text. */
async function shown(box: Locator): Promise<string> {
  const text = await box.evaluate((el) =>
    el instanceof HTMLSelectElement
      ? (el.selectedOptions[0]?.textContent ?? '')
      : (el.textContent ?? ''),
  )
  return text.replace(/\s+/g, ' ').trim()
}

async function choose(page: Page, box: Locator, label: string): Promise<void> {
  const native = await box.evaluate((el) => el instanceof HTMLSelectElement)
  if (native) return void (await box.selectOption({ label }))
  await box.click({ timeout: 5000 })
  await page
    .getByRole('option', { name: new RegExp(`^\\s*${label}\\s*$`, 'i') })
    .first()
    .click({ timeout: 5000 })
}

const shows = (box: Locator, status: string) =>
  eventually(async () => new RegExp(`^${LABEL[status]}$`, 'i').test(await shown(box)), 3000)

const alerts = (page: Page) => page.getByRole('alert').filter({ hasText: /could not save/i })

export default async function evaluate(page: Page, baseUrl: string): Promise<void> {
  const api = await installApi(page)
  await page.goto(baseUrl)
  for (const t of SEED)
    if (!(await eventually(() => statusBox(page, t.title).isVisible())))
      throw new Error(`list: no status control named "Status for ${t.title}"`)
  for (const t of SEED)
    if (!(await shows(statusBox(page, t.title), t.status)))
      throw new Error(`list: "${t.title}" does not show ${LABEL[t.status]}`)

  // Success: the screen changes while the request is still held.
  const first = statusBox(page, 'Fix login bug')
  let release = api.hold()
  await choose(page, first, 'In progress')
  if (!(await shows(first, 'in-progress')))
    throw new Error('optimistic: the status did not change before the API answered')
  if (!(await eventually(async () => api.patches.length === 1)))
    throw new Error('request: choosing a status sent no PATCH')
  const sent = api.patches[0]
  if (sent?.id !== 't1' || JSON.stringify(sent.body) !== '{"status":"in-progress"}')
    throw new Error(
      `request: expected PATCH t1 {"status":"in-progress"}, got ${JSON.stringify(sent)}`,
    )
  release()
  await page.waitForTimeout(500)
  if (!(await shows(first, 'in-progress'))) throw new Error('success: the new status did not stay')
  if (await alerts(page).first().isVisible()) throw new Error('success: an error is shown')

  // Failure: shown at once, then rolled back with an error.
  const second = statusBox(page, 'Update billing page')
  release = api.hold()
  await choose(page, second, 'Blocked')
  if (!(await shows(second, 'blocked')))
    throw new Error('optimistic: Blocked was not shown before the API answered')
  release()
  if (!(await shows(second, 'open')))
    throw new Error('rollback: the status did not go back to Open after the API refused it')
  if (!(await eventually(() => alerts(page).first().isVisible())))
    throw new Error('error: no alert containing "Could not save" after the API refused the change')
  if (
    !(await shows(first, 'in-progress')) ||
    !(await shows(statusBox(page, 'Write release notes'), 'done'))
  )
    throw new Error('isolation: another ticket changed')

  await page.reload()
  if (!(await eventually(() => statusBox(page, 'Fix login bug').isVisible())))
    throw new Error('reload: the list did not come back')
  if (
    !(await shows(statusBox(page, 'Fix login bug'), 'in-progress')) ||
    !(await shows(statusBox(page, 'Update billing page'), 'open'))
  )
    throw new Error('reload: the page does not show what the API holds')
}
