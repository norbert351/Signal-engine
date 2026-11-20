# Market Intelligence Baseline Audit (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/market-intelligence-enhancement` (branched from `research/wade-conditional-edge-validation` at `dc15ab4`)  
**Scope:** End-to-end inspection of Signal Engine TypeScript monorepo (`apps/api`, `apps/worker`, `packages/core`, `packages/database`, `packages/market-data`), Python research service (`services/research`), PostgreSQL staging database (`signal_engine_staging`), and Docker runtime.

---

## 1. Repository & Runtime State Verified

- **Git State:** Clean working tree on `feat/market-intelligence-enhancement` (`dc15ab4`). Production `origin/main` is untouched.
- **Typecheck & Unit Tests (TypeScript):** `pnpm typecheck` (`8/8` tasks) and `pnpm test` (`8/8` tasks, including `35/35` worker tests) pass.
- **Research Service Tests (Python):** `pytest -q` inside `signal-engine-staging-research:local` passes `59/59` tests (`13.72s`).
- **Docker Topology:**
  - Production containers (`signal-engine-*`) are running and untouched.
  - Isolated staging containers (`signal-engine-staging-*`) are healthy (`API` on `127.0.0.1:4401->4400`, `research`, `postgres`, `redis`, `worker-*`).
  - `se-pg-test` is running on `0.0.0.0:15532->5432` (untouched).
  - Host resources: `7.8 GiB` RAM (`~3.1 GiB` available), `96 GiB` disk (`30 GiB` free, `70%` used).

---

## 2. Safety & Governance Baseline Verified

Querying `signal-engine-staging-postgres` (`instruments`, `strategy_configs`, `market_candles`):
- **Crypto Universe:** `20` rows in `instruments` (`19` `enabled=true, available=true`; `TONUSDT` is `enabled=false, available=false`).
- **Forex & Metals Universe:** `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD` are `enabled=true, available=true` for `twelve_data` (alongside legacy disabled rows from prior provider seeds).
- **Strategies:** All `6` seeded technical strategies (`ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `market-structure-continuation`, `trend-reversal-momentum`, `volatility-expansion-breakout`) have `enabled=false, approved=false`.
- **Execution Mode:** `tradingExecution=false` (read-only signal-generation architecture; no exchange order execution).
- **Staging Candle Coverage:** `49,469` candles across `4` instruments (`BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `SOLUSDT`) in `signal_engine_staging.market_candles`.

---

## 3. Baseline Component Findings Summary

1. **Market Data (`packages/market-data`, `apps/worker/src/ingestion.ts`):**
   - `BinanceUsdMProvider` and `TwelveDataProvider` exist with credit-aware forex polling (`FOREX_DAILY_CREDIT_BUDGET=640`, `FOREX_CREDIT_SAFETY_MARGIN=80`).
   - `validation.ts` validates OHLC bounds, non-negative volume, close > open time, deduplicates by `openTime`, detects missing candles (`findMissingCandles` with forex weekend closure awareness), and checks staleness (`isCandleStale`).
   - **Gaps:** No timeframe-boundary alignment check (`openTime % intervalMs`), no future-timestamp rejection, no unified per-symbol/timeframe `HEALTHY | DELAYED | INCOMPLETE | STALE | INVALID | UNAVAILABLE` state machine, and no persisted data-quality/coverage metrics.
2. **Technical Analysis & Market Structure (`packages/core/src/indicators.ts`):**
   - Deterministic `sma`, `emaSeries`, `rsi`, `macd`, `trueRange`, `atr`, `adx`, `bollinger`, `vwap`, `volumeSma`, `relativeVolume`, `findSwings`, `supportResistance`, `analyzeMarketStructure`, `isRangeBound`, `atrPercent`, `trendFromEma` exist.
   - **Critical Defect Found:** `analyzeMarketStructure()` (`indicators.ts:273-284`) initializes `currentTrend` from the end-of-array `trend` (`highs.at(-1)`, `lows.at(-1)`) before looping from `i = 0`—introducing **lookahead initialization** on early `BOS`/`CHOCH` events. Furthermore, `HH`/`HL`/`LH`/`LL` events are stamped with pivot index/time rather than confirmation index/time (`index + right`).
   - **Missing Primitives:** Liquidity sweeps (equal highs/lows, PDH/PDL, PWH/PWL, sweep rejection vs continuation), supply/demand zones with deterministic invalidation, candlestick patterns (pin bar, engulfing, inside/outside bar, displacement), internal vs external structure, and protected highs/lows.
3. **Market Regime, Multi-Timeframe & Cross-Market Intelligence:**
   - **Missing:** No dedicated deterministic `MarketRegimeService`, no synchronized `MultiTimeframeAnalysisService`, and no `CrossMarketIntelligenceService` (Pearson/Spearman rolling correlations, relative strength, advisory exposure warnings).
4. **News, Events & Knowledge (`packages/core/src/news-intelligence.ts`, `event-intelligence.ts`, `trading-knowledge.ts`, `central-intelligence.ts`):**
   - Solid foundation: source credibility tiers, syndication deduplication (`titleFingerprint`, `contentHash`), zero-future-leakage event impact windows, 7-dimension `EvidenceDimensions` (`evidence-7d-v1`), and grounded `TradingKnowledgeService`.
5. **DeepSeek AI Integration (`packages/core/src/ai-engine.ts`):**
   - `AiProviderRegistry` currently lists `deterministic_fallback`, `openai`, `gemini`, `anthropic`—**DeepSeek (`deepseek`) is missing** from `packages/core/src/ai-engine.ts` on this branch (even though `DEEPSEEK_API_KEY` and `AI_PROVIDER` are configured in staging env). No live HTTP invocation exists in `AiProviderRegistry.runLayer2Analysis` without a `customInvoker`.
6. **Database & API (`packages/database/src/schema.ts`, `apps/api/src/intelligence.controller.ts`):**
   - Existing tables cover `intelligence_reports`, `intelligence_evidence`, `market_event_correlations`, `signal_context_records`, and `trading_knowledge_*`.
   - **Missing:** Dedicated versioned snapshot tables for market intelligence (`market_intelligence_snapshots`, `market_regime_observations`, `market_structure_events`, `cross_market_relationships`, `shadow_signal_evaluations`) and read-only API endpoints for regime/MTF/structure/cross-market/shadow views.
