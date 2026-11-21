# 08 — Authoritative TypeScript `outcome-v3` Validation Results

**Validation Script:** [validate-mb-candidates-v3.mjs](file:///home/deploy/Signal-engine/scripts/validate-mb-candidates-v3.mjs)  
**Authoritative Engines:** `simulateTradeOutcome` (`outcome-v3` with `15m` LTF intrabar collision resolution where available), `COST_MODELS["cost-v2-20bps"]`, `simulateChronologicalPortfolio` (`$10,000` initial capital, `1%` risk/trade, max `5` concurrent, `1` per symbol, `2`-loss `12h` cooldown), `runRollingWalkForward` (`90d/30d/30d`, `24h` embargo), `analyzeTradeDependence` (`experimentsTested = 6`), `evaluateQualificationMaturity`.

---

## 1. Candidate Summary (`cost-v2-20bps`)

| Metric | `MB-VOLATILITY-01:1h_LONG` | `MB-VOLATILITY-02:4h_BOTH` |
| --- | ---: | ---: |
| Input Signals | 312 | 152 |
| Resolved Non-Ambiguous Trades | 311 | 152 |
| Portfolio-Accepted Positions (Full / OOS) | 183 / 57 | 139 / 44 |
| Effective Sample Size (`N_eff`) | 87 (`78` clusters) | 111 (`109` clusters) |
| Full Net Profit Factor | **1.1790** | 1.1515 |
| Full Avg Net R | **+0.0894R** | +0.0977R |
| Full Compounded Return | **+16.24%** | +12.88% |
| Full Max Drawdown | **27.58%** (`> 20%` gate) | 26.22% (`> 20%` gate) |
| OOS Net Profit Factor | **1.6581** | 1.1146 (`< 1.15` gate) |
| OOS Avg Net R | **+0.2834R** | +0.0751R |
| OOS Max Drawdown | **11.29%** | 15.75% |
| Rolling Walk-Forward Positive Folds | **5 / 7 (71.43%)** | 2 / 9 (22.22%, `< 50%` gate) |
| Rolling Walk-Forward Median / Worst PF | 2.1089 / 0.0074 | 0.7027 / 0.0000 |
| Cross-Symbol Consistent | **Yes** (`11/19` pos, max share `27.72%`) | Yes (`14/19` pos, max share `27.53%`) |
| Cluster Mean Net R (95% CI) | +0.1229R `[-0.1134, +0.3591]` | +0.1045R `[-0.1639, +0.3729]` |
| Statistically Sig. (Bonferroni $\alpha=0.008333$) | `false` | `false` |
| **Qualification Verdict** | **`RESEARCH_CANDIDATE`** | **`FAILED`** |
| `autoApproveAllowed` | `false` | `false` |

---

## 2. Authoritative Cost Sensitivity (`outcome-v3`)

| Cost Model | `MB-VOLATILITY-01:1h_LONG` (Full PF / OOS PF / Avg R / DD) | `MB-VOLATILITY-02:4h_BOTH` (Full PF / OOS PF / Avg R / DD) |
| --- | --- | --- |
| `cost-v1-10bps` | 1.3453 / 1.8507 / +0.1608R / 24.84% | 1.2020 / 1.1516 / +0.1261R / 25.19% |
| `cost-v2-20bps` | 1.1790 / 1.6581 / +0.0894R / 27.58% | 1.1515 / 1.1146 / +0.0977R / 26.22% |
| `cost-v2-tiered` | 1.1441 / 1.6201 / +0.0732R / 28.27% | 1.1316 / 1.0973 / +0.0859R / 26.62% |
| `cost-v3-30bps` | 1.0426 / 1.4947 / +0.0227R / 30.07% | 1.0977 / 1.0688 / +0.0652R / 27.40% |

**Key Takeaway:** `MB-VOLATILITY-01:1h_LONG` passes **8 of 9** strict qualification gates (`totalTrades`, `oosTrades`, `N_eff`, `overallPf`, `oosPf`, `oosNetExpectancy`, `walkForwardPositiveRatio`, `crossSymbolConsistent`) and remains profitable even under `cost-v3-30bps` (`PF 1.0426`, `OOS PF 1.4947`). It is held at `RESEARCH_CANDIDATE` (not `QUALIFIED_FOR_REVIEW`) solely because portfolio max drawdown (`27.58%`) exceeds the `20%` cap.
