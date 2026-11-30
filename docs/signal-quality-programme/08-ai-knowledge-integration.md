# Phase 7: AI & Trading Knowledge-Base Integration

**Module:** [ai-kb-guard.ts](file:///home/deploy/Signal-engine/packages/core/src/ai-kb-guard.ts)  
**Tests:** [signal-quality-programme.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-quality-programme.spec.ts) (`enforceAiReadOnlyGuard`)

## Controls Enforced
- **Traceable Source Attribution:** Every AI explanation requires non-empty `sourceDocument` and `pageOrChunkRef` (`wade-fx-setups`, `candlestick-trading-bible`, `emperorbtc-manual`, `emperorbtc-stop-loss`, `rayner-reversal`, `smart-money-concepts`, `emperorbtc-strategy-image`), plus `knownDisagreement` and `implementationStatus` (`IMPLEMENTED` vs `ADVISORY_ONLY`).
- **Deterministic Authority Guard:** `enforceAiReadOnlyGuard()` mathematically strips any AI-proposed overrides to `entryPrice`, `stopLoss`, `takeProfit`, `setupQualityScore`, `calibratedProbability`, `rejectionReasons`, or `qualificationStatus`, preserving deterministic outputs even if AI fails or attempts an override.
- **Budget & Provider Posture:** DeepSeek remains primary with deterministic fallback; no new paid API providers or budget increases introduced.
