# P0 pre-registration: livo bake-off

Status: **P0b gate replaced by an exploratory check, decided by user 2026-12-01.** The
multi-model API bake-off (the strict gate in §§1-7 below; the old §8 is Appendix A) is dropped; those sections are kept as
history and for the language check (§5.5) only. The new check is §0, and its decision thresholds
are fixed here **before any session runs**. After the first session starts, §0 changes only as a
dated amendment at the bottom.

**Run status (2026-12-01): r1 ran and is graded; the result is "not supported" (see "Results r1" at the bottom).**
The history below is kept as written before the run.

**Earlier run status (2026-12-01): ready; the run is about to start. No builder session has run yet.**
The run was blocked while the `livo` starter (`apps/bench/agent/baselines/livo/starter/`) was a
React + `@cascivo/react` placeholder. The user decided to build a minimal livo MVP first; it
exists, its starter replaced the placeholder, and the D1 amendment (bottom, 2026-12-01) records
the change. The thresholds below do not change.

## 0. P0b check: exploratory, Claude Code sessions (decided by user 2026-12-01)

User's words: "skip it with different models, just make a check here within claude code, you can
use separate claude sessions for isolation". No API keys, no paid API runs, one model (Sonnet).

**Design.** 4 tasks (`master-detail`, `optimistic-edit`, `multi-step-form`, `backend-notes-api`,
the practice tasks) x 2 arms x 3 attempts = 24 builder sessions, each a separate Claude Code
session on a fresh checkout, model `sonnet`. Arms: `livo` and `react-tanstack`. The two livo arms
(with and without `generate`) are merged into one, because `livo generate` does not exist yet; the
`livo` arm starts from `apps/bench/agent/baselines/livo/starter/`, so H3 (no-generate) is not
tested. That starter was a cascivo React placeholder; the D1 amendment (bottom) replaced it
with the livo MVP's starter before the first session. The prompts are identical except for the stack
grounding. The `backend-notes-api` task is stack-neutral by construction (both arms start from
`baselines/lang/ts/`), so it dilutes the arm difference. Kit: `apps/bench/agent/src/bakeoff/sessions/`
(`README.md` there is the operator guide). Branches: `bakeoff/r1/<arm>/<task>/<n>`.

**Scoring.** The grader fetches each branch and runs the hidden acceptance test from
`claude/livo-p0a`, never from the builder branch (build, type check and EVAL must pass). Cost and
tokens per session come from a `{branch: {cost_usd, tokens}}` map the operator records.

**Reported per arm, with bootstrap 90% CI (10,000 resamples, seed 20260101) and a per-task
breakdown:** pass rate, median cost per passing app, cost per pass (total spend of all attempts /
passes). Every report is labelled **EXPLORATORY: Claude-only, small n**.

**Decision thresholds (fixed before any run).** The check reads "livo is supported" iff all hold:

1. livo is at least **15% cheaper per pass** on the point estimate
   (1 - livo / react-tanstack >= 0.15);
2. livo is cheaper per pass in **at least 3 of the 4 tasks** (a task where livo has no pass
   counts against it);
3. livo's pass rate is **no more than 0.10 below** react-tanstack's.

Otherwise "not supported". The pass-rate bound is coarse: with 12 attempts per arm, one pass fewer
(-0.083) is allowed and two fewer (-0.167) is not, so it means "at most one fewer pass", not a
measured margin. The result is "incomplete" unless all 24 sessions are graded. Shared confound:
builders inherit the repository's root `CLAUDE.md` and hooks in both arms. The CIs are reported but do not decide: with 3 attempts per cell they
are wide, and this is a direction check, not a significance test. Kill criterion 1 (PROPOSAL §6)
reads this result; "supported" is not evidence at the strength of the old gate, and a later
check on held-out tasks and more models is still needed before P2's claims.

**Estimated cost:** $0.10 to $3 per session, about $2.40 to $14.40 for 24 sessions at the pilot
rate (upper bound $72), an estimate until the first sessions are measured.

## Superseded: the original strict gate

Source rules: `../PROPOSAL.md` §5 (P0 rules) and §7. Code: `apps/bench/agent/src/bakeoff/`.

## 1. Hypotheses

- **H1 (cost).** On internal-tool apps, an agent using livo builds a passing app for at least 15%
  less median cost than with the baseline arm.
- **H2 (correctness).** livo's pass@1 is not worse than the baseline's by more than the margin M.
- **H3 (no generate).** H1 and H2 also hold for the livo arm without `generate` (the win is not
  only codegen, PROPOSAL §2 caveat).
