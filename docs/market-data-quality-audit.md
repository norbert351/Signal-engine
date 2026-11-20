# Market Data Quality Audit (Stage 1)

**Date:** 2026-11-20  
**Branch:** `feat/market-intelligence-enhancement`

---

## 1. Provider Audit

### 1.1 Binance USD-M (`packages/market-data/src/index.ts`)
- **Connectivity & Auth:** Public REST endpoints (`/fapi/v1/klines`, `/fapi/v1/exchangeInfo`); no trading credentials required.
- **Rate Limiting & Retries:** `fetchWithRetry` handles transient HTTP/network failures; `ingestCrypto()` spaces timeframe requests (`INGESTION_REQUEST_DELAY_MS`, default `50ms`).
- **Timestamp & Incomplete Candle Handling:** Maps open/close timestamps to UTC `Date` and marks the currently forming bar `complete: closeTime < Date.now()`.
- **Universe Governance:** `TONUSDT` remains `enabled=false, available=false` in staging PostgreSQL.

### 1.2 Twelve Data (`packages/market-data/src/twelve-data.ts`)
- **Connectivity & Auth:** Read-only `/time_series`, `/symbol_search`, `/api_usage` with `TWELVE_DATA_API_KEY`; URL secret redaction (`redactSecrets`).
- **Quota & Pacing:** `ingestForex()` checks `/api_usage`, enforces `FOREX_DAILY_CREDIT_BUDGET=640` with `FOREX_CREDIT_SAFETY_MARGIN=80`, caps `FOREX_MAX_REQUESTS_PER_RUN=5`, prioritizes `1d -> 4h -> 1h -> 15m -> 5m -> 1m`, and never retries HTTP `429`.
- **Market Closures & Timezones:** `parseTwelveDataTime` anchors `1day` date-only labels at UTC midnight; `isForexMarketClosed()` suppresses false staleness/gap alerts between Friday `21:00 UTC` and Sunday `22:00 UTC`.

---

## 2. Candle Integrity & Data-Quality State Machine

Implemented in `packages/market-data/src/validation.ts`:
- `validateCandleIntegrity()`: enforces finite positive OHLC, `high >= max(open,close,low)`, `low <= min(open,close,high)`, `closeTime > openTime`, non-negative volume, future-timestamp rejection (`openTime <= now + futureTolerance`), and intraday crypto timeframe boundary alignment (`openTime % intervalMs === 0`).
- `assessMarketDataQuality()`: classifies every `(symbol, provider, timeframe)` into `HEALTHY`, `DELAYED`, `INCOMPLETE`, `STALE`, `INVALID`, or `UNAVAILABLE`, reporting `completenessPct`, `missingCandleCount`, `duplicateCount`, `invalidCount`, `incompleteCount`, `longestGapCandles`, and `dataAgeMs` without fabricating or interpolating missing candles.
