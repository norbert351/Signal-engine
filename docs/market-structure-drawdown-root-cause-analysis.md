# Market-Structure Drawdown Root-Cause Analysis (Stage 2)

**Date:** 2026-11-20  
**Strategy:** `market-structure-continuation` v1 (`5,825` uncapped trades)

## 1. Root Cause 1 — Overlapping Same-BOS & Same-Symbol Signal Stacking
- `evaluateMarketStructureContinuation()` triggers on `barsSinceBreak = 0..6` (up to `7` consecutive bars per BOS event), producing `maxConcurrency = 275` (`avgConcurrency = 92.2`) across `19` correlated crypto symbols.
- **Deduplicating by `bos.time` (`dedupeBosOnly`):** Drops trades from `5,825` to `2,126` (`PF 1.1797`, `DD 97.32%`, `maxConcurrency = 126`).
- **Enforcing `1 open position per symbol` + `BOS deduplication` (`dedupeBosAndOnePerSymbol`):** Drops trades to `770` and **collapses performance to `PF 0.9054`, `avgNetR -0.0589R`, `compReturn -40.67%`, `DD 76.28%`**.

## 2. Concurrency Cap Scenarios
| Scenario | Trades | Rejected | PF | Avg Net R | Comp Return | Max DD | OOS PF | WF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `unlimited` | `5,825` | `0` | `1.2751` | `+0.1546R` | `+446,318.74%` | `99.89%` | `2.3833` | `2/4` |
| `cap10` | `822` | `5,003` | `0.8841` | `-0.0716R` | `-48.27%` | `80.83%` | `1.5994` | `1/4` |
| `cap7` | `590` | `5,235` | `0.8995` | `-0.0617R` | `-33.95%` | `68.60%` | `1.6599` | `2/4` |
| `cap5` | `426` | `5,399` | `0.8842` | `-0.0718R` | `-29.04%` | `58.85%` | `1.6001` | `2/4` |
| `cap3` | `260` | `5,565` | `0.8843` | `-0.0715R` | `-18.81%` | `37.16%` | `1.4251` | `2/4` |
| `cap2` | `173` | `5,652` | `0.9558` | `-0.0268R` | `-6.01%` | `21.30%` | `1.5239` | `2/4` |
| `cap1` | `89` | `5,736` | `0.8811` | `-0.0768R` | `-7.37%` | `15.98%` | `1.3589` | `1/4` |
| `onePerSymbol` | `824` | `5,001` | `0.9410` | `-0.0366R` | `-31.38%` | `74.82%` | `1.5086` | `2/4` |
| `dedupeBosAndOnePerSymbol` | `770` | `5,055` | `0.9054` | `-0.0589R` | `-40.67%` | `76.28%` | `1.4442` | `2/4` |
| `dedupeBosOnePerSymCap3` | `257` | `5,568` | `0.9623` | `-0.0224R` | `-7.70%` | `31.60%` | `1.4357` | `2/4` |

## 3. Stop-Loss Clustering
- Out of `3,003` stop-loss exits, `2,653` (`88.3%`) occurred within `1 hour` of another stop-loss, `2,825` (`94.1%`) within `4 hours`, and `2,982` (`99.3%`) within `24 hours`.
- **Conclusion:** The apparent `PF 1.2751` edge in `unlimited` is an **overlapping-signal multiplication artifact** across correlated altcoins; once non-overlapping portfolio constraints are enforced, `market-structure-continuation` has negative net expectancy (`PF 0.88–0.96`).
