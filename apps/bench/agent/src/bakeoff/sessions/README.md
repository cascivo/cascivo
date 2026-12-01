# Session-run kit (exploratory)

Separate Claude Code sessions (model `sonnet`) act as builder agents: 4 tasks x 2 arms x 3 attempts = 24 sessions. This replaces the multi-model API bake-off; it is an exploratory check, not the preregistered gate.

Arms: `livo` and `react-tanstack`. The two livo arms are merged because `livo generate` does not exist yet; `baselines/livo/starter/` holds a cascivo React placeholder until the livo MVP's starter replaces it.

**Status (2026-12-01): BLOCKED. Do not run sessions yet; none has run.** `baselines/livo/starter/` is a React + `@cascivo/react` placeholder, so a run now would not measure livo. Replace it with the livo MVP's starter first (pre-registration §0).

## Run one session

1. Fresh clone of the repo, checked out at `claude/livo-p0a`.
2. Render the prompt: `pnpm --filter ./apps/bench/agent sessions:prompt livo master-detail 1` (or from `apps/bench/agent`: `node src/bakeoff/sessions/render-cli.ts <arm> <task> <n>`).
3. Start `claude --model sonnet` (interactive, or `claude -p` with the prompt) in the clone and paste the rendered prompt.
4. The session creates and pushes branch `bakeoff/r1/<arm>/<task>/<n>` and prints a final JSON line with its status.

Templates in `prompts/` are generated: edit `kit.ts`, then `node src/bakeoff/sessions/build-prompts.ts`. The test fails if they drift.

## Record cost

After each session, read `/cost` and add the branch to a JSON map:

```json
{ "bakeoff/r1/livo/master-detail/1": { "cost_usd": 0.31, "tokens": 182000 } }
```

## Grade

`node src/bakeoff/sessions/grade-cli.ts --branches <file|comma list> --costs costs.json --out report`

The grader checkout must be on `claude/livo-p0a` with a clean `tasks-practice/` and `tasks/`; its HEAD SHA is recorded in `report.json` as `baseSha`. A branch that changes anything outside its arm/task starter dir, or adds a symlink there, is reported as tampered and fails. A branch that was never pushed is `fail-build` (cost kept); `infra-error` is reserved for grader faults. Builder code runs with a minimal environment (`PATH`, a temp `HOME`, `PORT`) and `npm install --ignore-scripts`. The decision is `incomplete` unless all 24 attempts (arm x task x 1..3) are present exactly once.

## Limitations

- `backend-notes-api` uses the same bare TypeScript handler (`baselines/lang/ts/`) for both arms. It is stack-neutral by construction, so it cannot separate the arms; treat it as a control.
- Confound: builders inherit the repository's root `CLAUDE.md` and hooks, which are identical for both arms but steer both toward cascivo conventions. The livo starter's own `CLAUDE.md` was removed so each arm has only an `AGENTS.md`.
- Sessions are not isolated from the repository by the harness; the prompt forbids reading graders and the other arm's files, and the grader cannot prove compliance.

## Cost (estimate)

`src/models.ts` caps a session at `ESTIMATED_MAX_SESSION_USD` = $3 for Sonnet. The README pilot note expects about $0.10 to $0.60 per session on the existing tasks. Interactive Claude Code sessions with a real starter and builds likely sit above that pilot figure, so assume $0.10 to $3 per session: 24 sessions come to roughly $2.40 to $14.40 at the pilot rate and up to $72 at the cap. Estimate only; the recorded costs replace it.
