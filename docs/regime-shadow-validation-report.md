# Regime Shadow Validation Report (Stage 10)

**Date:** 2026-11-20  
**Pipeline:** [scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts) (`runShadowEvaluationCycle`), [market-intelligence-snapshot.ts](file:///home/deploy/Signal-engine/packages/core/src/market-intelligence-snapshot.ts), [regime-engine-v2.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.ts)

---

## 1. Shadow Observation Integration & Evidence Separation

1. **Causal Regime Snapshot Recording:** `runShadowEvaluationCycle()` builds a causal `MarketIntelligenceSnapshot` at `latestEntry.closeTime` (filtering `closeTime <= snapshotTimestamp`) and persists it to `market_intelligence_snapshots` before evaluating any strategy.
2. **Preservation of Staging Shadow Evidence:** All `37` existing `shadow_signal_evaluations` rows in `signal_engine_staging` remain intact (`0` overwritten, `0` fabricated candles).
3. **Separation of Historical Backtests vs Forward Shadow:** Historical specialization experiments (`specialization_experiments`) are stored separately from live shadow evaluations (`shadow_signal_evaluations`, `strategy_signals`) and exposed via separate read-only API routes (`/api/v1/research/specialization-experiments` vs `/api/v1/research/regime-shadow-summary`).
4. **Safety:** All 6 original strategies and all new research variants remain `enabled=false` and `approved=false`.
