# Module 1: Market Intelligence

**Module:** [nextgen-market-intelligence.ts](file:///home/deploy/Signal-engine/packages/core/src/nextgen-market-intelligence.ts)  
**Authoritative Dependencies:** Composes [data-integrity.ts](file:///home/deploy/Signal-engine/packages/core/src/data-integrity.ts), [regime-intelligence.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-intelligence.ts), and [mtf-structure.ts](file:///home/deploy/Signal-engine/packages/core/src/mtf-structure.ts) without duplicating engines.

## Implemented Capabilities
- **Unified `NextGenMarketConditionSnapshot`:** Captures `dataIntegrityScore`, `regime` (10-regime taxonomy), `regimeConfidence`, `regimeDurationBars`, `trendDirection`, `trendStrengthAdx`, `trendAccelerating`, `volatilityState` (`COMPRESSION`/`NORMAL`/`EXPANSION`/`SHOCK`), `volatilityPercentile`, `momentumState`, `structureState`, `relativeVolume`, `volumePriceDisagreement` (candle-only), `higherTimeframeAgreement`, `timeframeDisagreement`, and `sourceTimestamp`.
- **Causal Change-Point Detection (`detectCausalChangePoint`):** Uses a rolling log-return variance ratio strictly over bars `<= T` (`>= 2.5` or `<= 0.35`), flagging `changePointWarning` as contextual evidence without generating directional signals or introducing lookahead.
- **Data-Integrity Gate:** Stale or invalid data sets `dataBlocked = true` and `regime = "UNCLASSIFIED"`.
