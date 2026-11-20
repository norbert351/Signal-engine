# Signal Intelligence Integration Design (Stage 9)

**Date:** 2026-11-20  
**Modules:** [market-intelligence-snapshot.ts](file:///home/deploy/Signal-engine/packages/core/src/market-intelligence-snapshot.ts), [0014_market_intelligence_snapshots.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0014_market_intelligence_snapshots.sql)

---

## 1. Central Intelligence Snapshot (`intel-snap-v1`)
`buildMarketIntelligenceSnapshot()` synthesizes data quality, multi-timeframe alignment, market structure, liquidity sweeps, supply/demand zones, candlestick patterns, cross-market correlations, event risk, and optional AI research into an immutable, hash-identified snapshot (`snapshotId`). Deterministic intelligence states (`COMPLETE`, `PARTIAL`, `STALE`, `INVALID`, `INSUFFICIENT_DATA`) remain strictly independent of `aiStatus` (`AI_READY`, `AI_PENDING`, `AI_UNAVAILABLE`).

## 2. Deterministic Authority & Hard Blockers vs Advisory Warnings
`evaluateSignalWithIntelligence()` preserves deterministic `entry`, `stopLoss`, `targets`, and strategy authority:
- **Hard Blockers:** `instrument_unavailable`, `strategy_disabled`, `strategy_unapproved`, `quantitative_validation_failed`, `data_quality_stale|invalid|unavailable`, `intelligence_stale|invalid|insufficient_data`.
- **Advisory Warnings (Never Auto-Filter):** HTF directional conflict, `CONFLICTING_STRUCTURE`/`COUNTERTREND_MOVEMENT`, elevated/extreme event risk, and hypothetical cross-market exposure clusters.
