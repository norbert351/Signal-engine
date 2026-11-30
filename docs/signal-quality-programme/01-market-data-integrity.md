# Phase 1: Market-Data Integrity

**Module:** [data-integrity.ts](file:///home/deploy/Signal-engine/packages/core/src/data-integrity.ts)  
**Tests:** [signal-quality-programme.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-quality-programme.spec.ts) (`assessMarketDataIntegrity`, `assessCrossTimeframeConsistency`)

## Implemented Controls
- **Completed-Candle & Timestamp Verification:** Rejects `complete === false` and `closeTime > nowMs`; tracks `unalignedTimestamps` (`openTime % periodMs !== 0`).
- **Continuity & Deduplication:** Sorts ascending by `openTime`, counts `outOfOrderCount`, deduplicates `duplicateTimestamps`, and counts `missingBarsCount`.
- **OHLC & Anomaly Detection:** Rejects non-finite/non-positive/out-of-bounds OHLC; flags `priceJumpAnomalyCount` (`|close - prevClose| / ATR(14) > 6.0`) and `volumeAnomalyCount` (`z > 4.5`).
- **Measurable Quality Score (`0..100`):** Decomposed into `completenessScore` (`0..25`), `integrityScore` (`0..25`), `continuityScore` (`0..20`), `freshnessScore` (`0..20`), and `anomalyScore` (`0..10`), plus deterministic `snapshotHash`.
- **Hard Blocking:** `blockSignalGeneration = true` on `INSUFFICIENT_CLOSED_CANDLES`, `STALE_MARKET_DATA`, or `INVALID_OHLC_DETECTED`.
- **Cross-Timeframe Consistency:** `assessCrossTimeframeConsistency` verifies constituent LTF high/low bounds against closed HTF bars.