- **H4 (language, risk check).** An agent does not do more than 10% worse on a Rust backend task
  than on the same task in TypeScript.

The gate (PROPOSAL §5) passes only if H1 and H2 hold for **both** livo arms under the rule in §5.
H4 is reported either way and is not a gate.

## 2. Arms

| Arm | Definition |
| --- | --- |
| `react-tanstack` (baseline) | React 19, TanStack Router and Query, react-hook-form, zod, shadcn-style components, a CRUD scaffolder (`baselines/react-tanstack/scripts/scaffold-crud.mjs`), grounding by Context7 plus TanStack `llms.txt`, a tuned "champion" prompt |
| `livo` | livo with `generate` and its MCP tools and `AGENTS.md`, plus its own champion prompt |
| `livo-no-generate` | the same without `generate` |
| `lang-rust`, `lang-ts` | the language check only: one backend task, Rust or TypeScript server |

Equal treatment, enforced by tests (`baseline.test.ts`): grounding context budget of the baseline
within ±10% of livo's (`AGENTS.md` plus MCP tool descriptions; measured today: cascivo 1799
tokens, baseline 1784); read-only tools only; same file tools, no Bash; same prompt-tuning budget
for both champions (`champion-prompt.md` headers, §7). Same models, same attempt count, same
tasks, same timeout per attempt.

## 3. Tasks

- P0a practice (public, for harness validation and the pilot): `master-detail`,
  `optimistic-edit`, `multi-step-form` (`tasks-practice/`), plus the language task
  `backend-notes-api`.
- P0b gate tasks: held-out, written and sealed by the outside reviewer before P0b starts
  (§7 brief). Practice tasks never count toward the gate.
- Hidden acceptance checks run against the built app; an attempt passes only if build, type
  check and the hidden check all pass (same scoring as the published eval, README "Scoring").
  An `infra-error` counts as a fail for pass@1 and is excluded from cost; more than 10% infra
  errors in a cell invalidates the run (rerun the cell, not cherry-pick).

## 4. Metrics

- **Co-primary cost (both required):**
  (a) task-weighted: per task, the median `costUsd` over passing attempts; arms compared by the
  geometric mean over tasks of the per-task ratio; (b) cost per pass: total spend of **all**
  attempts divided by passes (failed spend counts). A task where an arm has no pass counts as
  saving −∞ for (a) and is reported. Reason: a pooled median over passes lets an arm look cheap by
  failing the expensive tasks; (b) closes that gap.
- Percentile bootstrap 90% CI (10,000 resamples), stratified by task, arms resampled
  independently. Saving = 1 − livo / baseline. A baseline zero-pass resample is dropped, a
  treatment zero-pass resample counts as −∞; more than 1% dropped fails the cost test.
- **Primary correctness:** pass@1 = passes / attempts; infra-errors count as fails.
  Infra-error **cost** counts as 0 (the harness's fault, not the arm's).
- **Secondary:** React-habit errors per task, axe violations, time.
- Costs are as billed by the provider price table recorded in the run file; each model is
  analysed on its own, never pooled across providers.

## 5. Decision rules

Fixed parameters (`PREREG_PARAMS`, `src/bakeoff/prereg.ts`; the CLI cannot override them, an
`--exploratory` run can never set `gatePass`): iters 10,000, margin M, saving threshold 0.15,
level 0.90, alpha 0.05, seed 20260101, max dropped share 0.01, infra limit 0.10.

For each livo arm L in {`livo`, `livo-no-generate`} (option A: one pooled test per arm, decided by
the user 2026-12-01), pooling the registered models and tasks as strata:

1. **Cost (pooled):** the **lower** bound of the 90% CI of the saving is at least 0.15 for **both**
   co-primary measures. Task-weighted: geometric mean over model×task strata of the per-stratum
   median passing-cost ratio (scale-free, so models with different prices pool). Cost per pass:
   per-model total spend over passes, geometric mean across models. A stratum with no pass is
   saving −∞ and fails. (The proposal's "CI upper bound at least 15% cheaper" is read as: even
   the pessimistic end is at least 15% cheaper.)
2. **Non-inferiority (pooled):** two bootstraps, model-stratified (tasks resampled within each
   model) and joint (same tasks for every model); both one-sided 5% lower bounds of
   pass@1_L − pass@1_baseline must exceed −M. Inference is conditional on the sealed tasks.
2b. **Sign consistency (per model, required):** for every registered model the observed pass@1
   difference is at least −M and both observed savings are above 0. Per-model CIs are reported
   for information only.
