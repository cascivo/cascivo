# livo P0a W1: engine spike result

Spike for §3.2 of `docs/proposals/rich-client/PROPOSAL.md`: an own runtime (Engine A) against
Solid's runtime (Engine B), with the same compiled apps and the same tests.

## What was built

|               | Engine A: own runtime                                                                                                                                                 | Engine B: Solid's runtime                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Compiler      | `babel-plugin-jsx-dom-expressions` 0.40.14 with `moduleName` → `src/a/web.ts`                                                                                         | same plugin and options → `solid-js/web` (1.9.20)                                  |
| DOM half      | `dom-expressions` 0.40.15 generic client (`template`, `insert`, `spread`, `delegateEvents`, attribute helpers, reconcile)                                             | Solid's build of the same client                                                   |
| Reactive core | `src/a/core.ts` ("rxcore" alias): owner tree on `@preact/signals-core` (root, effect, memo, `onCleanup`, context, `catchError`, `untrack`, `batch`, keyed `mapArray`) | `solid-js`                                                                         |
| livo facade   | `src/a/livo.ts`: `signal`, `computed`, `effect`, `shared`, `For`, `Show`, `ErrorBoundary`, context, `render`                                                          | `src/b/livo.ts`: same API; `shared` = existing `fromSignal` bridge + write-through |

The apps (`src/apps/*.tsx`) import only `livo`; the build points it at one engine. TodoMVC
(add, toggle, toggle all, edit, destroy, filter, clear), a 10k-row keyed table
(js-framework-benchmark shape), an ownership-semantics app, and the livo half of a React 19
island. `src/engine.test.ts` runs once per engine (Vitest projects `engine-a`, `engine-b`).

## Results

Chromium 1243 headless via Playwright, `pnpm --filter @cascivo/spike-livo-engine bench`, raw
numbers in `bench/results.json`. Timings: median of 10 runs after 3 warm-ups, op plus forced
layout, one container; they are machine-dependent and only good for A-vs-B comparison.

| Measure                                                                                             | Engine A                                                                                                                    | Engine B                                   |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Semantics tests (TodoMVC, table, disposal, context, Show, ErrorBoundary, batch, untrack)            | 5/5 pass                                                                                                                    | 5/5 pass                                   |
| Leak test: mount + run 10k rows + unmount, ×20, heap growth after GC                                | **pass**, +0.05 MB, DOM nodes 20 → 20                                                                                       | **pass**, +0.04 MB, DOM nodes 20 → 20      |
| Leak control (forget `dispose()`, ×5): must fail                                                    | fails as expected, +81 MB, 420k nodes                                                                                       | fails as expected, +74 MB, 420k nodes      |
| Island interop: React 19 (`@preact/signals-react`) ↔ engine, one Preact signal, both ways + unmount | **pass** (one graph, no bridge)                                                                                             | **pass** (`fromSignal` bridge, two graphs) |
| Runtime, full surface, min+gzip (upper bound: `export *` of facade and web module)                  | 9.09 kB                                                                                                                     | 13.12 kB                                   |
| Runtime + router stub + query stub, min+gzip                                                        | **9.41 kB** (budget 15 kB)                                                                                                  | **13.42 kB** (budget 15 kB)                |
| Both bench apps, tree-shaken, min+gzip (runtime + app code)                                         | 6.15 kB                                                                                                                     | 7.61 kB                                    |
| create 10k rows                                                                                     | 168 ms                                                                                                                      | 181 ms                                     |
| update every 10th row (1k label signals, batched)                                                   | 68 ms                                                                                                                       | 70 ms                                      |
| swap rows 1 ↔ 998                                                                                   | 24 ms                                                                                                                       | 20 ms                                      |
| clear 10k rows                                                                                      | 21 ms                                                                                                                       | 24 ms                                      |
| TodoMVC: add 1k, toggle all, clear completed                                                        | 148 ms                                                                                                                      | 124 ms                                     |
| Maintained surface (ours)                                                                           | 289 (core) + 119 (facade) + 4 lines, plus a pinned deep import of `dom-expressions/src/client.js` and its `rxcore` contract | 109 (facade) + 18 (`fromSignal`) lines     |

An earlier run moved timings by up to ±20 % in both directions (create 10k: A 210 / B 168 ms);
there is no consistent winner on speed.

## Decision (fixed §3.2 rule)

1. Leak test passes: A yes, B yes.
2. Island interop works: A yes, B yes.
3. Bundle in budget (runtime + router + query ≤ 15 kB gzip): A 9.4 kB yes, B 13.4 kB yes.
4. Smaller maintained surface: **B**, ~130 lines against ~410 lines plus an unpublished internal
   contract (`rxcore`) with dom-expressions.

**Engine: B, Solid's runtime (`solid-js` 1.9) behind the livo facade, with `fromSignal` for
signals shared with `@cascivo/core` and `@cascivo/elements`.**

## Caveats

- **B's budget headroom is 1.6 kB.** The router and query are stubs (~0.3 kB). If the real
  router + query exceed ~1.6 kB gzip, B fails step 3 and the rule picks A (5.6 kB headroom).
  Re-measure at P0b with the real router and query; this is kill criterion 8.
- **A's one-graph gain needs dedupe, and dedupe did not happen by default.** A caret range
  (`^1.14.4`) resolved `@preact/signals-core` 1.14.5 while `@preact/signals-react` 3.10.1 kept
  1.14.3: two copies, two graphs. The spike pins 1.14.3 exactly. With B this does not matter:
  `fromSignal` subscribes through the public `subscribe` API of whichever copy it gets.
- **B is two graphs.** A write in React reaches Solid through a subscription callback, not in
  the same batch; derived Solid state can lag one notification. No test saw a glitch, but there
  is no cross-graph `batch`.
- **Solid 2.0 is out (2.0.4).** The spike and `packages/solid` use 1.9. Moving to 2.x changes the
  runtime and the bridge; the facade keeps that change out of app code.
- **A is spike quality.** `memo` is a lazy signals-core `computed` with an owner; writes inside it
  (For index signals) go through `untracked`; `ErrorBoundary` latches errors in a plain variable.
  Correct for every test here, but no Suspense, transitions, `Index`, `Switch`, `Portal`, dev
  warnings or hydration. Closing those gaps is the "most of Solid rebuilt" cost §3.2 predicted.
- The leak check uses `Runtime.getHeapUsage` after three forced GCs: pass = growth < 1 MB and
  the DOM node count back to the warm baseline. The control proves it can fail. It runs in the
  bench script, not in `vp test`; the deterministic stand-in in the test suite checks that no row
  computation survives unmount (a module-level signal write after unmount runs nothing).
- The bench uses the Playwright pinned by the repo; when its browser is not downloaded, set
  `LIVO_CHROMIUM` to a Chromium binary (this run: `/opt/pw-browsers/chromium`).

## Files

`src/a/` Engine A, `src/b/` Engine B facade, `src/apps/` shared apps and the router/query stubs,
`src/compile.ts` the one Babel config for both, `src/engine.test.ts` the suite,
`bench/run.ts` sizes, timings and the heap check, `bench/results.json` the numbers above.
