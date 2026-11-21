# 04 — Dependence Analysis and Qualification Decisions

All strategies were evaluated with `analyzeTradeDependence(..., { experimentsTested: 5 })` and `evaluateQualificationMaturity(...)` using the mandatory qualification gates (`totalTrades >= 100`, `oosTrades >= 30`, `effectiveSampleSize >= 30`, `overallPf >= 1.0`, `oosPf >= 1.15`, `oosNetExpectancy > 0`, `maxDrawdownPct <= 20%`, `walkForwardPositiveRatio >= 0.5`, `crossSymbolConsistent`).

---

## 1. Dependence & Multiple-Hypothesis Results (`cost-v2-20bps`)

| Strategy ID | Accepted | Unique Clusters | `N_eff` | Cluster 95% CI (Net R) | Stat. Significant (MHT=5) |
| :--- | ---: | ---: | ---: | :---: | :---: |
| `ALPHA-TREND-PULLBACK-V1` | 2,187 | 1,244 | 1,347 | `[-0.1828, -0.0459]` | No |
| `ALPHA-LIQUIDITY-SWEEP-V1` | 499 | 366 | 366 | `[-0.3337, -0.0665]` | No |
| `ALPHA-BREAKOUT-RETEST-V1` | 1,924 | 979 | 1,082 | `[-0.2935, -0.1362]` | No |
| `ALPHA-SR-REJECTION-V1` | 2,292 | 1,220 | 1,339 | `[-0.2756, -0.1340]` | No |
| `ALPHA-VOL-COMPRESSION-V1` | 635 | 309 | 335 | `[-0.3453, -0.0675]` | No |

Every strategy's cluster-adjusted 95% confidence interval for mean net R lies strictly below `0`.

---

## 2. Formal Qualification Gate Decisions

| Strategy ID | Status | `autoApproveAllowed` | Failed Gates |
| :--- | :--- | :---: | :--- |
| `ALPHA-TREND-PULLBACK-V1` | **`DEGRADED`** | `false` | `overallPf (0.8274 < 1.0)`, `oosPf (0.8498 < 1.15)`, `oosNetExpectancy (-0.1049 <= 0)`, `walkForwardPositiveRatio (0.00 < 0.5)`, `crossSymbolConsistent` |
| `ALPHA-LIQUIDITY-SWEEP-V1` | **`DEGRADED`** | `false` | `overallPf (0.6743 < 1.0)`, `oosPf (0.8387 < 1.15)`, `oosNetExpectancy (-0.1109 <= 0)`, `walkForwardPositiveRatio (0.00 < 0.5)`, `crossSymbolConsistent` |
| `ALPHA-BREAKOUT-RETEST-V1` | **`DEGRADED`** | `false` | `overallPf (0.7708 < 1.0)`, `oosPf (0.8732 < 1.15)`, `oosNetExpectancy (-0.0923 <= 0)`, `walkForwardPositiveRatio (0.00 < 0.5)`, `crossSymbolConsistent` |
| `ALPHA-SR-REJECTION-V1` | **`DEGRADED`** | `false` | `overallPf (0.7395 < 1.0)`, `oosPf (0.7672 < 1.15)`, `oosNetExpectancy (-0.1817 <= 0)`, `walkForwardPositiveRatio (0.00 < 0.5)`, `crossSymbolConsistent` |
| `ALPHA-VOL-COMPRESSION-V1` | **`DEGRADED`** | `false` | `overallPf (0.7168 < 1.0)`, `oosPf (0.9191 < 1.15)`, `oosNetExpectancy (-0.0565 <= 0)`, `walkForwardPositiveRatio (0.00 < 0.5)`, `crossSymbolConsistent` |

**Forward-Shadow Proposal:** Because **0/5** strategies passed the mandatory historical qualification gates, **no new forward-shadow experiments are proposed or started**.
