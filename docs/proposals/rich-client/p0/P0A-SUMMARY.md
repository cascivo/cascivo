# livo P0a: summary

P0a is the spike phase of `../PROPOSAL.md` §5. It ran four workstreams. Status on 2026-12-01:
done, except the agent language check (see "What remains"). All numbers are local measurements
from this container; nothing was deployed.

## Results

**W1, engine (`spikes/livo-engine/RESULT.md`).** Two engines ran the same compiled apps and tests:
an own runtime on `@preact/signals-core` (A) and Solid's runtime (B). Both passed the leak test and
the React island test. Both fit the 15 kB budget for runtime + router + query. By the fixed §3.2
rule the smaller maintained surface wins, so **Engine B (Solid's runtime behind the livo facade)
is chosen**. It measures **13.4 kB** gzip, so the headroom is only **about 1.6 kB**. The router and
query are stubs today; if the real ones grow past 1.6 kB, the rule picks Engine A (kill
criterion 8). Speed showed no consistent winner.

**W2, resource room (`spikes/livo-room/RESULT.md`, `crates/cascivo-worker/src/room/`).** **Go** for
Rust Durable Object rooms on `cascivo-worker`. The wasm is **210 KB** gzip, and the first request
after a cold start takes about 55 ms. One writer reaches **116–144 writes/s** per room locally;
the ceiling is one D1 round trip per write. Estimated cost: **about $0.37 per tenant per month**
for a 20-user internal tool, if rooms use WebSocket hibernation (about $5 without it). The 409
conflict form flow passes 12/12 end-to-end checks.

**W3, harness (`apps/bench/agent/src/bakeoff/`).** A bake-off runner, the `react-tanstack`
baseline arm, four practice tasks with hidden acceptance tests, the statistics, and the
pre-registration (`PREREGISTRATION.md`).

**W4, session kit (`apps/bench/agent/src/bakeoff/sessions/`).** Prompts, a grader and a report for
24 Claude Code sessions (4 tasks × 2 arms × 3 attempts, model Sonnet).

## The power finding

The power analysis (`PREREGISTRATION.md` Appendix A, `power-table.json`) showed that the
original strict gate is underpowered. At a 0.10 margin, power stays near 0.6 even with 12 tasks
and 40 attempts per cell. Reaching 80% would need a looser margin and a run of several thousand
dollars. The user therefore replaced the gate with an **exploratory Claude-session check**. Its
decision thresholds were written down before any run (`PREREGISTRATION.md` §0): livo at least
15% cheaper per pass, cheaper in at least 3 of 4 tasks, and a pass rate at most 0.10 below the
baseline's.

## Results r1 (2026-12-01)

The 24-session check ran (`apps/bench/agent/results/bakeoff-r1/`). livo passed 12 of 12 and
react-tanstack 11 of 12. Cost per pass was $0.25 [90% CI $0.24, $0.26] against $0.26
[$0.24, $0.30], a 6.4% saving. livo was cheaper per pass in 2 of 4 tasks. By the pre-stated
thresholds the saving (needs >= 15%) and the task count (needs >= 3 of 4) fail, and the
pass-rate bound holds. **Decision: "livo is not supported"**, which is kill criterion 1. livo
matched the baseline on reliability and cost in this check; it did not show the cost advantage
the proposal depends on. Limits: Claude-only, n = 3 per cell, a shared root `CLAUDE.md`, and
`backend-notes-api` as a stack-neutral control. Details and grading notes:
`PREREGISTRATION.md` "Results r1".

## What remains

1. **Build a minimal livo MVP: done.** The React + `@cascivo/react` placeholder starter, which
   blocked the check, is replaced by the MVP's starter (`@cascivo/livo` 0.1.0, `livo generate`);
   the D1 amendment in `PREREGISTRATION.md` (2026-12-01) records it.
2. **Run the 24-session check: done (r1). Result: not supported** (see "Results r1" above).
3. **Cloudflare deploy and measurement** of production D1 latency from a Durable Object (it sets
   the real write ceiling) and of hibernation billing. This needs the owner's OK first.
4. **Agent language check** (Rust vs TypeScript server, PROPOSAL §5). W2 reports the friction
   points but no agent runs; it is a risk check, not a gate.
5. **Outside reviewer: optional.** The Claude-only check does not need one. Held-out tasks and a
   reviewer come back before P2's claims.
