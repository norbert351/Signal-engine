# 11 — Implemented Changes and Justification

All changes were strictly scoped to fixing existing integration gaps and adding evidence-backed opt-in intelligence filters, with **zero** new tables, migrations, external providers, or strategy families:

1. **`packages/core/src/market-intelligence-snapshot.ts`:**
   - Added causal `regimeV2` (`detectMarketRegimeV2`) and `btcCandles` cross-market (`analyzePairRelationship`) computation into `buildMarketIntelligenceSnapshot`.
   - Added non-blocking structure (`primaryStructure.trend` / recent `CHOCH_UP` or `CHOCH_DOWN`), opposing liquidity rejection sweep, and `regimeV2` extreme-volatility advisory warnings in `evaluateSignalWithIntelligence`.
2. **`packages/core/src/signal-pipeline.ts`:**
   - Added optional `btcCandles` and `knowledgeService` (`TradingKnowledgeService`) to `evaluateStrategyWithIntegrity`, attaching read-only `knowledgeContext` (grounded citations, matched rules, and source conflicts) without altering deterministic levels or eligibility.
3. **`apps/worker/src/scanner.ts`:**
   - Wired `loadKnowledgePackFromDb` -> `TradingKnowledgeService` (with `null` fallback) into `runShadowEvaluationCycle`, persisting `knowledgeStatus`, `knowledgeCitations`, `knowledgeRules`, and `knowledgeConflicts` in shadow evaluation `explanation`.
4. **`packages/core/src/htf-alpha-engine.ts`:**
   - Added opt-in `intelligenceOptions` (`enableStructureFilter`, `enableMtfFilter`, `enableCrossMarketFilter`, `minStopDistancePct`) to `evaluateHtfHypothesesAt4hBar`, preserving 100% of the frozen baseline when omitted.
5. **Unit Tests:**
   - Added causal opt-in filter test in `packages/core/src/htf-alpha-engine.spec.ts`.
   - Added snapshot/knowledge/advisory test in `packages/core/src/signal-pipeline.spec.ts`.
