# 06 — Milestone 6.5: Statistical, Performance and Risk Qualification

**Target Candidate:** `MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED`  
**Qualification Verdict:** **`RESEARCH_CANDIDATE`** (Forward evidence: **`INSUFFICIENT_EVIDENCE`** — `0` forward observations collected; experiment awaits explicit owner start).

---

## Gate-by-Gate Qualification Table (Historical `EXP-08-COMBINED` + Forward)

| Qualification Requirement | Threshold | Historical `EXP-08` | Forward `EXP-08-V1` | Status |
| --- | --- | ---: | ---: | --- |
| Total Resolved Trades | `>= 100` | `118` accepted | `0` | Hist Pass / Fwd Pending |
| OOS Trades | `>= 30` | `38` (`70/30`), `29` (Untouched) | `0` | Hist Partial / Fwd Pending |
| Net OOS Expectancy | `> 0` | `+0.2854R` (`70/30`), `+0.0139R` (Untouched) | `n/a` | Hist Pass / Fwd Pending |
| Net OOS PF | `>= 1.15` | `1.6095` (`70/30`), `1.0226` (Untouched) | `n/a` | Hist Mixed / Fwd Pending |
| Overall PF | `>= 1.00` | `1.1701` | `n/a` | Hist Pass / Fwd Pending |
| Maximum Drawdown | `<= 20%` | `15.93%` | `n/a` | Hist Pass / Fwd Pending |
| Positive WF Folds | `>= 50%` | `4/7` (`57.14%`) | `n/a` | Hist Pass / Fwd Pending |
| Cross-Symbol Robustness | Required | `11/19` pos, max `27.5%` | `n/a` | Hist Pass / Fwd Pending |
| Parameter Stability | Required | `18/27` Full PF `> 1.0`, `27/27` OOS `> 1.21` | `n/a` | Hist Pass |
| Dependence-Adjusted CI95 | `CI95 > 0` | `[-0.1991R, +0.3026R]` | `n/a` | **FAIL (Spans Zero)** |
| Multiple-Testing Correction | $\alpha = 0.003333$ | `false` | `false` | **FAIL** |
| Reproducibility & No Leakage | Required | Exact (`b62f70677f206c08`) | Verified | **PASS** |
