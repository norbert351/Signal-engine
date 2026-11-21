# 03 — Independent Reproduction Report

- **Script:** `scripts/run_htf_a2_independent_validation.mjs`
- **Dataset Integrity:** `304,304` 1h rows across `19` active symbols (`0` duplicates, `0` gaps, `0` incomplete bars; `TONUSDT` excluded).

## Reproduction Comparison
| Metric | Config A Reported | Config A Reproduced | Config B Reported (Script) | Config B Reproduced (`htf-alpha-engine.ts`) |
| :--- | ---: | ---: | ---: | ---: |
| Accepted Trades | 433 | **433** | 333 | **334** |
| OOS Trades | 89 | **89** | 70 | **70** |
| Effective Sample Size (`N_eff`) | 319 | **319** | — | **262** |
| Gross Expectancy | +0.1141R | **+0.1141R** | — | **+0.2161R** |
| Cost Drag | 0.0500R | **0.0500R** | — | **0.0401R** |
| Net Expectancy | +0.0641R | **+0.0641R** | +0.2038R | **+0.1760R** |
| Overall PF | 1.1085 | **1.1085** | 1.3850 | **1.3271** |
| OOS PF | 1.8777 | **1.8777** | 2.3916 | **1.8966** |
| Compounded Return | +8.78% | +8.78% | +25.4% | **+19.04%** |
| Max Drawdown | 35.50% | **35.50%** | 17.27% | **18.45%** |
| Walk-Forward | 3/6 | **3/6** | 3/6 | **3/6** |
| Cluster 95% CI | [-0.1102, +0.1830] | **[-0.1102, +0.1830]** | [-0.0332, +0.2898] | **[-0.0583, +0.2607]** |

## Discrepancy Diagnosis (Config B: 333 vs 334)
- **Root Cause:** `run_stage_b_optimization_validation.mjs` checked `!shockFeat.btcLedShock && btcRegime4h.trendState !== "STRONG_UPTREND"`, whereas `htf-alpha-engine.ts` (`evaluateHtfHypothesesAt4hBar`) checked `btcRegime4h.trendState !== "STRONG_UPTREND"` without coupling to `crash-cluster.ts`. That single-signal difference (`333` vs `334`) shifted portfolio cooldown timing slightly. Both confirm `PF > 1.32`, `OOS PF > 1.89`, `DD < 18.5%`, and a cluster 95% CI that **spans zero**.
