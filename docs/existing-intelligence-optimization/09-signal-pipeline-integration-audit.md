# 09 — Signal Pipeline Integration Audit

## 1. Operational Signal Pipeline (`signal-pipeline.ts` & `scanner.ts`)
Verified stages in `evaluateStrategyWithIntegrity`:
1. `MARKET_OBSERVATION`: Closed-candle enforcement, `STALE`/`INVALID`/`UNAVAILABLE` rejection.
2. `EVENT_DETECTION`: `detectCanonicalMarketEvents` causal event registration.
3. `SETUP_DETECTION`: `evaluateStrategy` deterministic strategy evaluation.
4. `DEDUPLICATION` & `REENTRY_POLICY`: `checkEventConsumptionEligibility` + `evaluateReentryPolicy`.
5. `QUANTITATIVE_VALIDATION`: `validateSignalLevels` (`R:R >= minRewardRisk`).
6. `INTELLIGENCE_VALIDATION`: `buildMarketIntelligenceSnapshot`.
7. `RISK_VALIDATION`: `assessSignalRisk` (costed R:R, max stop distance, data quality).
8. `ELIGIBILITY`: Strategy enabled/approved gate + `SHADOW_CANDIDATE` persistence.

## 2. Gaps Identified & Fixed in Stage B
- **Gap 1:** `buildMarketIntelligenceSnapshot` did not compute `detectMarketRegimeV2` or `crossMarket` (BTC pair relationship). **Fixed** in `packages/core/src/market-intelligence-snapshot.ts`.
- **Gap 2:** `evaluateSignalWithIntelligence` ignored `primaryStructure`, `liquidity`, and `regimeV2` extremes. **Fixed** by adding non-blocking advisory warnings for opposing structure trend, recent opposing `CHOCH_UP`/`CHOCH_DOWN`, opposing liquidity rejection sweeps, and `EXTREME` v2 volatility.
- **Gap 3:** `evaluateStrategyWithIntegrity` and `runShadowEvaluationCycle` (`scanner.ts`) did not invoke `TradingKnowledgeService`. **Fixed** by passing optional `knowledgeService` safely (with `RAG_UNAVAILABLE` fallback) and recording grounded `knowledgeStatus`, `knowledgeCitations`, `knowledgeRules`, and `knowledgeConflicts` in shadow evaluation `explanation`.
