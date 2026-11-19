# Phase 8: Research Infrastructure Audit

**Date:** 2026-11-19  
**Branch:** `feat/research-evidence-engine` (branched from `feat/research-validation-framework` @ `64563cf`, foundation `c14cd8d`)  
**Scope:** Complete audit of existing market-data, database, backtesting, strategy, ML, knowledge retrieval, API, worker, and promotion gate infrastructure.

---

## 1. Executive Summary

Signal Engine's research infrastructure spans a TypeScript monorepo (`packages/core`, `packages/database`, `packages/market-data`, `apps/api`, `apps/worker`) and a Python FastAPI research service (`services/research/signal_engine_research`). All four core research workstreams—backtesting & cost simulation, source-derived strategy hypothesis validation, multi-agent knowledge evaluation, and central research promotion gating—are implemented and verified against real staging data without duplicating existing engines.

All safety controls remain intact: `tradingExecution=false`, all 6 v1 technical strategies in `strategy_configs` are `enabled=false, approved=false`, `TONUSDT` is `enabled=false`, and production containers (`signal-engine-*-1`) and `se-pg-test` (`0.0.0.0:15532`) are untouched.

---

## 2. Existing Capabilities & Reused Services

| Component | Location | Capabilities & Reuse Status |
|---|---|---|
| **Market Data & Validation** | [validation.ts](file:///home/deploy/Signal-engine/packages/market-data/src/validation.ts), [providers.ts](file:///home/deploy/Signal-engine/packages/market-data/src/providers.ts) | `validateNormalizedCandle`, `normalizeCandles`, `findMissingCandles`, `isCandleStale`, `isForexMarketClosed` (`BinanceUsdMProvider`, `TwelveDataProvider`). |
| **Data Integrity & Regimes** | [data_integrity.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/data_integrity.py) | `validate_dataset()`, SHA-256 `compute_dataset_version()`, duplicate/gap/OHLC/timestamp/outlier checks, `classify_bar_regimes()`. |
| **Database Schema & Migrations** | [schema.ts](file:///home/deploy/Signal-engine/packages/database/src/schema.ts), [0013_research_validation_framework.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0013_research_validation_framework.sql), [research-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/research-repository.ts) | Migrations `0001..0013` applied in staging. Reuses `market_candles`, `strategy_configs`, `backtest_runs`, `trading_knowledge_*`, and adds `research_hypotheses`, `research_validation_runs`, `agent_evaluation_runs`, `research_promotion_decisions`. |
| **Backtesting Engine** | [backtest.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/backtest.py), [models.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/models.py), [api.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/api.py) | Market & limit fills, conservative stop-first same-candle ambiguity tracking (`ambiguous_bars`), gap-through-stop slippage, per-trade R/cost attribution, 4 cost scenarios (`optimistic`, `base`, `conservative`, `stress`), `chronological_split()`, and `purged_walk_forward()` with purge & embargo. |
| **Strategy Implementations** | [strategies.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/strategies.py), [source_strategies.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/source_strategies.py), [hypotheses.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/hypotheses.py), [validation.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/validation.py) | 6 v1 strategies (parity-tested) + 3 registered hypotheses (`CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`, `EMP-DAY-1`) with parameter sensitivity, cross-symbol, regime, and baseline comparisons. |
| **ML & Knowledge Retrieval** | `ml_models` table, [trading-knowledge.ts](file:///home/deploy/Signal-engine/packages/core/src/trading-knowledge.ts), [agent-evaluation.ts](file:///home/deploy/Signal-engine/packages/core/src/agent-evaluation.ts) | Hybrid lexical + 128-dim hash embedding RAG over 614 chunks, 627 visual assets, and conflict registry; `AgentEvaluationService` (`agent-eval-v1`, 14 cases). |
| **Promotion Gate & API/Dashboard** | [promotion-gate.ts](file:///home/deploy/Signal-engine/packages/core/src/promotion-gate.ts), [research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts), [docs.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/docs.controller.ts) | `ResearchPromotionGateService` (`PASS`/`FAIL`/`INSUFFICIENT_SAMPLE` with `autoActivateAllowed=false`), authenticated `/api/v1/research/*` endpoints, and 4 research sections in `/api/v1/dashboard`. |

---

## 3. Identified Limitations & Gaps

1. **Staging Container Image Lag:** Running containers in `/home/deploy/Signal-engine-staging` (`signal-engine-staging-api`, `signal-engine-staging-research`) were built prior to commit `fb506f2`, so `/api/v1/research/*` returns `404` on port `4401` until the isolated staging stack is rebuilt; however, migration `0013`, TypeScript tests, Python tests (`signal-engine-staging-research:local`), and staging DB records are all verified.
2. **Forex & Gold Historical Data:** 5 `twelve_data` instruments are enabled in `instruments`, but `0` Forex/Gold candles exist in `market_candles` (no Twelve Data backfill key configured in staging).
3. **`1d` Sample Depth:** Only `301` daily (`1d`) candles exist per symbol (`2026-01-22` to `2026-11-18`), yielding 15–39 trades on `1d` (below the 100-trade promotion threshold).
4. **Visual Chart Pixel Understanding:** `AgentEvaluationService` verifies visual asset metadata and page provenance (`visualReferenceAccuracy = 1.0`), but direct image pixel interpretation is unsupported (`visualImageUnderstandingSupported: false`).
