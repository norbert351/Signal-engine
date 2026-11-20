# Market Intelligence Gap Analysis (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/market-intelligence-enhancement`

---

## Classification Legend
`IMPLEMENTED_AND_VERIFIED` | `IMPLEMENTED_BUT_UNVERIFIED` | `PARTIALLY_IMPLEMENTED` | `MISSING` | `INCORRECT` | `NEEDS_RESEARCH` | `BLOCKED`

---

## 1. Stage 1 — Market Data Quality & Coverage

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-DATA-01` | OHLC & Boundary Validation | `PARTIALLY_IMPLEMENTED` | `packages/market-data/src/validation.ts` | Validates OHLC bounds, close>open, positive prices, volume >=0. Missing future-timestamp check and timeframe-boundary alignment check (`openTime % step`). | Add `validateCandleIntegrity()` with future-timestamp guard, interval boundary check, and unit tests. |
| `GAP-DATA-02` | Data-Quality State Machine & Coverage Matrix | `MISSING` | `packages/market-data/src/validation.ts`, `apps/worker/src/monitoring.ts` | Only boolean `isCandleStale` and `findMissingCandles` exist; no unified `HEALTHY / DELAYED / INCOMPLETE / STALE / INVALID / UNAVAILABLE` state or completeness %. | Implement `assessMarketDataQuality()` computing completeness %, longest gap, data age, invalid/duplicate counts, and deterministic quality state. |
| `GAP-DATA-03` | Historical Coverage Audit | `PARTIALLY_IMPLEMENTED` | `signal_engine_staging.market_candles` | Only 4 crypto symbols have `49,469` candles in staging DB; remaining 15 crypto & 5 forex symbols have 0 or partial staging coverage. | Audit actual DB coverage per `(symbol, timeframe)` and document in `docs/market-data-coverage-matrix.md`. |

## 2. Stage 2 — Technical Analysis & Market Structure

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-TA-01` | `analyzeMarketStructure()` Lookahead Initialization | `INCORRECT` | `packages/core/src/indicators.ts:273-302` | Initializes `currentTrend` from end-of-array `highs.at(-1)`/`lows.at(-1)` before looping `i=0..n-1`, and stamps `HH/HL/LH/LL` at pivot `index` instead of confirmation `index + right`. | Fix initialization to `"range"` (causal) and add `confirmedAtIndex` / `confirmedAtTime` (`index + right`) without breaking existing callers; add non-repainting tests. |
| `GAP-TA-02` | Liquidity Analysis (Sweeps, Equal Highs/Lows, PDH/PDL, PWH/PWL) | `MISSING` | `packages/core/src/indicators.ts` | No liquidity pool or sweep detection exists. | Add deterministic `detectLiquidityLevels()` and `detectLiquiditySweeps()` (wick sweep + close reclaim, explicit tolerance, confirmation timestamp). |
| `GAP-TA-03` | Supply/Demand Zones & Candlestick Patterns | `MISSING` | `packages/core/src/indicators.ts` | Only swing-cluster S&R (`supportResistance`) exists; no supply/demand zones with mitigation/invalidation, no pin bar / engulfing / inside-bar / displacement primitives. | Add `detectSupplyDemandZones()` and `detectCandlestickPatterns()` with context-only disclaimers and unit/replay tests. |
| `GAP-TA-04` | Stop-Loss Research Primitives | `NEEDS_RESEARCH` | `packages/core/src/risk.ts`, `services/research` | Fixed `1.5*ATR` or swing buffer; EmperorBTC stop-loss concepts not yet translated into isolated research primitives. | Document objective stop-loss primitives in `market-structure-implementation-specification.md` and evaluate via research without altering strategy engine defaults. |

## 3. Stage 3 — Market Regime Detection

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-REG-01` | Deterministic Market Regime Engine | `MISSING` | `packages/core/src/ai-engine.ts:423` (minimal 3-state event helper only) | No multi-input regime detector (`TRENDING_BULLISH`, `TRENDING_BEARISH`, `RANGING`, `CONSOLIDATING`, `VOLATILITY_EXPANSION`, `VOLATILITY_CONTRACTION`, `BREAKOUT`, `TRANSITIONING`, `UNCERTAIN`). | Implement `detectMarketRegime()` combining swing structure, EMA alignment/slope, ADX, ATR%, Bollinger squeeze, and recent BOS/CHoCH with evidence strength & invalidation conditions. |

## 4. Stage 4 — Multi-Timeframe Intelligence

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-MTF-01` | Synchronized Multi-Timeframe Engine | `MISSING` | `packages/core/src/strategies.ts:119-128` (single-HTF EMA check only) | No 1d/4h/1h/15m hierarchy, conflict surfacing, or snapshot timestamp synchronization. | Implement `analyzeMultiTimeframe()` enforcing closed-candle `closeTime <= snapshotTime` across `1d`, `4h`, `1h`, `15m` (plus optional `5m`/`1m`), surfacing conflicts & alignment states. |

