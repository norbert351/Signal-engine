# Market Intelligence Current Architecture (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/market-intelligence-enhancement`

---

## 1. Monorepo & Service Topology

| Layer | Package / App | Key Files | Current Responsibility |
|---|---|---|---|
| Market Data | `packages/market-data` | `providers.ts`, `twelve-data.ts`, `validation.ts`, `http.ts` | Binance USD-M & Twelve Data REST clients, OHLC validation, forex weekend gap/staleness checks |
| Core Quant & Intel | `packages/core` | `index.ts`, `indicators.ts`, `strategies.ts`, `risk.ts`, `central-intelligence.ts`, `ai-engine.ts`, `news-intelligence.ts`, `event-intelligence.ts`, `trading-knowledge.ts` | Deterministic indicators, 6 technical strategies, `scoreOpportunity` (`quality-v1`), 7D evidence fusion, news/event normalization, knowledge retrieval, AI validation & fallback |
| Database | `packages/database` | `schema.ts`, `intelligence-repository.ts`, `ingestion-repository.ts`, `scanner-repository.ts`, `research-repository.ts` | PostgreSQL + Drizzle ORM (`0001`–`0013` migrations), candles, signals, events, AI runs, knowledge pack, research runs |
| Workers | `apps/worker` | `ingestion.ts`, `backfill.ts`, `scanner.ts`, `intelligence-worker.ts`, `monitoring.ts`, `backtests.ts`, `paper-tracker.ts` | BullMQ scheduled jobs: candle ingestion, strategy scanning, news/event processing, health & freshness monitoring |
| API | `apps/api` | `intelligence.controller.ts`, `signals.controller.ts`, `instruments.controller.ts`, `research.controller.ts`, `health.controller.ts` | NestJS REST API (`/api/v1/...`), read-only signal/intelligence endpoints, admin-guarded triggers |
| Research | `services/research` | `backtest.py`, `data_integrity.py`, `engine.py`, `strategies.py`, `validation.py`, `job_runner.py` | Python FastAPI + detached job runner (`2.0.0-portfolio-integrity`), purged walk-forward, cost scenarios |

---

## 2. Current Data Flow

1. **Ingestion (`worker-ingestion`):** Polls Binance USD-M (`crypto_perpetual`) and Twelve Data (`forex`, credit-budgeted) -> `validateNormalizedCandle` -> `market_candles` (`is_complete=true` for closed bars).
2. **Scanning (`worker-scanner`):** Reads `350` recent candles per `(instrument, timeframe)` -> checks `complete` and `maxEntryAgeMs`/`maxTrendAgeMs` -> evaluates enabled strategies (currently `0` enabled) -> `validateRisk` -> `scoreOpportunity` -> `signal_records`.
3. **News & Events (`worker-intelligence` / `intelligence-worker.ts`):** Normalizes news/events -> `FastProcessingLayer` (Layer 1) -> `AiProviderRegistry.runLayer2Analysis` (currently `deterministic_fallback` unless `customInvoker` supplied) -> `DeterministicValidationLayer` -> `ai_analyses` / `news_events` / `economic_events`.
4. **Central Fusion (`CentralIntelligenceService`):** `correlateTechnicalSignal` fuses a `TechnicalSignalSnapshot` with `NormalizedNewsArticle[]`, `NormalizedGlobalEvent[]`, and `TradingKnowledgeService` into `SignalFusionContext` (`dimensions`, `alignmentStatus`, `recommendation`) without modifying `entry`, `stopLoss`, or `targets`.
