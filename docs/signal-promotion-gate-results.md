# Signal Promotion Gate Results (Stage 9)

**Date:** 2026-11-20  
**Thresholds (`DEFAULT_PROMOTION_THRESHOLDS`):** `minTotalTrades >= 100`, `minOosTrades >= 30`, `oosNetExpectancy > 0`, `oosProfitFactor >= 1.15`, `overallProfitFactor >= 1.0`, `maxDrawdown <= 20%`, `walkForwardPositiveRatio >= 0.50`

| Strategy | Gate Decision | Failed Gates | Current DB Status |
|---|---|---|---|
| `ema-trend-pullback` | **FAILED** | `maxDrawdown` (`69.39%` > `20%`) | `enabled=false, approved=false` |
| `range-breakout-retest` | **FAILED** | `minTotalTrades` (`34`), `minOosTrades` (`15`), `minOverallProfitFactor` (`0.8685`) | `enabled=false, approved=false` |
| `support-resistance-rejection` | **FAILED** | `maxDrawdown` (`41.41%` > `20%`) | `enabled=false, approved=false` |
| `market-structure-continuation` | **FAILED** | `maxDrawdown` (`63.38%` > `20%`) | `enabled=false, approved=false` |
| `trend-reversal-momentum` | **FAILED** | `minOosNetExpectancy`, `minOosProfitFactor`, `minOverallProfitFactor`, `maxDrawdown`, `walkForwardStability` | `enabled=false, approved=false` |
| `volatility-expansion-breakout` | **FAILED** | `minTotalTrades`, `minOosTrades`, `minOosNetExpectancy`, `minOosProfitFactor`, `minOverallProfitFactor`, `walkForwardStability` | `enabled=false, approved=false` |

**Result:** `0 / 6` strategies passed promotion gates. All strategies remain disabled and unapproved.
