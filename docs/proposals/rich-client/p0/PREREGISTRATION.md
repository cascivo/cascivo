# P0 pre-registration: livo bake-off

Status: DRAFT for approval. Committed before any paid run. Everything under "PROPOSED values" is
a proposal for the user to approve; nothing there is decided. After approval, this file is frozen
by commit hash; any later change is a dated amendment at the bottom, never an edit in place.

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

For each livo arm L in {`livo`, `livo-no-generate`} and each model:

1. **Cost:** the **lower** bound of the 90% CI of the saving is at least 0.15 for **both**
   co-primary measures. (The proposal's "CI upper bound at least 15% cheaper" is read as: even
   the pessimistic end is at least 15% cheaper.)
2. **Non-inferiority:** both the Newcombe–Wilson one-sided 95% lower bound and the task-cluster
   bootstrap lower bound of pass@1_L − pass@1_baseline exceed −M. (Inference is conditional on
   the sealed tasks; attempts within a task are correlated, hence the cluster check.)
3. **Validity:** the gate is not evaluated (`gatePass=false`, reason recorded) if the budget cap
   stopped the run, a task×arm×model cell has more than 10% infra-errors, a registered model, arm
   or cell is missing or short of the registered attempt count, or a record belongs to a task
   outside the sealed list (practice tasks throw).
4. The **gate passes** iff 1 and 2 hold for both L and **every** registered model (an
   intersection-union test: family-wise α ≤ 0.05, no multiplicity correction needed). Anything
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

## 8. PROPOSED values (for the user to approve; not decided)

### 8.1 Finding that needs a decision before approval: the gate as written is underpowered

The Opus review forced the power simulation to use the **real** rule (per model, both livo arms
against a shared baseline per model, all must pass; task as a random effect, between-task sd 0.15;
arm×task interaction sd 0.10; baseline pass@1 0.7, livo equal; true saving 30%; cost CV 0.4).
`power-table.json` (1000 sims, MC standard error ≤ 0.015):

| Rule and design | Attempts per cell | Joint power |
| --- | --- | --- |
| 6 sealed tasks, M = 0.10 | 60 (max searched) | 0.10 (CV 0.4), 0.02 (CV 0.8) |
| 6 sealed tasks, M = 0.15 | 60 | 0.30 (CV 0.4), 0.07 (CV 0.8) |
| 12 tasks, M = 0.15 (indicative, 300 sims) | 30 | about 0.36 |
| 20 tasks, M = 0.15 (indicative, 300 sims) | 15 | non-inferiority 0.70, joint about 0.08 |

No searched row reaches 80%. More attempts do not fix it: the limit is the number of tasks (task
heterogeneity) and six simultaneous tests (3 models × 2 arms) all needing to pass. With the arm×task
interaction at 0 the same cell reaches 0.77, so the result is sensitive to that assumption, which the
pilot will estimate. **If the gate is run as written, a truly equal-or-better livo usually fails.**

Options (all PROPOSED; the code implements the strict rule above, option A is not implemented):

- **A (recommended).** Decide the gate on a **single pooled test per livo arm** with model and task
  as strata (one cost test pair, one non-inferiority test per arm: two tests, not six), and require
  that no model's point estimate is worse than the margin on pass@1 or has a negative saving
  (sign-consistency, reported per model). Needs a code change in `analyze` and a re-simulation.
- **B.** Keep the strict rule, raise tasks to about 20 and widen M to 0.15, and accept about 15
  attempts per cell (about 5,400 attempts per arm ≈ 4x the budget below). Probably unaffordable.
- **C.** Keep the strict rule and the budget as is and accept that the likely outcome is "fail".
  Not recommended: it would stop the project (PROPOSAL §6) on a test designed to fail.

### 8.2 Other PROPOSED values

| Item | Proposal | Why |
| --- | --- | --- |
| Margin M (absolute pass@1) | **0.10** in code today; **0.15** if option A is not chosen | 0.10 is the "not materially worse" reading; the simulation shows it also costs the most power. **User to confirm** |
| Sealed gate tasks | **at least 12** (reviewer writes them) | the 6-task design cannot be powered, §8.1 |
| Attempts per task × arm × model | **15**, re-set after the pilot by `pilotVariance` + `attemptsForPower` (take the pilot's value if higher, cap 30; if still `reached:false` the result is reported as underpowered, not rounded up) | the 10 in PROPOSAL §5 is a floor |
| Models | Sonnet 5.5, Haiku 5.5, **one non-Anthropic** | PROPOSAL §5 |
| Non-Anthropic model | an OpenAI-compatible hosted small coding model (proposed: OpenAI's current small GPT model; alternative: an open-weight coder such as Qwen3-Coder or DeepSeek via OpenRouter) | the provider is OpenAI-compatible and keyed by env (`OPENAI_API_KEY`, `OPENAI_BASE_URL`). **User to name the exact model id and price table** |
| Tuning budget per champion | **10 iterations, $150**, practice tasks only, same for both arms | fills `{{TUNING_ITERATIONS}}`, `{{TUNING_USD}}` in both champion files |
| P0a spend (pilot + language check + tuning) | about **$450**, hard cap **$600** | pilot 90 attempts ≈ $75, language check 90 ≈ $75, tuning $300 |
| P0b gate run | 3 arms × 12 tasks × 3 models × 15 = 1,620 attempts ≈ **$1,500** | assumed mean per attempt: Sonnet $1.5, Haiku $0.4, other $0.5; replaced by pilot numbers |
| P0 hard cap (all runs) | **$2,500** | about 1.4x the estimate; over means stop (§6) |

### Outside reviewer brief (PROPOSED)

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

(none)
