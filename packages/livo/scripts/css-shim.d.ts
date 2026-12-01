// Stands in for `@cascivo/css` while tsc emits this package's declarations: the real package is
// not on npm and its source lives outside `rootDir`. Only `vite.ts` imports it, and that import
// never reaches a `.d.ts` (the class map is used inside `livo()`, not in its signature).
export const classes: Readonly<Record<string, Readonly<Record<string, string>>>>
