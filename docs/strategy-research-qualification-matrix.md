# Strategy Research Qualification Matrix (Stage 8)

**Date:** 2026-11-20  
**Promotion Gates (`DEFAULT_PROMOTION_THRESHOLDS`):** `minTotalTrades >= 100`, `minOosTrades >= 30`, `oosNetExpectancy > 0`, `oosPF >= 1.15`, `overallPF >= 1.0`, `maxDrawdown <= 20%`, `walkForwardPositiveRatio >= 0.50`.

| Strategy | Research Status | Enabled | Approved | Passing Gates | Failed Gates | Next Action |
|---|---|---|---|---|---|---|
| `market-structure-continuation` | `RESEARCH_CANDIDATE` | `false` | `false` | `6/7` (`T=5,825`, `OOS PF 2.3833`, `PF 1.2751`, `WF 2/4`) | `maxDrawdown` (`99.89%` / `37.16%` capped-3) | Research portfolio concurrency & regime-balanced LONG/SHORT |
| `ema-trend-pullback` | `RESEARCH_CANDIDATE` | `false` | `false` | `6/7` (`T=4,787`, `OOS PF 1.8752`, `PF 1.0506`, `WF 2/4`) | `maxDrawdown` (`99.96%` / `40.08%` capped-3), fails `20 bps` cost | Redesign exit/cost efficiency; keep disabled |
| `range-breakout-retest` | `FAILED` | `false` | `false` | `5/7` | `overallPF` (`0.9932`), `maxDrawdown` (`49.39%`) | Archive / do not activate |
| `support-resistance-rejection` | `FAILED` | `false` | `false` | `4/7` | `overallPF` (`0.9579`), `WF 1/4`, `maxDrawdown` (`99.06%`) | Archive / do not activate |
| `trend-reversal-momentum` | `FAILED` | `false` | `false` | `2/7` | `PF 0.6955`, `OOS PF 0.3811`, `maxDrawdown` (`99.98%`) | Abandon / negative expectancy across costs |
| `volatility-expansion-breakout` | `INSUFFICIENT_SAMPLE` | `false` | `false` | `3/7` | `minTotalTrades` (`43 < 100`), `OOS PF 0.3462` | Collect longer history or abandon |