3. **Validity:** the gate is not evaluated (`gatePass=false`, reason recorded) if the budget cap
   stopped the run, a task×arm×model cell has more than 10% infra-errors, a registered model, arm
   or cell is missing or short of the registered attempt count, or a record belongs to a task
   outside the sealed list (practice tasks throw).
4. The **gate passes** iff 1, 2 and 2b hold for both L (an intersection-union over 2 arms:
   no multiplicity correction needed; simulated false-pass rate 0.3–1.0% when livo is worse by
   exactly M). Anything
   else is **fail** for kill criterion 1; there is no "mixed" outcome. What a partial result
   means is a user decision made **after** it is reported and recorded as an amendment, never a
   rescue of the gate.
5. **Language check:** Rust fails iff cost per pass ratio `lang-rust` / `lang-ts` is above 1.10,
   or pass@1_rust is below 0.90 × pass@1_ts. Decided on point estimates pooled over models;
   bootstrap CIs are reported. If pass@1_ts is 0 the check is inconclusive and does not trigger
   the fallback. It is untested for significance, so it can fail by noise.

## 6. Stopping rules and conduct

- Attempt count per cell is fixed in advance (§7). No interim peeking at the gate metrics; no
  optional stopping. The only interim reads are infra-error rates and spend.
- **Hard budget stop:** the harness stops new attempts at the cap (`--max-usd`, no default). A
  run that stops early is reported as incomplete and the gate is **not** evaluated on it.
- **Time box:** P0a 4 weeks, P0 about 12 weeks (PROPOSAL §5). Over time or over budget means
  stop (PROPOSAL §6 kill criteria 2).
- The champion prompts are frozen at the same moment, before the first gate attempt. Task prompts
  and hidden checks never change after sealing; a changed task gets a new id.
- Failed runs are never dropped. A harness bug found after a run is fixed and the **whole**
  affected cell is rerun, with the bug reported in an amendment.
- Any deviation from this document is listed in the report.

## 7. Analysis code path

1. `pnpm --filter bench-agent bakeoff run …` (needs `--max-usd`, `--scorer`) writes a run file;
   `bakeoff dry --out f.json --seed n` produces a deterministic synthetic run for CI.
2. `bakeoff analyze --in run.json` calls `analyze()` (`src/bakeoff/analyze.ts`) → `savingCI`,
   `nonInferiority`, `languageCheck` (`src/bakeoff/stats.ts`) → writes the `bakeoff` section of
   `apps/site/public/evals.json` (optional key; schema stays version 1).
3. `bakeoff power …` and `src/bakeoff/power-table.ts` (→ `p0/power-table.json`) do the power
   estimates; `pilotVariance()` re-estimates pass rate and cost CV from the P0a pilot.
4. The raw run file is committed with the result. Stats code and seed are those at the
   pre-registration commit unless amended.

## Appendix A. Why the strict gate was dropped (power analysis, formerly §8)

The strict gate (pooled tests, three models, 12 sealed tasks) could not be adequately powered
at an affordable size. The simulations below show 80% power only at margin 0.15 with 12 tasks and
about 36 attempts per cell (about $3,600 to $4,500), and about 0.6 at the margin 0.10 even at 40
attempts; more tasks (option D) did not fix it. The user decided on 2026-12-01 to replace it with
the cheap exploratory check in §0 rather than pay for or relax the strict gate. What §0 gives up:
significance, a non-Anthropic model, held-out tasks and the no-generate arm. The tables are kept
unchanged (`power-table.json`, key `optionD`).

### A. Original §8 (PROPOSED values, never approved)

#### A.1 Power under the implemented rule (option A, pooled)

Simulated on the real rule: pooled tests per arm, sign consistency, validity; baseline pass@1 0.7,
livo equal, saving 0.30, between-task sd 0.15, arm×task interaction sd 0.10, 3 models, 1000 sims
and 1000 bootstrap iterations for confirmed rows (`power-table.json`, SE ≤ 0.016). Power at the
search cap of 40 attempts per cell:

| Margin | Cost CV | 6 tasks | 12 tasks |
| --- | --- | --- | --- |
| 0.10 | 0.4 | 0.39 | 0.59 |
| 0.10 | 0.8 | 0.30 | 0.56 |
| 0.15 | 0.4 | 0.63 | **80% at 36 per cell** |
| 0.15 | 0.8 | 0.50 | 0.78 |

Only 2 of 52 rows reach 80%. **At M = 0.10 the gate is not adequately powered with 12 tasks even at
40 attempts per cell (power 0.56–0.59); it is decidable at M = 0.15 with 12 tasks and about 36–40
attempts per cell.** The binding limit is task count and the arm×task interaction, not attempts.
A false pass (livo worse by exactly M) occurs 0.3–1.0% of the time, so the rule errs on the
side of failing. The pilot re-estimates the interaction (if it is near 0 the power is much higher).
Reporting rule: a gate result on a design with simulated power below 80% is reported as
"underpowered", with the power figure.

