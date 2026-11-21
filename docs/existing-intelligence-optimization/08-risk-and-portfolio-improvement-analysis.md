# 08 — Risk and Portfolio Improvement Analysis

All variants below were evaluated on **identical** `HTF-A2-TREND-PULLBACK-SHORT` baseline signals (`cost-v2-20bps`, `simulateClusterAwarePortfolio`):

| Risk Profile | Accepted | Overall PF | OOS PF | Comp. Return (%) | Max DD (%) | WF Folds | Notes |
| :--- | ---: | ---: | ---: | ---: | ---: | :---: | :--- |
| `R0_BASELINE_VOL_CLUSTER` | 433 | 1.1085 | 1.8777 | +8.78% | 35.50% | 3/6 | Base `1.0%`, cooldown=2 (24h), no corr scaling |
| `R1_FIXED_1PCT_NO_CLUSTER` | 429 | 1.1213 | 1.9279 | +30.54% | 36.54% | 3/6 | Higher return, unacceptably high DD |
| `R2_FIXED_0.5PCT_VOL_CLUSTER` | 433 | 1.1085 | 1.8777 | +5.11% | **19.30%** | 3/6 | DD `<= 20%` achieved purely via 0.5x risk scaling |
| `R3_ATR_SCALED_0.75PCT` | 433 | 1.1085 | 1.8777 | +3.15% | 23.99% | 3/6 | Fails 20% DD gate |
| `R4_STRICT_CLUSTER_1PER_1R_MAX3` | 300 | 1.0428 | 1.5426 | -1.74% | 27.73% | 3/6 | Over-restrictive cluster cap hurts PF |
| `R5_STRICT_CLUSTER_0.5PCT_MAX3` | 300 | 1.0428 | 1.5426 | +1.51% | 12.08% | 3/6 | Low DD via 0.5% risk + fewer trades |
| **`R6_CORR_CAP_0.7_COOLDOWN1`** | **412** | **1.1917** | **2.2430** | **+16.59%** | **20.89%** | **3/6** | `correlationExposure (minCorr=0.7)` + `cooldown=1 (48h)` at **1.0% base risk** |

## Conclusion
`R6_CORR_CAP_0.7_COOLDOWN1` (`cluster-risk-engine.ts`) is the only risk configuration at `1.0%` base risk that simultaneously **improves PF (`1.1085 -> 1.1917`)**, **doubles compounded return (`+8.78% -> +16.59%`)**, and **cuts drawdown by 14.61 percentage points (`35.50% -> 20.89%`)** with `95%` of trades retained (`412/433`).
