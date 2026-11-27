# 01 — Prioritized Gap Register

**Date (UTC):** `2026-11-27T23:16Z`  
**Branch:** `ops/final-deployment-signoff`

---

## Priority 1 — High Impact (Safe Autonomous Implementation)

1. **Market Data Health Service & `TONUSDT` Ingestion Exclusion**
   - **Gap:** `apps/worker/src/ingestion.ts`, `scanner.ts`, and `backfill.ts` still include `TONUSDT` in default `cryptoSymbols`. `ingestForex()` skips `updateInstrumentMetadata()` and does not persist Twelve Data quota/budget state to `system_health`. `apps/api/src/dashboard.controller.ts` `liveMarkets()` does not expose data age, missing candles, provider status, historical coverage, or signal eligibility.
   - **Fix:** Exclude `TONUSDT` from active ingestion/scanner/backfill; persist Twelve Data metadata & quota state in `ingestForex()`; build a shared `MarketDataHealthService` / repository summary exposing per-instrument & per-timeframe freshness, data age, missing candles, historical coverage, provider status, ingestion errors, and signal eligibility.

2. **Paper Tracker Intrabar Ambiguity Alignment (`outcome-v3`)**
   - **Gap:** `apps/worker/src/paper-tracker.ts` silently resolves same-candle stop + target collisions as stop-first instead of recording ambiguity when bar order cannot be established.
   - **Fix:** Detect same-bar stop + target collisions in `paper-tracker.ts`, attempt lower-timeframe (`1m`/`5m`) resolution when available, and otherwise mark `AMBIGUOUS` / `AMBIGUOUS_INTRABAR` with audit event instead of assuming an arbitrary order.

3. **AI Market Research Integration in `/dashboard/market-intelligence`**
   - **Gap:** `apps/api/src/dashboard.controller.ts` `marketIntelligence()` does not call `runMarketResearchAiAnalysis()` (cached + singleflight + `persistSignalAiRun`), leaving `deepseek-research.ts` disconnected from the Market Intelligence view.
   - **Fix:** Wire cached, singleflight, DB-audited `runMarketResearchAiAnalysis()` into `/dashboard/market-intelligence` with strict deterministic fallback when `DEEPSEEK_API_KEY` is absent/unavailable.

4. **Public News Feed Polling Adapter in `intelligence-worker.ts`**
   - **Gap:** `apps/worker/src/intelligence-worker.ts` processes `news-ingestion` jobs only if items are manually pushed; no RSS/Atom/JSON feed fetcher exists.
   - **Fix:** Implement a safe, rate-limited, timeout-bounded public feed fetcher (`fetchPublicNewsFeeds`) for official central bank / SEC / Binance / financial RSS feeds with deduplication and prompt-injection sanitization, wired behind opt-in configuration.

5. **Dashboard UI Completion (`apps/api/src/dashboard.ui.ts`)**
   - **Gap:** Missing dedicated **Market Scanner** view; Signal Discovery omits **Rejected Candidates**; Signal Detail lacks a price/level SVG chart; Market Intelligence, Research, and System Monitoring dump raw JSON `<pre>` instead of structured tables/cards.
   - **Fix:** Add **Market Scanner** view backed by `/dashboard/market-health` + regime/MTF scanner data; add Rejected Candidates toggle in Signal Discovery; add SVG price + Entry/SL/TP chart in Signal Detail; render structured Regime/MTF/News/AI cards in Market Intelligence and structured Worker/Queue/Provider/AI Cost cards in System Monitoring.

6. **Turbo Env Passthrough (`turbo.json`)**
   - **Gap:** `TEST_DATABASE_URL` is not listed in `passThroughEnv` in `turbo.json`.
   - **Fix:** Add `passThroughEnv: ["TEST_DATABASE_URL"]` to `turbo.json`.

---

## Priority 2 — Owner-Gated / External Dependency (Prepared Only, Not Executed)

1. **Staging Forex / Metals Live Ingestion (`TWELVE_DATA_API_KEY`)**
   - Requires owner authorization to recreate staging `worker-ingestion` / `worker-monitor` with `TWELVE_DATA_API_KEY` and `FOREX_SYMBOLS=EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD`.
2. **EXP-08 Resource Preflight Patch Activation**
   - Requires `OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh`.
3. **Production Deployment, `main` Merge, Strategy Activation**
   - Strictly prohibited without owner authorization.
