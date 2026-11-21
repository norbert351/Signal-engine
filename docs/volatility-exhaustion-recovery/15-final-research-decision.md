# 15 — Final Research Decision

**Date:** 2026-11-21  
**Branch:** `research/volatility-exhaustion-cluster-risk`  
**Selected Outcome:** **`B. RESEARCH_CANDIDATE`**

---

## 1. Definitive Verdict
`MB-VOLATILITY-01:1h_LONG` with cluster-aware risk controls (`EXP-08-COMBINED`: `maxPerCluster=2`, `clusterRiskBudgetR=1.50R`, causal ATR% vol sizing `[0.35, 1.00]`) is classified as **`RESEARCH_CANDIDATE`** — **not** `QUALIFIED_RESEARCH_CANDIDATE`, **not** approved, and **not** enabled.

---

## 2. Summary of Findings
- **What Was Reproduced:** Exact 1:1 reproduction of the frozen baseline (`183` accepted, Full PF `1.1790`, OOS70 PF `1.6581`, Max DD `27.58%`, `5/7` WF folds, `N_eff = 87`).
- **What Changed:** Implemented causal crash-cluster detection (`crash-cluster-v1`, `76` clusters, `40` BTC-led) and cluster-aware portfolio accounting (`simulateClusterAwarePortfolio`), tested across `11` pre-registered experiments on `outcome-v3`.
- **Did Risk Controls Improve Portfolio Behavior & Preserve Expectancy?**
  - **Yes on Drawdown & Expectancy Preservation:** `EXP-08-COMBINED` cut Max DD from `27.58%` to **`15.93%`** (`EXP-03B`: `17.19%`, `EXP-02B`: `19.44%`) while preserving per-trade expectancy (`+0.0863R`, Full PF `1.1701` vs `+0.0894R`, PF `1.1790`) and `4/7` (`57.14%`) positive WF folds.
  - **Volatility Sizing (`EXP-05`):** Increased compounded return (`+20.06%` vs `+16.24%`) and lowered DD (`24.89%` vs `27.58%`), though insufficient alone to pass `<= 20%` DD.
  - **Rejected Controls:** `EXP-02A` (`maxPerCluster=1`), `EXP-03A` (`1.0R` budget), and `EXP-04` (`4h` sequential spacing) cut sample size below `100` (`76–79` trades, `INSUFFICIENT_SAMPLE`); `EXP-07` (`6h` post-loss cooldown) failed to reduce DD (`27.58%`).
- **Why It Remains `RESEARCH_CANDIDATE` (Unmet Gates):**
  1. **Statistical Significance Unproven:** Cluster-bootstrap 95% CI `[-0.1991R, +0.3026R]` and block-bootstrap CI `[-0.1864R, +0.4498R]` span zero (`statisticallySignificantAfterMultipleTesting = false` at Bonferroni $\alpha = 0.003333$).
  2. **Weakness on Untouched Final Test (`2026-08-22`..`2026-11-20`):** Only `29` accepted trades (`< 30`) with `PF = 1.0226` (`+0.0139R`), showing the `70/30` OOS PF (`1.6095`) was buoyed by the `2026-05`..`2026-08` validation period (`PF 2.4193`), while `Train` (`2025-11`..`2026-05`) was `PF 0.8666`.
  3. **Zero Live Shadow Observations:** `forwardShadowCompletedCount = 0`.

---

## 3. Recommended Next Research Step
Maintain `0/6` strategies enabled/approved and `tradingExecution=false`. Collect **independent forward shadow observations** (and/or extend historical `1h` Binance USD-M coverage backward beyond `2025-11`) to test `MB-VOLATILITY-01:1h_LONG` (`EXP-08-COMBINED`) on genuinely new crash clusters until `N_eff` is sufficient for a statistically significant lower-bound CI `> 0`.
