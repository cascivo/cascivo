# `@cascivo/design` eval

Does the `cascivo-design` flow give a better page than a design-quality prompt alone? Results and
their limits: [`docs/design-eval.md`](../../../docs/design-eval.md).

- `briefs.json`: six fixed briefs.
- `prompts/arm-a.md`: arm A, a frontend-design style prompt, no tools. `prompts/arm-a-fix.md`: the
  findings handed back to arm A when its page has errors.
- `prompts/arm-b.md`: arm B, the [`cascivo-design`](../../../skills/cascivo-design/SKILL.md) skill.
- `prompts/judge.md`: the rubric for the blind pairwise look judgment.
- `run.ts`: the deterministic half (kit, prompts, checks, screenshots, tables). `run.test.ts`: its
  unit tests.
- `results/`: the scored rows of each recorded run.

## Run it

The pages are written by model subagents, so a run needs an agent session (Claude Code or any
agent that can start subagents). The script does everything else. A cell is `<brief>-<run>`.

```sh
pnpm build
export CASCIVO_CHROMIUM=/path/to/chrome        # only if Playwright's Chromium is not installed
OUT=/tmp/design-eval

node scripts/design/eval/run.ts setup $OUT --runs 3   # kit/ + {a,b}/<cell>/prompt.md
# 1. For each prompt.md, start one subagent (same model for all) with:
#    "Read <path>/prompt.md and do exactly what it says."
# 2. Arm A fix rounds, at most 3 per cell:
node scripts/design/eval/run.ts fix $OUT pricing-1 1  # writes a/pricing-1/fix.r1.md if errors remain
#    start one subagent on that fix.rN.md, then run `fix` again with the next round number.
# 3. Optional: write $OUT/tokens.json as {"a/landing-1": 78149, ...} from the subagent usage.
# 4. Looks: unlabelled screenshot pairs, one judge prompt per brief.
node scripts/design/eval/run.ts judge $OUT            # judge/<brief>/prompt.md + run<k>-{L,R}.png
#    start one subagent per judge/<brief>/prompt.md; it writes verdict.json. The key that says
#    which side is which arm is $OUT/judge-key.json, outside what a judge may read.
node scripts/design/eval/run.ts score $OUT --md       # results.json + both Markdown tables
```

Each builder saves `page.r0.html` before any check and `page.rN.html` after fix round N, so the
script re-checks every round itself and never trusts a score a builder reports. A `DESIGN.md`
beside a page is passed to `check --design`.

Tests: `node --experimental-strip-types --test scripts/design/eval/run.test.ts`.
