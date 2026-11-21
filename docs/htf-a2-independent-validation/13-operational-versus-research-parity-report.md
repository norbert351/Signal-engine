# 13 — Operational Versus Research Parity Report

Audited `packages/core/src/signal-pipeline.ts`, `packages/core/src/market-intelligence-snapshot.ts`, `packages/core/src/htf-alpha-engine.ts`, and `apps/worker/src/scanner.ts`:
- **Causal Integrity:** Both research (`htf-alpha-engine.ts`) and operational (`signal-pipeline.ts` / `scanner.ts`) strictly enforce `complete === true` and `closeTime <= evaluationTimestamp`.
- **Snapshot & Knowledge Parity:** `buildMarketIntelligenceSnapshot` now computes `regimeV2` and `btcCandles` cross-market relationship; `evaluateStrategyWithIntegrity` and `runShadowEvaluationCycle` attach read-only `TradingKnowledgeService` context without altering deterministic levels or eligibility.
- **Outcome & Cost Parity:** Both use `simulateTradeOutcome` (`outcome-v3`) and `cost-v2-20bps`.
- **Identified Parity Nuance:** `run_stage_b_optimization_validation.mjs` included `!shockFeat.btcLedShock` alongside `btcRegime4h.trendState !== "STRONG_UPTREND"` (`333` trades), whereas `htf-alpha-engine.ts` uses `btcRegime4h.trendState !== "STRONG_UPTREND"` (`334` trades) without coupling to `crash-cluster.ts`. Both are documented and preserved.
