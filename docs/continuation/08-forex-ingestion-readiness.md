# 08 — Forex and Metals Ingestion Readiness

**Date (UTC):** `2026-11-27T18:00Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Current Staging State

- Inspected `signal-engine-staging-worker-ingestion` (read-only):
  - `TWELVE_DATA_API_KEY` length is `0` (empty string in running container).
  - `FOREX_SYMBOLS` in running container is `EUR_USD,GBP_USD` (missing `USD_JPY`, `EUR_JPY`, `XAU_USD`).
- Staging database `0` forex candles remain untouched; no container was recreated and no live/paid ingestion was started.

---

## 2. Configuration, Precision, Scheduling & Safety Verification

- **Docker Compose (`docker-compose.yml`):**
  - `worker-ingestion` and `worker-monitor` require `TWELVE_DATA_API_KEY: ${TWELVE_DATA_API_KEY:?set TWELVE_DATA_API_KEY}`.
  - Default `FOREX_SYMBOLS` in `docker-compose.yml` and `.env.example` is `EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD` (mapping to Twelve Data wire symbols `EUR/USD`, `GBP/USD`, `USD/JPY`, `EUR/JPY`, `XAU/USD` via `toTwelveDataSymbol`).
- **Forex Price Precision (`apps/worker/src/ingestion.ts`):**
  - `ingestForex()` uses `forexPricePrecision(symbol)` from `@signal-engine/market-data` (`JPY` pairs -> `3`, `XAU_USD` -> `2`, standard FX -> `5`).
- **Scheduling & Quota Protection (`apps/worker/src/ingestion.ts`):**
  - `FOREX_INGEST_INTERVAL_MS` defaults to `300000` (5 min), ordered by `FOREX_PRIORITY = ["1d", "4h", "1h", "15m", "5m", "1m"]`.
  - Per-timeframe poll intervals (`FOREX_POLL_*_MINUTES`): `1d=1440`, `4h=240`, `1h=60`, `15m=30`, `5m=360` (compose) / `60` (code default), `1m=720` (compose) / `120` (code default).
  - Pre-flight `/api_usage` check enforces `FOREX_DAILY_CREDIT_BUDGET=640` and `FOREX_CREDIT_SAFETY_MARGIN=80`.
  - Per-run cap `FOREX_MAX_REQUESTS_PER_RUN=5` with `FOREX_REQUEST_DELAY_MS=8000` (<= 7.5 req/min, respecting the 8 req/min limit).
  - HTTP `429` / quota errors abort the loop immediately (`quotaExhausted: true`, no retry storm in `TwelveDataProvider.request`).
- **Missing Candle Handling:**
  - Initial run fetches `300` candles per due series; incremental runs fetch from `latestCloseTime + 1`.
  - `monitoring.ts` marks `1m` and `5m` forex timeframes as `FOREX_BEST_EFFORT_TIMEFRAMES` and suppresses stale alerts when `isForexMarketClosed(now)` is true.

---

## 3. Owner-Gated Staging Activation Procedure (DO NOT RUN WITHOUT AUTHORIZATION)

1. Verify `.env` (staging) contains a valid `TWELVE_DATA_API_KEY` (never echo or log it) and `FOREX_SYMBOLS=EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD`.
2. Recreate only the staging ingestion and monitor containers with the updated env:
   ```sh
   docker compose -p signal-engine-staging --env-file .env.staging up -d --no-deps --force-recreate worker-ingestion worker-monitor
   ```
3. Verify env presence without printing the secret:
   ```sh
   docker exec signal-engine-staging-worker-ingestion sh -c 'echo "TWELVE_DATA_API_KEY_LEN=${#TWELVE_DATA_API_KEY} FOREX_SYMBOLS=$FOREX_SYMBOLS"'
   ```
4. Monitor `worker-ingestion` logs for `/api_usage` budget output and verify candles populate for `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`.
