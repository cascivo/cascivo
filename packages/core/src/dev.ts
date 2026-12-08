// Module-scoped so browser-facing source (and adopters' copies of components) needs no
// `@types/node`; it shadows the Node global where that is loaded, with the same shape.
declare const process: { env: { NODE_ENV?: string | undefined } }

/**
 * True unless the build's `NODE_ENV` is `'production'`, and false where `process` does not
 * exist at all (an unbundled browser ES module).
 *
 * The expression is spelled `process.env.NODE_ENV` on purpose: that is the exact text
 * webpack's DefinePlugin, esbuild's `define` and Vite/Rolldown replace with a string literal,
 * after which the minifier folds the condition to `false` and drops every branch behind it,
 * warning strings included. The earlier optional-chained read through the global object was only folded by
 * Vite, so webpack 5 shipped dev warnings to production.
 */
export function isDev(): boolean {
  return typeof process !== 'undefined' && process.env.NODE_ENV !== 'production'
}

/**
 * `console.warn` in development only. Callers still guard message construction with
 * `if (!isDev()) return` when the message is built from a template, so the text itself is
 * dead code in a production bundle and the minifier removes it.
 */
export function devWarn(message: string): void {
  if (typeof process !== 'undefined' && process.env.NODE_ENV !== 'production') console.warn(message)
}
