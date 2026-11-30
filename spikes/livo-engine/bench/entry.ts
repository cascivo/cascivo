// Browser bench entry: the same compiled apps, exposed to Playwright.
import { createTable } from '../src/apps/table.tsx'
import { createTodo } from '../src/apps/todomvc.tsx'

declare global {
  interface Window {
    livoBench: { createTable: typeof createTable; createTodo: typeof createTodo }
  }
}
window.livoBench = { createTable, createTodo }
