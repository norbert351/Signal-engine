# 01 — Platform Development Architecture Audit (Phase A)

- **Branch:** `research/htf-a2-final-verification`
- **Base Commit:** `1216713`
- **Active Protected Experiments:**
  - `EXP-08-FORWARD-SHADOW-V1`: `RUNNING`, `b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`
  - `EXP-09-HTF-A2-BFG-SHADOW-V1`: `RUNNING`, `f97254aabcaeb0b8`, `started_at = 2026-11-21 21:18:53.815+00`

## 1. Existing Functionality Inventory
- **Core (`packages/core`):**
  - Market intelligence: `analyzeMarketStructure`, `analyzeLiquidity`, `detectCandlestickPatterns`, `detectMarketRegimeV2`, `analyzeMultiTimeframe`, `analyzePairRelationship`, `buildMarketIntelligenceSnapshot`, `TradingKnowledgeService`.
  - Strategies & engines: `CORE_STRATEGY_REGISTRY` (6 v1 strategies), `HTF_HYPOTHESIS_SPECS` (12 HTF hypotheses + canonical `HTF_A2_BFG_FROZEN_SPEC`), `EXP08_FROZEN_SPEC`, `EXP09_FROZEN_SPEC`.
  - Risk & validation: `assessSignalRisk`, `simulateTradeOutcome` (`outcome-v3`), `simulateClusterAwarePortfolio`, `analyzeTradeDependence`, `runRollingWalkForward`, `evaluateQualificationMaturity`, `computeSequentialConfidenceSequence`.
- **Database (`packages/database`):**
  - 95 tables across 20 SQL migrations (`0001`–`0020`).
  - Repositories for signals, shadow evaluations (`shadow_signal_evaluations`, `strategy_signals`, `strategy_rejections`), forward shadow (`research_forward_experiments`, `research_forward_signals`, `research_forward_audit_logs`), intelligence (`market_intelligence_snapshots`, `market_regime_observations`, `cross_market_relationships`), news/events, and knowledge (`trading_knowledge_*`).
- **API (`apps/api`):**
  - NestJS `/api/v1` with 13 controllers: `health`, `signals`, `instruments`, `strategies`, `backtests`, `paper-trades`, `system`, `docs`, `news`, `events`, `event-trading`, `intelligence`, `research`.
  - Existing `research.controller.ts` already exposes `/research/forward-shadow/experiments/:id/*` (`status`, `signals`, `rejections`, `outcomes`, `performance`, `clusters`, `regimes`, `data-quality`, `reconciliation`, `audit`).
  - Existing `intelligence.controller.ts` already exposes `/intelligence/snapshots`, `/regimes`, `/cross-market`, `/shadow-evaluations`, `/shadow-summary`, `/data-quality`, `/shadow-jobs`, `/shadow-lifecycle/:id`, `/shadow-reports`, `/knowledge/*`.
- **Frontend:**
  - No Next.js app exists; `apps/api/src/docs.controller.ts` currently serves a minimal inline HTML snippet at `/api/v1/dashboard`.

## 2. Gaps & Integration Plan
1. **Backend Read Models (`Phase B`):**
   - Add `DashboardController` (`/api/v1/dashboard/overview`, `/api/v1/analytics/performance`, `/api/v1/analytics/risk`, `/api/v1/notifications`) as strictly **read-only** aggregation endpoints reusing existing database tables and `@signal-engine/core` accounting/dependence helpers without running historical backtests on load.
   - Enrich `GET /api/v1/strategies` and `GET /api/v1/strategies/:id` (or add `/api/v1/dashboard/strategies` + `/api/v1/dashboard/strategies/:id` and `/api/v1/dashboard/signals` + `/api/v1/dashboard/signals/:id`) so all v1 strategies, HTF hypotheses, and frozen `BFG_SL_MIN15__R6` are visible with strict historical-vs-prospective separation, and never auto-enabled/auto-approved.
2. **Frontend Terminal (`Phase C–G`):**
   - Serve a lightweight, zero-bloat institutional dark-mode SPA at `/api/v1/dashboard` (avoiding a heavy Next.js dev/build server on a VPS with `3.1 GiB` available RAM and `3.2 MiB` free swap).
   - 9 views: `Overview`, `Signals` (+ Signal Detail), `Strategies` (+ Strategy Detail), `Market Intelligence`, `Analytics`, `Research Lab`, `Experiments` (+ dedicated `EXP-09` view), `Notifications`, `Settings`.

## 3. Risks & Mitigations
- **VPS Memory Pressure:** Zero new heavyweight frameworks or background daemons; compiled TypeScript + static/modular UI served by existing NestJS API.
- **Experiment Isolation:** Zero writes to `research_forward_experiments`, `research_forward_signals`, `research_forward_audit_logs`, or `strategy_configs` from dashboard endpoints.
- **Data Integrity:** Unresolved/ambiguous outcomes are explicitly separated from resolved win/loss metrics; historical backtests and prospective shadow observations are never merged into a single metric.
