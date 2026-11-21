# 04 — Regime, Symbol, Walk-Forward, and Dependence Analysis

## 1. Directional & Market-Event Attribution (`cost-v2-20bps`)
- **`HTF-A2-TREND-PULLBACK-SHORT`:**
  - `SHORT` only (`433` trades, `40.88%` WR, `PF = 1.1085`, `compoundedReturn = +8.78%`).
  - `BTC_LED` (`26` trades, `PF = 2.3758`, `+0.3842R`) vs `NON_BTC_ALT` (`407` trades, `PF = 1.0715`, `+0.0437R`).
  - **Symbol coverage:** `19/19` symbols (`57.89%` positive expectancy).
- **`HTF-C1-TREND-ALIGNED-SR-REV`:**
  - **Directional Asymmetry:** `SHORT` (`325` trades, `PF = 1.1673`, `+0.1007R`) vs `LONG` (`213` trades, `PF = 0.7966`, `-0.1420R`).
  - `NON_BTC_ALT` (`521` trades, `PF = 1.0169`) vs `BTC_LED` (`17` trades, `PF = 0.7578`).
  - **Symbol coverage:** `19/19` symbols (`47.37%` positive expectancy).

---

## 2. Rolling Walk-Forward (`90d/45d/45d`, `24h` Embargo) & Dependence (`MHT = 12`)

| Hypothesis ID | WF Folds (+ / Total) | WF Ratio | Median Test PF | `N_eff` | Unique Clusters | Cluster 95% CI (Net R) |
| :--- | :---: | ---: | ---: | ---: | ---: | :---: |
| `HTF-A2-TREND-PULLBACK-SHORT` | `3 / 6` | **0.5000** | **1.2255** | 319 | 315 | `[-0.1102, +0.1830]` |
| `HTF-C1-TREND-ALIGNED-SR-REV` | `3 / 6` | **0.5000** | 0.9373 | 400 | 393 | `[-0.0937, +0.1686]` |
| `HTF-B1-RANGE-BREAKOUT-RETEST` | `2 / 6` | 0.3333 | 0.8931 | 274 | 271 | `[-0.1265, +0.1669]` |
| `HTF-B3-1D-ALIGNED-BO-RETEST` | `4 / 6` | 0.6667 | 1.1382 | 211 | 211 | `[-0.1150, +0.2001]` |
| `HTF-D2-MAJOR-POOL-SWEEP-1D` | `3 / 5` | 0.6000 | 1.5720 | 21 | 21 | `[-0.2928, +0.8914]` |

- Notice that all cluster-adjusted 95% CIs still include `0` after dependence adjustment; neither `HTF-A2` nor `HTF-C1` achieves statistical significance after multiple-hypothesis correction (`MHT = 12`).
