# Champion slot

TUNING BUDGET (pre-registered in docs/proposals/rich-client/p0/PREREGISTRATION.md; identical for
the react-tanstack arm and the livo arms):

- Tuning iterations: {{TUNING_ITERATIONS}}
- Tuning spend: {{TUNING_USD}} USD
- Tuning tasks: the three practice tasks only (`tasks-practice/`), never a held-out task.
- The tuner may edit only the body below the rule. The header is fixed; a diff to it voids the arm.
- One iteration is one edit to the body followed by one scored run of the practice tasks.
- The champion is the body with the best practice score at the end of the budget, or the
  starting body if no edit beat it.

---

This text is appended to the system prompt of every session in the react-tanstack arm, after the
project `AGENTS.md`. Keep it about method, not about any one task.

Work in this order: read the task, list every name, label and message it states, build, run the
build and the type check, then re-read the task against the result.
