import type { JSX } from '../jsx.d.ts'

/** Native element props minus `children`, which each component types itself. */
export type Html<T extends keyof JSX.IntrinsicElements> = Omit<JSX.IntrinsicElements[T], 'children'>

/** An element event with a typed `currentTarget`. */
export type Ev<E extends Element, T extends Event = Event> = T & {
  currentTarget: E
  target: Element
}

/**
 * Joins the `aria-describedby` a spread brought (`form.field(x).input`) with the ids of the
 * error/description nodes this component renders, so neither source hides the other.
 */
export function describedBy(
  passed: string | undefined,
  id: string,
  error: string | undefined,
  description: unknown,
): string | undefined {
  const ids = new Set(passed ? passed.split(/\s+/).filter(Boolean) : [])
  if (error) ids.add(`${id}-error`)
  else if (description) ids.add(`${id}-hint`)
  return ids.size ? [...ids].join(' ') : undefined
}

/** `aria-invalid` is on when either the form (spread) or this component's `error` says so. */
export function invalid(passed: unknown, error: string | undefined): true | undefined {
  return error || passed === true || passed === 'true' ? true : undefined
}
