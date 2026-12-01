import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { chromium, type Browser, type Page } from '@playwright/test'
import { resolveChromium } from '../../../../scripts/checks/lib/chromium.ts'

/** Serves one fixture's index.html for every path, so a history-routed fixture can be deep-linked. */
async function serve(file: string): Promise<{ url: string; server: Server }> {
  const html = readFileSync(file)
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(html)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, server }
}

export async function launch(): Promise<Browser> {
  const executablePath = resolveChromium(chromium.executablePath())
  return chromium.launch(executablePath === undefined ? {} : { executablePath })
}

/** The EVAL's verdict on one fixture: null when it passed, else its failure message. */
export async function runEval(
  evaluate: (page: Page, baseUrl: string) => Promise<void>,
  browser: Browser,
  fixture: string,
): Promise<string | null> {
  const { url, server } = await serve(fixture)
  const context = await browser.newContext()
  const page = await context.newPage()
  try {
    await evaluate(page, url)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  } finally {
    await context.close()
    await new Promise((done) => server.close(done))
  }
}
