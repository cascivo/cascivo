# @cascivo/bench-runtime

Runtime cost of the heavy components: mount time, interaction latency and DOM size, measured
against a **production** Vite build of a small React app. The app compiles `@cascivo/react`,
`@cascivo/charts`, `@cascivo/core`, `@cascivo/i18n` and `@cascivo/icons` from source (aliases in
`vite.config.ts`), so a source edit changes the numbers without building any package.

## What it measures

| Scenario (`?scenario=`) | Setup                                                           | Measures                                                                              |
| ----------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `table-1k`, `table-10k` | `DataTable`, multi selection, no `pagination`, no `virtualized` | mount, sort (click the Name header), select-all (header checkbox), select-one (row 3) |
| `combobox-5k`           | searchable `Combobox`, 5,000 options, closed                    | mount (+ DOM nodes while closed); after opening: type `1`, ArrowDown                  |
| `command-menu-5k`       | `CommandMenu` open, one group of 5,000 items                    | mount; with the input focused: type `1`, ArrowDown                                    |
| `line-10k`, `line-150k` | `LineChart`, one series, 1200×300                               | mount, DOM nodes; a render error is recorded as `throws`                              |

- **Mount**: from `root.render()` to the second `requestAnimationFrame` after it (data is built
  before the timer starts).
- **Interaction**: trusted Playwright input (`page.click`, `keyboard.press`). The value is the
  longest Event Timing entry (`PerformanceObserver` type `event`, `durationThreshold: 16`) of the
  interaction. With no entry ≥16ms it falls back to input `timeStamp` → rAF + `setTimeout(0)`
  after the last input event (marked `*` in the table). Event Timing durations are rounded to 8ms.
- **DOM nodes**: `document.querySelectorAll('*').length` after the mount or interaction.
- Every sample loads a fresh page; 3 samples per measurement; the table reports the median.

## Run

```sh
pnpm --filter @cascivo/bench-runtime bench baseline   # label defaults to "current"
pnpm --filter @cascivo/bench-runtime bench after --no-build   # reuse dist/
```

It builds the app (unless `--no-build`), serves `vp preview` on port 4196 (strict), runs every
scenario in headless Chromium, prints a markdown table and writes `results/<label>.json`.
If the catalog Playwright cannot find its own browser build, it falls back to
`$PLAYWRIGHT_BROWSERS_PATH/chromium_headless_shell` (or `BENCH_CHROMIUM=/path/to/chrome`); it
never downloads one. `pnpm --filter @cascivo/bench-runtime test` only unit-tests the stats helpers.

## Baseline (before WS8)

Commit `2127a8ef`, 2026-12-08. 4-core container (Intel Xeon 2.30GHz), headless Chromium
158.0.8127.88 (Playwright 1.61), viewport 1280×800, no CPU throttling, Node 22.23.
Raw samples: `results/baseline.json`.

| Scenario        | Measure    | Median (ms) | DOM nodes | Runs (ms)                                                                 |
| --------------- | ---------- | ----------: | --------: | ------------------------------------------------------------------------- |
| table-1k        | mount      |         139 |      9036 | 150, 139, 105                                                             |
| table-1k        | sort       |         152 |      9036 | 144, 152, 152                                                             |
| table-1k        | select-all |         240 |      9036 | 240, 224, 312                                                             |
| table-1k        | select-one |          64 |      9036 | 56, 64, 64                                                                |
| table-10k       | mount      |         218 |     90036 | 218, 308, 209                                                             |
| table-10k       | sort       |        1952 |     90036 | 2000, 1864, 1952                                                          |
| table-10k       | select-all |        2208 |     90036 | 2208, 2368, 2112                                                          |
| table-10k       | select-one |         440 |     90036 | 440, 416, 448                                                             |
| combobox-5k     | mount      |         140 |     20017 | 147, 121, 140                                                             |
| combobox-5k     | type       |         168 |     12197 | 168, 152, 168                                                             |
| combobox-5k     | arrow-down |          56 |     20017 | 56, 56, 56                                                                |
| command-menu-5k | mount      |          53 |     15029 | 56, 47, 53                                                                |
| command-menu-5k | type       |         136 |      8366 | 136, 192, 120                                                             |
| command-menu-5k | arrow-down |          56 |     15029 | 56, 56, 56                                                                |
| line-10k        | mount      |         250 |     30066 | 250, 224, 294                                                             |
| line-150k       | mount      |      throws |         — | RangeError: Maximum call stack size exceeded (spread into `Math.min/max`) |

Run-to-run spread on a shared container is roughly ±20%; compare medians from the same machine.

## After WS8

Same machine and session for both columns: "before" is `af580136` (the WS8 branch point, raw
samples `results/baseline-same-session.json`), "after" is the WS8 branch
(`results/after.json`). Medians of 3 runs.

| Scenario        | Measure    | Before (ms) | After (ms) | Nodes before → after | Change                                       |
| --------------- | ---------- | ----------: | ---------: | -------------------- | -------------------------------------------- |
| table-1k        | select-all |         224 |        104 | 9036 → 9036          | P2: no checkbox transition in body rows      |
| table-10k       | select-all |        2208 |        848 | 90036 → 90036        | P2; target ≤ 1.3s met                        |
| table-10k       | sort       |        2024 |       1880 | 90036 → 90036        | P1: unchanged by design, now dev-warns       |
| table-10k       | select-one |         448 |        392 | 90036 → 90036        | P1: unchanged by design, now dev-warns       |
| combobox-5k     | mount      |         138 |         20 | 20017 → 17           | P5: options render only while open           |
| combobox-5k     | type       |         168 |        128 | 12197 → 12197        |                                              |
| combobox-5k     | arrow-down |          64 |         32 | 20017 → 20017        |                                              |
| command-menu-5k | type       |         208 |        136 | 8366 → 8366          |                                              |
| command-menu-5k | arrow-down |          80 |         64 | 15029 → 15029        | P6: empty query, so re-rendering dominates   |
| line-10k        | mount      |         253 |        223 | 30066 → 30066        | scenario does not set `decimate`             |
| line-150k       | mount      |      throws |       3687 | — → 450056           | P8: single-pass `extent()`, no more overflow |

The plain 10k DataTable stays slow on sort and select-one: every row is in the DOM, and the
fix is `pagination` or `virtualized`, which the table now recommends with a dev warning above
1000 rows.

`bench/webpack-dist.test.ts` (part of `test`) bundles the built `@cascivo/react` dist with
webpack 5 in production and development and checks the dev-warning strings are dropped and
kept respectively (O2). It needs the workspace built first.
