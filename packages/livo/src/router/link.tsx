import { splitProps } from 'solid-js'
import type { JSX } from 'solid-js'
import { hrefFor, isExternal, navigate } from './history.ts'

export function Link(
  props: Omit<JSX.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
    to: string
    replace?: boolean
  },
): JSX.Element {
  const [own, rest] = splitProps(props, ['to', 'replace', 'onClick'])
  const onClick: JSX.EventHandler<HTMLAnchorElement, MouseEvent> = (e) => {
    const user = own.onClick
    // Solid's `onClick={[fn, data]}` form.
    if (typeof user === 'function') user(e)
    else if (user) user[0](user[1], e)
    const a = e.currentTarget
    // Anything the browser handles better stays native: new tab, download, other target.
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      (a.target !== '' && a.target !== '_self') ||
      a.hasAttribute('download') ||
      isExternal(own.to)
    )
      return
    e.preventDefault()
    navigate(own.to, own.replace === undefined ? {} : { replace: own.replace })
  }
  return <a {...rest} href={hrefFor(own.to)} onClick={onClick} />
}
