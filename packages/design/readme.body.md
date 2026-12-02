Deterministic UI planning and auditing for AI agents: turn a brief into a page plan, then audit what was
actually rendered. Same input, same output; no model in the loop.

> **Status: skeleton.** The API below is the agreed shape. Every function throws `not implemented` until its
> module lands.

> **Docs offline?** The full cascivo reference ships as an npm package — `npx -y @cascivo/docs`, no website needed.

## Install

```sh
pnpm add @cascivo/design
```

`check` and `see` drive a browser through [Playwright](https://playwright.dev), an optional peer. Install it
only if you use them:

```sh
pnpm add -D playwright
```

## Modules

| Export        | Does                                           | CLI                             |
| ------------- | ---------------------------------------------- | ------------------------------- |
| `check()`     | Audit a rendered page (URL or file)            | `cascivo design check <target>` |
| `see()`       | Reduce a screenshot of a page to a text digest | `cascivo design see <url>`      |
| `plan()`      | Turn a brief into a page plan (`cv` or `view`) | `cascivo design plan "<brief>"` |
| `catalogue()` | List the page archetypes `plan()` chooses from | (none)                          |
| `init()`      | Write a `DESIGN.md` for the project            | `cascivo design init`           |
| `theme()`     | Derive a theme from one seed colour            | `cascivo design theme`          |

```ts
import { plan } from '@cascivo/design'

const page = plan('a pricing page with three tiers', { format: 'cv' })
```
