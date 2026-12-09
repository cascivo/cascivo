import { describe, expect, it } from 'vitest'
import { shouldIntercept } from './router'

const origin = 'https://cascivo.dev'
const click = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
}
const link = { href: `${origin}/docs/components/button`, target: '', hasDownload: false }

const run = (e: Partial<typeof click> = {}, a: Partial<typeof link> = {}) =>
  shouldIntercept({ ...click, ...e }, { ...link, ...a }, origin)
const path = (p: string) => run({}, { href: origin + p })

describe('shouldIntercept', () => {
  it('intercepts a plain same-origin page link', () => {
    expect(run()).toBe(true)
  })

  it.each(['/docs/components/button', '/docs/components/chart/area-chart', '/docs/', '/'])(
    'intercepts page route %s',
    (p) => expect(path(p)).toBe(true),
  )

  it('intercepts a link with a hash', () => {
    expect(path('/docs/components/button#props')).toBe(true)
  })

  it.each([
    '/llms.txt',
    '/registry.json',
    '/docs/getting-started.md',
    '/llms/button.md',
    '/view.v1.json',
    '/blog/feed.xml',
  ])('leaves file link %s to the browser', (p) => expect(path(p)).toBe(false))

  it('ignores dots in non-final segments', () => {
    expect(path('/docs/v1.2/button')).toBe(true)
  })

  it.each(['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const)('skips %s clicks', (k) => {
    expect(run({ [k]: true })).toBe(false)
  })

  it('skips middle and right clicks', () => {
    expect(run({ button: 1 })).toBe(false)
    expect(run({ button: 2 })).toBe(false)
  })

  it('skips already prevented clicks', () => {
    expect(run({ defaultPrevented: true })).toBe(false)
  })

  it('skips other origins', () => {
    expect(run({}, { href: 'https://example.com/docs' })).toBe(false)
  })

  it('skips targets other than _self', () => {
    expect(run({}, { target: '_blank' })).toBe(false)
    expect(run({}, { target: 'other' })).toBe(false)
    expect(run({}, { target: '_self' })).toBe(true)
  })

  it('skips download links', () => {
    expect(run({}, { hasDownload: true })).toBe(false)
  })

  it('skips /demos/', () => {
    expect(path('/demos/pulse')).toBe(false)
  })
})
