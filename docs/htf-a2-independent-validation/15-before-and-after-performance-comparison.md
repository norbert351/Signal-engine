# 15 — Before-and-After Performance Comparison

| Metric | Config A (`HTF-A2` Baseline) | Config B (`BFG_SL_MIN15__R6`, `htf-alpha-engine.ts`) | Delta |
| :--- | ---: | ---: | ---: |
| Accepted Trades | 433 | 334 | -22.9% |
| OOS Trades | 89 | 70 | -21.3% |
| Effective Sample Size (`N_eff`) | 319 | 262 | -17.9% |
| Gross Expectancy | +0.1141R | **+0.2161R** | +0.1020R |
| Cost Drag | 0.0500R | **0.0401R** | -0.0099R |
| Net Expectancy | +0.0641R | **+0.1760R** | +0.1119R |
| Overall PF | 1.1085 | **1.3271** | +0.2186 |
| OOS PF | 1.8777 | **1.8966** | +0.0189 |
| Compounded Return | +8.78% | **+19.04%** | +10.26 pp |
| Max Drawdown | 35.50% | **18.45%** | **-17.05 pp** |
| Walk-Forward | 3/6 | 3/6 | 0 |
| Cluster 95% CI | [-0.1102, +0.1830] | [-0.0583, +0.2607] | Narrowed, still spans 0 |
| Qualification Status | `RESEARCH_CANDIDATE` | `INCONCLUSIVE` (after Stage C CI fix) | — |
