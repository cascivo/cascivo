import { signal } from '@cascivo/core'

function normPath(p: string) {
  return p.replace(/\/+$/, '') || '/'
}

export const currentPath = signal(
  typeof window !== 'undefined' ? normPath(window.location.pathname) : '/',
)

export function navigate(href: string) {
  const target = normPath(new URL(href, location.origin).pathname)
  if (target === currentPath.value) return
  history.pushState(null, '', href)
  if ('startViewTransition' in document) {
    ;(
      document as Document & { startViewTransition: (cb: () => void) => unknown }
    ).startViewTransition(() => {
      currentPath.value = target
    })
  } else {
    currentPath.value = target
  }
}

/** Like `navigate`, but replaces the history entry: for a URL that has moved. */
export function redirect(href: string) {
  history.replaceState(null, '', href)
  currentPath.value = normPath(new URL(href, location.origin).pathname)
}

/**
 * Scroll to an in-page anchor, tolerating lazy-rendered routes: the target may
 * not exist on the first frame (the destination page is a lazy chunk), so retry
 * across a few animation frames before giving up.
 */
export function scrollToHash(hash: string, attempts = 20) {
  if (!hash || hash === '#') return
  let el: Element | null = null
  try {
    el = document.querySelector(hash)
  } catch {
    return
  }
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' })
    return
  }
  if (attempts > 0) {
    requestAnimationFrame(() => scrollToHash(hash, attempts - 1))
  }
}

interface ClickInfo {
  button: number
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  defaultPrevented: boolean
}

interface AnchorInfo {
  href: string
  target: string
  hasDownload: boolean
}

/**
 * Whether the SPA router should take over a link click. Anything the browser
 * handles natively (new tab, download, a static file such as /llms.txt or
 * /registry.json that has no client route) must be left alone, or it renders
 * "Page not found".
 */
export function shouldIntercept(e: ClickInfo, a: AnchorInfo, origin: string): boolean {
  if (e.defaultPrevented || e.button !== 0) return false
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false
  if (a.target && a.target !== '_self') return false
  if (a.hasDownload) return false
  let url: URL
  try {
    url = new URL(a.href)
  } catch {
    return false
  }
  if (url.origin !== origin) return false
  if (url.pathname.startsWith('/demos/')) return false
  const last = url.pathname.split('/').pop() ?? ''
  if (/\.[a-z0-9]+$/i.test(last)) return false
  return true
}

export function initRouter() {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest('a')
    if (!a?.href) return
    if (
      !shouldIntercept(
        e,
        { href: a.href, target: a.target, hasDownload: a.hasAttribute('download') },
        location.origin,
      )
    )
      return
    const url = new URL(a.href)
    e.preventDefault()
    if (url.hash) {
      if (normPath(url.pathname) === currentPath.value) {
        history.pushState(null, '', url.pathname + url.hash)
      } else {
        navigate(url.pathname + url.hash)
      }
      scrollToHash(url.hash)
      return
    }
    navigate(url.pathname)
  })

  window.addEventListener('popstate', () => {
    currentPath.value = normPath(location.pathname)
  })
}