## 5. Stage 5 — Cross-Market & Correlation Intelligence

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-XMK-01` | Cross-Market Correlation & Advisory Exposure | `MISSING` | None | No Pearson/Spearman rolling correlation, relative strength, or hypothetical correlated-exposure warnings exist. | Implement `analyzeCrossMarketRelationships()` with synchronized timestamps, sample sizes, rolling stability, and strict separation from user account exposure. |

## 6. Stage 6 — Event & News Intelligence

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-EVT-01` | News/Event Verification & Leakage Controls | `IMPLEMENTED_AND_VERIFIED` | `packages/core/src/news-intelligence.ts`, `event-intelligence.ts` | Source credibility tiers, syndication deduplication, zero-future-leakage windows, and `news_event_id`/`symbol` uniqueness are implemented and tested. | Preserve architecture; add audit & validation documentation and verify against market intelligence snapshots. |

## 7. Stage 7 — DeepSeek AI Integration

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-AI-01` | DeepSeek Provider & Live Verification | `MISSING` | `packages/core/src/ai-engine.ts:444-461` | `AiProviderRegistry` lacks `deepseek` provider and has no live HTTP client; `DEEPSEEK_API_KEY` is present in staging env but unused on this branch. | Add `deepseek` provider (`https://api.deepseek.com/chat/completions`, `deepseek-chat`, JSON mode, timeout, token/cost tracking, circuit breaker, deterministic fallback) and run minimal safe verification. |

## 8. Stage 8–11 — Central Intelligence, Signal Integration, Shadow Mode, DB & API

| ID | Area | Classification | Files / Modules | Current vs Expected Behaviour | Proposed Change & Tests |
|---|---|---|---|---|---|
| `GAP-INT-01` | Central Market Intelligence Snapshot Service | `PARTIALLY_IMPLEMENTED` | `packages/core/src/central-intelligence.ts` | Only correlates a `TechnicalSignalSnapshot` with news/events/knowledge; does not synthesize data quality, structure, regime, MTF, cross-market, and optional AI into a versioned `MarketIntelligenceSnapshot`. | Extend `CentralIntelligenceService` with `buildMarketIntelligenceSnapshot()` and deterministic intelligence states (`COMPLETE`, `PARTIAL`, `STALE`, `INVALID`, `INSUFFICIENT_DATA`, `AI_PENDING`, `AI_UNAVAILABLE`). |
| `GAP-SIG-01` | Signal Context & Hard Safety Blockers | `PARTIALLY_IMPLEMENTED` | `apps/worker/src/scanner.ts`, `central-intelligence.ts` | `scanner.ts` checks `complete` and `maxEntryAgeMs`, but does not attach `MarketIntelligenceSnapshot` context, hard data-quality blockers, or traceable explanation records. | Connect intelligence snapshots as context/hard-data-quality blockers without altering deterministic entry/SL/TP/strategy authority. |
| `GAP-SHD-01` | Historical Replay & Shadow Evaluation | `MISSING` | `services/research`, `packages/database/src/schema.ts` | No non-publishing shadow evaluation mode or component-level intelligence replay exists. | Implement historical replay validation + non-publishing shadow evaluation service & DB persistence. |
| `GAP-DB-01` | Persistence & Read-Only API Visibility | `PARTIALLY_IMPLEMENTED` | `packages/database/src/schema.ts`, `apps/api/src/intelligence.controller.ts` | Missing tables for `market_intelligence_snapshots`, `market_regime_observations`, `cross_market_relationships`, `shadow_signal_evaluations`; API lacks per-instrument regime/MTF/structure/cross-market/shadow endpoints. | Add reversible Drizzle migration `0014_market_intelligence_snapshots.sql` and read-only endpoints in `IntelligenceController`. |
