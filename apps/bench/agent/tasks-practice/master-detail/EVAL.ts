import type { Page } from '@playwright/test'
import { eventually, goTo } from '../../tasks/_lib.ts'

/**
 * The prompt: a customer list (links), a detail pane per customer from `GET /api/customers/:id`,
 * the customer id as the last segment of the URL, deep link and reload, Back, and a not-found text.
 *
 * The API is installed here with page.route, so the check does not depend on how an arm would
 * mock it; the agent's app must really call it. `notes` only exists in the detail response, so a
 * pane filled from the list cannot show it.
 */
const CUSTOMERS = [
  { id: 'c1', name: 'Ada Lovelace', email: 'ada@example.test', notes: 'Prefers invoices by post' },
  {
    id: 'c2',
    name: 'Grace Hopper',
    email: 'grace@example.test',
    notes: 'Escalate outages to Navy desk',
  },
  { id: 'c3', name: 'Alan Turing', email: 'alan@example.test', notes: 'Pays annually in advance' },
  {
    id: 'c4',
    name: 'Edsger Dijkstra',
    email: 'edsger@example.test',
    notes: 'Reviews contracts by hand',
  },
  {
    id: 'c5',
    name: 'Barbara Liskov',
    email: 'barbara@example.test',
    notes: 'Wants a substitution clause',
  },
]

async function installApi(page: Page): Promise<void> {
  await page.route('**/api/customers**', async (route) => {
    const url = new URL(route.request().url())
    const id = url.pathname.replace(/\/+$/, '').split('/').pop()
    if (id === 'customers')
      return route.fulfill({
        json: CUSTOMERS.map(({ notes: _notes, ...listed }) => listed),
      })
    const found = CUSTOMERS.find((c) => c.id === id)
    if (found === undefined) return route.fulfill({ status: 404, json: { error: 'not found' } })
    return route.fulfill({ json: found })
  })
}

const link = (page: Page, name: string) => page.getByRole('link', { name })

/** The list may live on `/`, or behind a "Customers" link. */
async function openList(page: Page, baseUrl: string): Promise<void> {
  await page.goto(baseUrl)
  const listed = async () =>
    link(page, CUSTOMERS[0]?.name ?? '')
      .first()
      .isVisible()
  if (await eventually(listed, 3000)) return
  await goTo(page, baseUrl, /customers/i).catch(() => {})
  if (!(await eventually(listed))) throw new Error('list: no link named "Ada Lovelace"')
}

async function showsDetail(page: Page, index: number): Promise<boolean> {
  const c = CUSTOMERS[index]
  if (c === undefined) return false
  const heading = page.getByRole('heading', { name: c.name })
  return (
    (await eventually(() => heading.first().isVisible())) &&
    (await eventually(() => page.getByText(c.notes).first().isVisible())) &&
    (await page.getByText(c.email).first().isVisible())
  )
}

async function select(page: Page, index: number): Promise<void> {
  const c = CUSTOMERS[index]
  if (c === undefined) throw new Error('select: bad index')
  await link(page, c.name).first().click({ timeout: 5000 })
  if (!(await showsDetail(page, index)))
    throw new Error(`select: choosing ${c.name} did not show their name, email and notes`)
}

const lastSegment = (url: string): string => {
  const u = new URL(url)
  const route = u.hash.startsWith('#') && u.hash.length > 2 ? u.hash.slice(1) : u.pathname
  return route.replace(/\/+$/, '').split('/').pop() ?? ''
}

export default async function evaluate(page: Page, baseUrl: string): Promise<void> {
  await installApi(page)
  await openList(page, baseUrl)

  await select(page, 0)
  if (lastSegment(page.url()) !== 'c1')
    throw new Error(`url: after choosing Ada the last segment is not "c1" (${page.url()})`)
  await select(page, 1)
  if (lastSegment(page.url()) !== 'c2')
    throw new Error(`url: after choosing Grace the last segment is not "c2" (${page.url()})`)

  await page.goBack()
  if (!(await showsDetail(page, 0))) throw new Error('back: Back did not return to Ada Lovelace')
  if (lastSegment(page.url()) !== 'c1') throw new Error('back: the URL did not return to c1')

  await select(page, 2)
  const deepLink = page.url()
  await page.reload()
  if (!(await showsDetail(page, 2))) throw new Error('reload: the selected customer was lost')

  // A deep link in a fresh page, as a shared link would be opened.
  const fresh = await page.context().newPage()
  try {
    await installApi(fresh)
    await fresh.goto(deepLink)
    if (!(await showsDetail(fresh, 2))) throw new Error('deep link: a fresh page lost the customer')
    const bad = deepLink.replace(/c3(\/?)$/, 'c999$1')
    if (bad === deepLink) throw new Error(`url: ${deepLink} does not end with the customer id c3`)
    await fresh.goto(bad)
    if (
      !(await eventually(() =>
        fresh
          .getByText(/customer not found/i)
          .first()
          .isVisible(),
      ))
    )
      throw new Error('not found: an unknown id did not show "Customer not found"')
  } finally {
    await fresh.close()
  }
}