**Option D (more tasks, fewer attempts)**, margin 0.10, same assumptions, joint gate power
(`power-table.json` key `optionD`, 1000 sims; the cost estimate is the gate run at $0.8 per attempt):

| Tasks | Attempts per cell | Cost CV 0.4 | Cost CV 0.8 | Gate run cost |
| --- | --- | --- | --- | --- |
| 12 (reference) | 40 | 0.59 | 0.56 | about $3,500 |
| 18 | 10 / 15 / 20 / 27 | 0.00 / 0.11 / 0.37 / 0.59 | 0.00 / 0.10 / 0.36 / 0.60 | $1.0k / $1.6k / $2.1k / $3.5k |
| 24 | 10 / 15 / 20 / 27 | 0.00 / 0.07 / 0.34 / 0.62 | 0.00 / 0.06 / 0.32 / 0.64 | $1.7k / $2.6k / $3.5k / $4.7k |

At about the same number of attempts, more tasks does **not** help: 18×27 and 24×20 are no better than 12×40 (about 0.6 and 0.3). Task count helps the
non-inferiority part (18 tasks 0.72, 24 tasks 0.81 at 27 per cell) but the cost tests and the per-model sign check
still hold the joint power near 0.6. Option D is therefore not a way to reach 80% at margin 0.10; the margin
(0.15) is. Not pinned.

#### A.2 Other PROPOSED values

