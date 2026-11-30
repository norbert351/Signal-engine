# 05. Intelligence and Continuous Validation Integration

**Modules:** `packages/core/src/nextgen-continuous-validation.ts` (`evaluateDegradationFromTradeEvidence`), `packages/core/src/trade-clustering-and-stats.ts` (`evaluateClusterAdjustedRegimeStats`)  
**Status:** Implemented & Tested  

- `evaluateDegradationFromTradeEvidence()` composes `replayChronologicalEquity()`, `computeClusterAdjustedStatistics()`, and `detectStrategyDegradation()` directly from chronological `ResearchTradeEvidence` (`TRAIN`/`VAL` baseline vs `OOS` window).
- `evaluateClusterAdjustedRegimeStats()` downgrades any regime bucket with `< 15` trades, `< 5` clusters, or `effectiveSampleSize < 15` to `INSUFFICIENT_EVIDENCE`.
- `autoRetrainAllowed: false`, `autoPromotionAllowed: false`, `tradingExecution: false` preserved throughout.
