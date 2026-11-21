# 07 — Risk Sensitivity Report (`BFG_SL_MIN15`)

Evaluated on identical `BFG_SL_MIN15` signals under `R6` (`cost-v2-20bps`):

| Base Risk | Accepted | Overall PF | OOS PF | Net Expectancy (R) | Comp. Return (%) | Max DD (%) | Max Conc. | Max Cluster Conc. | Max Agg. Risk |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `1.00%` | 334 | 1.3271 | 1.8966 | +0.1760R | +19.04% | **18.45%** | 5 | 1 | 5.00% |
| `0.75%` | 334 | 1.3271 | 1.8966 | +0.1760R | +14.21% | **14.12%** | 5 | 1 | 3.75% |
| `0.50%` | 334 | 1.3271 | 1.8966 | +0.1760R | +9.42% | **9.61%** | 5 | 1 | 2.50% |

**Conclusion:** Trade count, PF, OOS PF, and per-trade R expectancy remain invariant across base risk scaling, while drawdown scales linearly (`18.45%` -> `14.12%` -> `9.61%`), all within `<= 20%`.
