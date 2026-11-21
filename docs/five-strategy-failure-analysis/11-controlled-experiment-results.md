# 11 — Controlled Recovery Experiment Results (`cost-v2-20bps`)

Artifact: [recovery_experiments.json](file:///home/deploy/Signal-engine/artifacts/five-strategy-failure-analysis/recovery_experiments.json)

| Hypothesis ID | Accepted | Overall PF | OOS Trades | OOS PF | Max DD (%) | `N_eff` | Cluster 95% CI | Gate Status |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :--- |
| `REC-A1-MIN-STOP-ATR` | 2,150 | 0.8217 | 546 | 0.8828 | 95.02% | 1,326 | `[-0.1760, -0.0377]` | **`DEGRADED`** |
| `REC-A2-DEEP-PULLBACK-ATR` | 2,019 | 0.8348 | 525 | 0.8483 | 92.58% | 1,269 | `[-0.1745, -0.0321]` | **`DEGRADED`** |
| `REC-A3-SHORT-TREND-ONLY` | 1,333 | 0.9176 | 317 | 0.9932 | 75.61% | 853 | `[-0.1624, +0.0154]` | **`FAILED`** |
| `REC-B1-STRONG-WICK-STOP` | 261 | 0.6430 | 71 | 0.7215 | 48.77% | 205 | `[-0.3707, -0.0131]` | **`DEGRADED`** |
| `REC-B2-EQHL-POOLS-ONLY` | 211 | 0.7363 | 55 | 0.8242 | 34.36% | 176 | `[-0.3793, +0.0133]` | **`DEGRADED`** |
| `REC-C1-TIGHT-RANGE-STOP` | 1,439 | 0.8402 | 381 | 0.8899 | 83.69% | 792 | `[-0.2148, -0.0292]` | **`DEGRADED`** |
| `REC-C2-STRONG-RETEST-VOL` | 1,721 | 0.8448 | 466 | 0.9761 | 88.68% | 959 | `[-0.2007, -0.0315]` | **`DEGRADED`** |
| `REC-D1-MIN-STOP-3TOUCH` | 2,141 | 0.8166 | 564 | 0.8569 | 96.51% | 1,258 | `[-0.1827, -0.0350]` | **`DEGRADED`** |
| `REC-D2-TREND-ALIGNED-SR` | 1,748 | 0.7899 | 448 | 0.8874 | 95.15% | 1,080 | `[-0.2265, -0.0663]` | **`DEGRADED`** |
| `REC-E1-STRICT-SQUEEZE-VOL` | 604 | 0.7321 | 167 | 0.9630 | 74.45% | 325 | `[-0.3609, -0.0779]` | **`DEGRADED`** |
| `REC-E2-LONG-NORMAL-VOL` | 260 | 0.7860 | 85 | 0.6994 | 34.55% | 156 | `[-0.4080, +0.0060]` | **`DEGRADED`** |

**`0/11`** recovery hypotheses passed the mandatory qualification gates (`overallPf >= 1.0`, `oosPf >= 1.15`, `oosNetExpectancy > 0`, `maxDrawdownPct <= 20%`).
