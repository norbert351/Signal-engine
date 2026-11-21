# 05 — Volatility-Aware Position Sizing

**Design:** Signal entry, stop-loss, target, direction, and event identity remain **100% unchanged**.  
**Causal Baseline Estimation:** Median `entryAtrPct` estimated strictly on the **Train** partition (`2025-11-20`..`2026-05-22`) = **`1.0816%`**.  
**Sizing Rule (`EXP-05-VOL-SIZING`):** `riskPct = 1.0% * clamp(1.0816 / entryAtrPct, 0.25, 1.00)`.

---

## Comparison vs Fixed-Risk Baseline (`cost-v2-20bps`)

| Metric | `EXP-00-BASELINE` (Fixed 1%) | `EXP-05-VOL-SIZING` (ATR-Normalized) | `EXP-08-COMBINED` (Vol + Cluster Cap/Budget) |
| --- | ---: | ---: | ---: |
| Accepted Trades | 183 | 183 | 118 |
| Unsized Avg Net R | +0.0894R | +0.0894R | +0.0863R |
| Full PF | 1.1790 | 1.1790 | 1.1701 |
| Compounded Return | +16.24% | **+20.06%** | +8.86% |
| Full Max Drawdown | 27.58% | **24.89%** | **15.93%** |
| Train DD / Val DD / Test DD | 22.94% / 5.70% / 11.29% | **20.88% / 4.68% / 9.04%** | **12.08% / 4.27% / 8.65%** |
| Untouched Test PF | 1.2327 | 1.2327 | 1.0226 |

**Finding:** Volatility-aware sizing (`EXP-05-VOL-SIZING`) improves compounded return (`+20.06%` vs `+16.24%`) and lowers drawdown across all three chronological partitions without rejecting a single trade, because extreme-ATR crash entries are scaled down while normal-volatility shock entries retain `1.0%` risk. Alone, however, it leaves Max DD at `24.89%` (`> 20%`). Combining it with `maxPerCluster=2` and `1.50R` budget (`EXP-08-COMBINED`) lowers Max DD to `15.93%`.
