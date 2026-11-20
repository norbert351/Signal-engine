# Multi-Timeframe Validation Report (Stage 4)

**Date:** 2026-11-20  
**Module:** [multi-timeframe.ts](file:///home/deploy/Signal-engine/packages/core/src/multi-timeframe.ts) | **Tests:** [regime-mtf.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-mtf.spec.ts)

---

## 1. Verification Results

- **Zero Future Leakage Verified:** In `regime-mtf.spec.ts`, passing `100` daily candles where the final `10` bars have `closeTime > snapshotTimestamp` confirms `candleTimestamps["1d"] <= snapshotTimestamp`.
- **Conflict Visibility Verified:** Passing bullish `1d`/`4h`/`1h` alongside bearish `15m` produces `higherTimeframeBias = "BULLISH"`, `lowerTimeframeConfirmation = "DIVERGING"`, `structuralAlignment = "COUNTERTREND_MOVEMENT"`, and an explicit `15m` conflict message in `conflictingEvidence`.
- **Test Execution:** Verified via `pnpm --filter @signal-engine/core test` and `pnpm typecheck`.
