# 02 — Historical Regime Attribution (`EXP-08-COMBINED`)

**Attribution Script:** [run_exp08_regime_attribution.mjs](file:///home/deploy/Signal-engine/scripts/run_exp08_regime_attribution.mjs)  
**Causal Regime Engine:** `detectMarketRegimeV2` (`regime-v2`, strictly `closeTime <= evaluationTimestamp`, `118` accepted trades).

---

## 1. Chronological Partition Attribution

| Partition | Accepted (`n`) | Win Rate | Net PF | Avg Net R | `N_eff` / Clusters | Cluster 95% CI |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `TRAIN` (`2025-11-20`..`2026-05-22`) | 46 | 41.30% | 0.8666 | -0.0802R | 31 / 31 | [-0.5263, +0.3230] |
| `VALIDATION` (`2026-05-23`..`2026-08-21`) | 43 | 60.47% | 1.9321 | +0.3133R | 31 / 29 | [-0.1027, +0.6308] |
| `UNTOUCHED_TEST` (`2026-08-22`..`2026-11-20`) | 29 | 44.83% | 1.0226 | +0.0139R | 19 / 18 | [-0.5766, +0.5246] |

---

## 2. Attribution by Causal Regime Dimensions (`n = 118`)

### Shock Origin & Cluster Severity
| Dimension | Category | `n` | WR | Net PF | Avg Net R | `N_eff` / Clu | Cluster 95% CI |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Shock Origin | `NON_BTC_ALT` | 50 | 62.00% | **2.1209** | **+0.3416R** | 40 / 40 | [-0.1651, +0.5038] |
| Shock Origin | `BTC_LED` | 68 | 39.71% | **0.8456** | **-0.1014R** | 42 / 41 | [-0.3930, +0.3543] |
| Severity | `MODERATE` | 33 | 66.67% | 2.0988 | +0.3933R | 22 / 22 | [-0.1262, +0.8379] |
| Severity | `HIGH` | 35 | 62.86% | 2.4183 | +0.4501R | 24 / 23 | [-0.1922, +0.6687] |
| Severity | `EXTREME` | 33 | 21.21% | **0.3530** | **-0.5572R** | 18 / 16 | **[-1.0496, -0.0897]** |
| Severity | `LOW` | 17 | 41.18% | 0.9818 | -0.0091R | 17 / 17 | [-0.5736, +0.5553] |

### Trend, Volatility & Market Structure (`regime-v2`)
| Dimension | State | `n` | WR | Net PF | Avg Net R | `N_eff` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Trend | `STRONG_DOWNTREND` | 62 | 43.55% | 0.9519 | -0.0267R | 46 |
| Trend | `WEAK_DOWNTREND` | 43 | 58.14% | 1.6338 | +0.2623R | 33 |
| Trend | `TRANSITIONING` | 12 | 41.67% | 0.9912 | -0.0056R | 10 |
| Volatility | `HIGH` | 90 | 46.67% | 1.0141 | +0.0077R | 64 |
| Volatility | `NORMAL` | 15 | 53.33% | 1.4023 | +0.2146R | 12 |
| Volatility | `EXTREME` | 11 | 63.64% | 2.7464 | +0.4454R | 9 |
| Structure | `BEARISH_STRUCTURE` | 48 | 41.67% | 0.8825 | -0.0691R | 39 |
| Structure | `RANGE_STRUCTURE` | 45 | 48.89% | 1.1262 | +0.0653R | 41 |
| Structure | `BULLISH_STRUCTURE` | 23 | 60.87% | 2.0750 | +0.3915R | 20 |

### Pre-Registered Regime Interactions
- `HIGH + STRONG_DOWNTREND` (`n = 47`): PF `0.8415`, Avg Net R `-0.0922R`
- `HIGH + WEAK_DOWNTREND` (`n = 33`): PF `1.5950`, Avg Net R `+0.2548R`
- `HIGH + TRANSITIONING` (`n = 10`, small sample): PF `0.5539`, Avg Net R `-0.3385R`

**Explanatory Conclusion:** `EXP-08` validation outperformance was driven by `NON_BTC_ALT` (`PF 2.1209`) and `MODERATE`/`HIGH` shocks (`PF 2.10–2.42`) occurring during `WEAK_DOWNTREND` / `BULLISH_STRUCTURE`, whereas `EXTREME` (`PF 0.3530`, CI95 `[-1.0496, -0.0897]`) and `BTC_LED` (`PF 0.8456`) shocks during `STRONG_DOWNTREND` accounted for the losses in `TRAIN`. Per frozen rules, **no new filters are added** to `EXP-08-FORWARD-SHADOW-V1`; these labels are recorded prospectively to test generalization.
