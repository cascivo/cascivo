# Session run report

EXPLORATORY: Claude-only, small n (4 tasks x 2 arms x 3 attempts); not a gate

Base commit: e5d6985b953208f95a98ef37657feddb8d04a565

Bootstrap: seed 20260101, 10000 resamples within task, 90% percentile intervals.

## Arm: livo

| Metric                                | Estimate [90% CI]    |
| ------------------------------------- | -------------------- |
| Attempts / passes                     | 12 / 12              |
| Pass rate                             | 100% [100%, 100%]    |
| Median cost per passing app           | $0.24 [$0.22, $0.25] |
| Cost per pass (all attempts / passes) | $0.25 [$0.24, $0.26] |
| Total cost                            | $2.97                |

| Task              | Attempts | Passes | Pass rate | Median pass cost | Cost per pass |
| ----------------- | -------- | ------ | --------- | ---------------- | ------------- |
| backend-notes-api | 3        | 3      | 100%      | $0.25            | $0.26         |
| master-detail     | 3        | 3      | 100%      | $0.21            | $0.22         |
| multi-step-form   | 3        | 3      | 100%      | $0.33            | $0.33         |
| optimistic-edit   | 3        | 3      | 100%      | $0.18            | $0.19         |

## Arm: react-tanstack

| Metric                                | Estimate [90% CI]    |
| ------------------------------------- | -------------------- |
| Attempts / passes                     | 12 / 11              |
| Pass rate                             | 92% [83%, 100%]      |
| Median cost per passing app           | $0.25 [$0.22, $0.25] |
| Cost per pass (all attempts / passes) | $0.26 [$0.24, $0.30] |
| Total cost                            | $2.91                |

| Task              | Attempts | Passes | Pass rate | Median pass cost | Cost per pass |
| ----------------- | -------- | ------ | --------- | ---------------- | ------------- |
| backend-notes-api | 3        | 3      | 100%      | $0.22            | $0.22         |
| master-detail     | 3        | 2      | 67%       | $0.22            | $0.34         |
| multi-step-form   | 3        | 3      | 100%      | $0.28            | $0.28         |
| optimistic-edit   | 3        | 3      | 100%      | $0.25            | $0.24         |

## Decision criteria (pre-stated)

| Criterion                                                                                     | Value | Threshold | Result |
| --------------------------------------------------------------------------------------------- | ----- | --------- | ------ |
| cost-per-pass saving (point estimate): livo cost per pass vs react-tanstack: saving >= 15%    | 6%    | 15%       | FAIL   |
| tasks cheaper per pass: livo cheaper in >= 3 of 4 tasks (no pass loses; a pass beats no pass) | 2     | >= 3      | FAIL   |
| pass-rate non-inferiority: livo pass rate >= react-tanstack pass rate - 0.10                  | 8%    | -10%      | PASS   |

| Task              | livo cost per pass | baseline cost per pass | livo cheaper |
| ----------------- | ------------------ | ---------------------- | ------------ |
| backend-notes-api | $0.26              | $0.22                  | no           |
| master-detail     | $0.22              | $0.34                  | yes          |
| multi-step-form   | $0.33              | $0.28                  | no           |
| optimistic-edit   | $0.19              | $0.24                  | yes          |

Verdict: Not met: cost-per-pass saving (point estimate); tasks cheaper per pass (exploratory, not a gate).

## Notes

None.
