# 08 — Cross-Strategy Dependence and Overlap Analysis

Exact `(symbol, entryTimestamp, direction)` overlap across accepted `20 bps` trades (`overlapMatrix` in [diagnosis_report.json](file:///home/deploy/Signal-engine/artifacts/five-strategy-failure-analysis/diagnosis_report.json)):

| Strategy | `TREND-PULLBACK` | `LIQUIDITY-SWEEP` | `BREAKOUT-RETEST` | `SR-REJECTION` | `VOL-COMPRESSION` |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `ALPHA-TREND-PULLBACK-V1` | 2,187 | 9 | 56 | 29 | 20 |
| `ALPHA-LIQUIDITY-SWEEP-V1` | 9 | 499 | 1 | 38 | 1 |
| `ALPHA-BREAKOUT-RETEST-V1` | 56 | 1 | 1,924 | 0 | 20 |
| `ALPHA-SR-REJECTION-V1` | 29 | 38 | 0 | 2,292 | 0 |
| `ALPHA-VOL-COMPRESSION-V1` | 20 | 1 | 20 | 0 | 635 |

- **Key Finding:** Pairwise overlap is `< 3%` across all pairs (`0` overlap between `SR-REJECTION` and `BREAKOUT-RETEST` or `VOL-COMPRESSION`). The five strategies **do** evaluate distinct market events; their shared failure is **not** duplicate-event inflation, but rather weak `1h` predictive edge combined with `0.144R–0.220R` cost drag per trade.
