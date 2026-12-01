/**
 * The `JSX` namespace behind `jsxImportSource: "@cascivo/livo"` (package.json exports map
 * `./jsx-runtime` and `./jsx-dev-runtime` here). It is Solid's: DOM attributes are the native
 * names (`class`, `for`), so `className` and `htmlFor` are type errors, and no React types load.
 * Types only: the JSX is compiled by babel-preset-solid (see `./vite`), never by this entry.
 */
export type { JSX } from 'solid-js'
