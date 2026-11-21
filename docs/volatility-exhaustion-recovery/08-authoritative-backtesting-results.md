# 08 — Authoritative `outcome-v3` Backtesting Results

**Runner:** [run_volatility_exhaustion_recovery.mjs](file:///home/deploy/Signal-engine/scripts/run_volatility_exhaustion_recovery.mjs)  
**Engine:** TypeScript `simulateTradeOutcome` (`outcome-v3`, `15m` LTF collision resolution), `simulateClusterAwarePortfolio`, `runRollingWalkForward`, `analyzeTradeDependence`, `evaluateQualificationMaturity`.

---

## 1. Mandatory Comparison: Baseline vs Risk-Controlled Variants (`cost-v2-20bps`)

| Metric | `EXP-00-BASELINE` | `EXP-02B-CLUSTER-CAP-2` | `EXP-03B-CLUSTER-BUDGET-15R` | `EXP-05-VOL-SIZING` | `EXP-08-COMBINED` |
| --- | ---: | ---: | ---: | ---: | ---: |
| Raw Signals / Resolved | 312 / 311 | 312 / 311 | 312 / 311 | 312 / 311 | 312 / 311 |
| Accepted / Rejected | 183 / 128 | 118 / 193 | 118 / 193 | 183 / 128 | 118 / 193 |
| OOS Trades (`70/30` / Untouched) | 57 / 48 | 38 / 29 | 38 / 29 | 57 / 48 | 38 / 29 |
| Effective Sample Size (`N_eff`) | 87 (`78` clu) | 81 (`78` clu) | 81 (`78` clu) | 87 (`78` clu) | 81 (`78` clu) |
| Net PF (Full) | 1.1790 | 1.1701 | 1.1701 | 1.1790 | 1.1701 |
| OOS Net PF (`70/30` / Untouched) | 1.6581 / 1.2327 | 1.6095 / 1.0226 | 1.6095 / 1.0226 | 1.6581 / 1.2327 | 1.6095 / 1.0226 |
| Average Net R | +0.0894R | +0.0863R | +0.0863R | +0.0894R | +0.0863R |
| Compounded Return | +16.24% | +9.78% | +8.49% | **+20.06%** | +8.86% |
| Maximum DD (Full) | 27.58% | **19.44%** | **17.19%** | 24.89% | **15.93%** |
| OOS DD (`70/30` / Untouched) | 11.29% / 11.29% | 10.01% / 10.01% | 8.06% / 8.06% | 9.04% / 9.04% | 8.65% / 8.65% |
| Positive WF Folds | 5 / 7 (71.43%) | 4 / 7 (57.14%) | 4 / 7 (57.14%) | 5 / 7 (71.43%) | 4 / 7 (57.14%) |
| Positive Symbols | 11 / 19 | 11 / 19 | 11 / 19 | 11 / 19 | 11 / 19 |
| Cluster Bootstrap 95% CI | [-0.1551, +0.3260] | [-0.1991, +0.3026] | [-0.1991, +0.3026] | [-0.1551, +0.3260] | [-0.1991, +0.3026] |
| Block Bootstrap 95% CI | [-0.1193, +0.3855] | [-0.1864, +0.4498] | [-0.1864, +0.4498] | [-0.1193, +0.3855] | [-0.1864, +0.4498] |

---

## 2. Cost Sensitivity Across Authoritative Cost Models

| Cost Model | `EXP-00-BASELINE` (PF / DD / Ret) | `EXP-02B-CLUSTER-CAP-2` (PF / DD / Ret) | `EXP-05-VOL-SIZING` (PF / DD / Ret) | `EXP-08-COMBINED` (PF / DD / Ret) |
| --- | --- | --- | --- | --- |
| `cost-v1-10bps` | 1.3453 / 24.84% / +32.44% | 1.3350 / 16.53% / +19.54% | 1.3453 / 22.24% / +35.38% | 1.3350 / 13.36% / +16.89% |
| `cost-v2-20bps` | 1.1790 / 27.58% / +16.24% | 1.1701 / 19.44% / +9.78% | 1.1790 / 24.89% / +20.06% | 1.1701 / 15.93% / +8.86% |
| `cost-v2-tiered` | 1.1441 / 28.27% / +12.85% | 1.1364 / 20.20% / +7.74% | 1.1441 / 25.54% / +16.93% | 1.1364 / 16.62% / +7.22% |
| `cost-v3-30bps` | 1.0426 / 30.07% / +2.88% | 1.0342 / 22.11% / +1.34% | 1.0426 / 27.31% / +7.29% | 1.0342 / 18.30% / +1.83% |
