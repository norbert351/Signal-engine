# 10 — Parameter Stability Report (`BFG_SL_MIN15__R6`)

Evaluated across a pre-registered parameter neighbourhood around `minStopDistancePct = 1.5`, `corrThreshold = 0.7`, and `cooldownDurationHours = 48`:

| Parameter | Accepted | IS+VAL PF | Overall PF | OOS PF | NetR | Max DD (%) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `slMin = 1.00%` | 335 | 1.2054 | 1.3279 | 1.9029 | +0.1768 | 19.41% |
| `slMin = 1.25%` | 334 | 1.2152 | 1.3368 | 1.9029 | +0.1810 | 18.45% |
| **`slMin = 1.50%`** | 334 | 1.2048 | 1.3271 | 1.8966 | +0.1760 | **18.45%** |
| `slMin = 1.75%` | 327 | 1.2047 | 1.3439 | 2.0195 | +0.1834 | 16.70% |
| `slMin = 2.00%` | 324 | 1.1894 | 1.3243 | 1.9643 | +0.1738 | 20.00% |
| `corr = 0.6` | 334 | 1.2048 | 1.3271 | 1.8966 | +0.1760 | **14.75%** |
| **`corr = 0.7`** | 334 | 1.2048 | 1.3271 | 1.8966 | +0.1760 | **18.45%** |
| `corr = 0.8` | 334 | 1.2048 | 1.3271 | 1.8966 | +0.1760 | 20.33% |
| `cd1 = 24h` | 331 | 1.1977 | 1.3119 | 1.9029 | +0.1662 | 18.67% |
| **`cd1 = 48h`** | 334 | 1.2048 | 1.3271 | 1.8966 | +0.1760 | **18.45%** |
| `cd1 = 72h` | 330 | 1.2210 | 1.3646 | 2.0912 | +0.1929 | 16.40% |

**Conclusion:** Performance is stable across all neighbouring values (`Overall PF 1.31–1.36`, `OOS PF 1.90–2.09`, `IS+VAL PF 1.19–1.22`). `BFG_SL_MIN15__R6` is **not** an isolated parameter peak.
