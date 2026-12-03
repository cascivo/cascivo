import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { openSession, resolveTarget } from '../shared/browser.ts'
import { inPage } from '../shared/inpage.ts'
import { readStorageState } from '../shared/storage-state.ts'
import { loadTokens, scaleNames, staticScales } from '../shared/tokens.ts'
import { LONG_EDGE, MAX_SCREENS, VIEWPORT_HEIGHT, defaultPath, fit } from './capture.ts'
import { digest } from './digest.ts'

/** Options for {@link see}. */
export interface SeeOptions {
  /** Viewport width in CSS pixels (default 1280). */
  width?: number
  /** Where to write the PNG (default: a stable path in the OS temp directory). */
  out?: string
  /** Playwright `storageState` JSON (cookies + localStorage) for a page behind a login. */
  storageState?: string
}

/** A screenshot of a page, plus the text an agent needs beside it. */
export interface SeeResult {
  /** The URL that was captured. */
  url: string
  /** Viewport width the capture used, in CSS pixels. */
  width: number
  /** Absolute path of the PNG screenshot. */
  path: string
  /** Pixel size of the PNG: its long edge is at most 1280. */
  image: { width: number; height: number }
  /** Landmarks, heading outline and off-scale values: at most 40 lines. */
  digest: string
}

/**
 * Capture a page as a small PNG and a short text digest.
 *
 * Needs the optional `playwright` peer.
 *
 * @param url - An http(s) or `file:` URL, or a path to an `.html` file.
 * @param options - Viewport width and output path.
 */
export async function see(url: string, options: SeeOptions = {}): Promise<SeeResult> {
  const href = resolveTarget(url)
  const width = options.width ?? LONG_EDGE
  const path = resolve(options.out ?? defaultPath(href, width))
  const state =
    options.storageState === undefined ? undefined : readStorageState(options.storageState)
  const session = await openSession(state)
  try {
    const page = await session.open(href, { width, height: VIEWPORT_HEIGHT })
    const measured = await page.evaluate(inPage, {
      names: scaleNames(loadTokens()),
      declared: null,
      overflow: null,
      targets: null,
      elements: true,
      outline: true,
      maxElements: 2000,
    })
    const height = Math.min(measured.page.height, VIEWPORT_HEIGHT * MAX_SCREENS)
    const shot = await page.screenshot({
      type: 'png',
      fullPage: true,
      clip: { x: 0, y: 0, width, height },
    })
    const image = fit(width, height)
    let png = Buffer.from(shot)
    if (image.width !== width) {
      // Downscale in the browser that is already open: no image library to install.
      const scaler = await session.blank()
      const data = await scaler.evaluate(
        async (input: { src: string; width: number; height: number }) => {
          const img = new Image()
          img.src = input.src
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = input.width
          canvas.height = input.height
          const ctx = canvas.getContext('2d')
          if (!ctx) return ''
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(img, 0, 0, input.width, input.height)
          return canvas.toDataURL('image/png')
        },
        { src: `data:image/png;base64,${png.toString('base64')}`, ...image },
      )
      const base64 = data.slice(data.indexOf(',') + 1)
      if (base64 === '') throw new Error('@cascivo/design: could not downscale the screenshot')
      png = Buffer.from(base64, 'base64')
    }
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, png)
    return { url, width, path, image, digest: digest(measured, staticScales(loadTokens())) }
  } finally {
    await session.close()
  }
}