| Item | Proposal | Why |
| --- | --- | --- |
| Margin M (absolute pass@1) | **0.10** in code today; **0.15** for an adequately powered gate (A.1) | 0.10 is the "not materially worse" reading but leaves the gate at about 0.6 power |
| Sealed gate tasks | **at least 12** (reviewer writes them) | the 6-task design cannot be powered, A.1 |
| Attempts per task × arm × model | **36** at M = 0.15 with 12 tasks (**15** is not enough), re-set after the pilot by `pilotVariance` + `attemptsForPower` (cap 40; if `reached:false` the result is reported as underpowered, not rounded up) | the 10 in PROPOSAL §5 is a floor |
| Models | Sonnet 5.5, Haiku 5.5, **one non-Anthropic** | PROPOSAL §5 |
| Non-Anthropic model | an OpenAI-compatible hosted small coding model (proposed: OpenAI's current small GPT model; alternative: an open-weight coder such as Qwen3-Coder or DeepSeek via OpenRouter) | the provider is OpenAI-compatible and keyed by env (`OPENAI_API_KEY`, `OPENAI_BASE_URL`). **User to name the exact model id and price table** |
| Tuning budget per champion | **10 iterations, $150**, practice tasks only, same for both arms | fills `{{TUNING_ITERATIONS}}`, `{{TUNING_USD}}` in both champion files |
| P0a spend (pilot + language check + tuning) | about **$450**, hard cap **$600** | pilot 90 attempts ≈ $75, language check 90 ≈ $75, tuning $300 |
| P0b gate run | 3 arms × 12 tasks × 3 models × 36 = 3,888 attempts ≈ **$3,600** (15/cell: 1,620 ≈ $1,500) | assumed mean per attempt: Sonnet $1.5, Haiku $0.4, other $0.5; replaced by pilot numbers |
| P0 hard cap (all runs) | **$2,500** at 15/cell; **about $4,500** at 36/cell | over means stop (§6). The cheaper design (15/cell) is underpowered; **user to decide** |

### Outside reviewer brief (PROPOSED; superseded: the sealed held-out tasks are no longer part of P0b)

The reviewer is not on the livo or cascivo team and has no stake in the result. Before P0b starts
they:

1. Write **at least 12 held-out tasks** for internal-tool apps in the style of the practice tasks: arm-neutral
   prompt (no framework named), a stated data/API contract, and a hidden Playwright check using
   only role, label and text locators. Mix: at least one master-detail, one optimistic edit with
   rollback, one multi-step form, one table with filters and URL state, one live-updating view,
   one permissions-dependent screen; the rest at their discretion.
2. Write a **reference solution in each stack** (React/TanStack and plain TypeScript is enough) to
   show that every check can pass, and a broken variant to show it can fail.
3. **Seal:** commit the tasks, checks and the SHA-256 of the archive to a place the livo team
   cannot read (reviewer-held repo or escrow); the team gets the hash only. The archive is
   revealed to the harness at the P0b gate run. Nothing in it may be changed after sealing.
4. Review this pre-registration, in particular §5 and the equal-treatment items in §2, and list any
   objection in writing before the first paid run.

## Amendments

- 2026-12-01: P0b gate replaced by the exploratory session check (§0); §8 moved to Appendix A.
- 2026-12-01: run blocked until a livo MVP existed; the React `livo` starter was a placeholder
  for the MVP starter. No session had run, so §0's thresholds stand as written. Lifted by the D1
  amendment below.
- 2026-12-01: D1 (docs/proposals/rich-client/mvp/PLAN.md §0). The `livo` arm is the MVP starter
  (`apps/bench/agent/baselines/livo/starter/`, `@cascivo/livo` 0.1.0 vendored as a tarball) with
  `livo generate` (`npm run generate`), replacing the cascivo-scaffold stand-in in §0. The two
  livo arms stay merged; H3 (livo without `generate`) is still untested. Grounding: the livo
  starter's `AGENTS.md`, equal length to the baseline's (±10%, chars/4). Fixes from the W5 dry
  run, made before the first session: the starter `generate` script passes the `generate`
  subcommand and the right manifest path; `form()` re-validates a touched field on input; ui
  `Input`/`Textarea`/`Checkbox`/`Select` show the error of a spread `form.field(x).input`
  (Checkbox also `description`); the starter imports `@cascivo/livo/ui.css`; `/` is a
  placeholder that `AGENTS.md` says to replace with the task's main page; generated forms show
  non-422 save failures instead of reporting them submitted; `form()` sets `submitted` only
  after a successful save; `ui.css` overlays the native checkbox on its control so automation
  can check it. Made before any session.

## Results r1 (2026-12-01)

All 24 sessions ran and were graded against base `e5d6985b` (`apps/bench/agent/results/bakeoff-r1/`).
No attempt was tampered and none was an infra error in the recorded run. Costs are the whole
session cost per builder, measured by the orchestrator.

| Arm | Passes | Pass rate [90% CI] | Median cost per passing app [90% CI] | Cost per pass [90% CI] |
| --- | --- | --- | --- | --- |
| livo | 12 / 12 | 100% [100%, 100%] | $0.24 [$0.22, $0.25] | $0.25 [$0.24, $0.26] |
| react-tanstack | 11 / 12 | 92% [83%, 100%] | $0.25 [$0.22, $0.25] | $0.26 [$0.24, $0.30] |

Cost per pass by task (livo vs react-tanstack): master-detail $0.22 vs $0.34 (react-tanstack 2/3),
optimistic-edit $0.19 vs $0.24, multi-step-form $0.33 vs $0.28, backend-notes-api $0.26 vs $0.22.

The §0 thresholds, applied literally:

1. Cost-per-pass saving >= 15%: **6.4%. Fails.**
2. livo cheaper per pass in >= 3 of 4 tasks: **2 of 4** (master-detail, optimistic-edit). **Fails.**
3. livo pass rate no more than 0.10 below react-tanstack's: **+0.083** (one more pass). **Holds.**

**Decision: "livo is not supported."** This is kill criterion 1 (PROPOSAL §6). The run found
parity, not the advantage the check asked for: livo was as reliable as the baseline (one extra
pass out of 12) and about as cheap. Its cost per pass was lower on two UI tasks and higher on the
multi-step form, and the CIs of every cost metric overlap. Without the control task, the UI-only
saving is 12.8% ($0.244 vs $0.280 per pass). That figure is descriptive and was not pre-stated,
and it is still below 15%. Nothing here shows that livo is worse for agents. It also does not
show the cost advantage that the proposal needs to justify a new framework.

Limits: Claude-only (Sonnet builders), n = 3 per cell, so one attempt moves a task's cost per pass
by a third. Both arms inherited the repository's root `CLAUDE.md` and hooks. `backend-notes-api`
is stack-neutral by construction (the same TS handler in both arms), so it is a control and
cannot separate the arms. These are practice tasks with no held-out set.

Grading conduct: two earlier grading passes in this session were invalid, and both came from
grader faults. In the first, `defaultRepo()` (`grade-run.ts`) resolved one directory too high, so
no EVAL was found and every attempt failed. In the second, the grader checkout lacked workspace
dependencies (`pnpm install`), so `evaluate.ts` could not import `@axe-core/playwright` and every
UI attempt read `fail-build`. The recorded run used `--repo` and an installed workspace. The path
bug is fixed with a regression test. Still open: the scorer maps a throw from `scoreAttempt` to
`fail-build`, so a grader fault can look like a builder failure. No builder branch was edited.
