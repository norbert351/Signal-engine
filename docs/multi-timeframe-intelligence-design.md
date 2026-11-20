# Multi-Timeframe Intelligence Design (Stage 4)

**Date:** 2026-11-20  
**Module:** [multi-timeframe.ts](file:///home/deploy/Signal-engine/packages/core/src/multi-timeframe.ts)

---

## 1. Timeframe Hierarchy & Synchronization

- **Hierarchy:** `1d` (broad market direction & major structure) -> `4h` (primary structural context) -> `1h` (intermediate trend & setup development) -> `15m` (local structure & setup confirmation), plus optional `5m`/`1m` supplementary context.
- **Strict Synchronization:** Every timeframe stream is filtered via `onlyClosedCandles(raw).filter(c => c.closeTime <= snapshotTimestamp)` so unfinished bars or future HTF bars can never leak into a lower-timeframe snapshot.

## 2. Conflict Surfacing & Alignment States

`analyzeMultiTimeframe()` (`mtf-v1`) computes independent `TimeframeSnapshot`s and classifies `structuralAlignment` as:
- `STRONG_ALIGNMENT`, `PARTIAL_ALIGNMENT`, `COUNTERTREND_MOVEMENT`, `CONFLICTING_STRUCTURE`, `TRANSITIONAL`, or `INSUFFICIENT_EVIDENCE`.
- Preserves exact `candleTimestamps` and `dataFreshness` per timeframe, surfaces `conflictingEvidence` (e.g., `1d` vs `4h` or `15m` countertrend), and never converts alignment into an automatic trade signal.
