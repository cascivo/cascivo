Proves `@cascivo/react` on Preact 11 (CSR, `preact/compat`): a module-level signal drives a `Button`
and `Badge`, a `Modal` opens, and the production build runs under a strict CSP with Trusted Types.
See [`docs/USING-WITH-PREACT.md`](../../../docs/USING-WITH-PREACT.md).

```sh
pnpm --filter @cascivo/example-preact-11 test       # vitest under the preact/compat alias
pnpm --filter @cascivo/example-preact-11 test:csp   # build + Playwright strict-CSP check
```
