# 03 — Signal Intelligence & Quality Improvements

**Date (UTC):** `2026-11-27T23:20Z`

---

## 1. Deterministic Engine Verification

- **Market Regime (`packages/core/src/regime-engine-v2.ts`):** Evaluates `STRONG_UPTREND`, `WEAK_UPTREND`, `STRONG_DOWNTREND`, `WEAK_DOWNTREND`, `RANGING`, `TRANSITIONING`, volatility states (`VERY_LOW` through `EXTREME`), structure states, and participation states using causal closed-candle filtering (`closeTime <= evaluationTimestamp`).
- **Market Structure & Liquidity (`packages/core/src/market-structure.ts`):** Evaluates confirmed swing highs/lows, BOS, CHoCH, S/R clusters, supply/demand zones, liquidity sweeps (`EQH`, `EQL`, `PDH`, `PDL`, `PWH`, `PWL`), and candlestick patterns.
- **Multi-Timeframe (`packages/core/src/multi-timeframe.ts`):** Evaluates `1d`, `4h`, `1h`, `15m`, `5m`, `1m` with strict causal synchronization (`closeTime <= snapshotTimestamp`), outputting `STRONG_ALIGNMENT`, `PARTIAL_ALIGNMENT`, `COUNTERTREND_MOVEMENT`, `CONFLICTING_STRUCTURE`, `TRANSITIONAL`, or `INSUFFICIENT_EVIDENCE`.
- **Signal Quality & Risk Separation (`packages/core/src/risk.ts`, `packages/core/src/signal-ranking.ts`):** Risk validation (`assessSignalRisk`) independently rejects invalid stops, target ordering, insufficient costed R:R, and stale/invalid data. `rankSignals` never allows quality scores to override strategy approval or risk rejection, and never fabricates calibrated win probabilities.
- **Rejected Candidates Visibility (`apps/api/src/dashboard.controller.ts`):** `GET /api/v1/dashboard/signals` now supports `datasetType=REJECTED_CANDIDATE` / `includeRejected=true` to surface `strategy_rejections` with stage and rejection reasons.
