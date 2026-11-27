# 02 — Market Data Infrastructure Audit (Area A)

**Files Audited:**
- `packages/market-data/src/index.ts`, `http.ts`, `twelve-data.ts`, `validation.ts`, `providers.spec.ts`
- `packages/core/src/index.ts`
- `packages/database/src/ingestion-repository.ts`, `system-repository.ts`
- `apps/worker/src/ingestion.ts`, `backfill.ts`, `scanner.ts`
- `apps/api/src/dashboard.controller.ts`
- `docker-compose.yml`

---

## 1. What Is Working

1. **HTTP Retry & Timeout (`packages/market-data/src/http.ts:1-8`):** `fetchWithRetry` retries up to 3 times with `AbortSignal.timeout`, exponential backoff (`500 * 2^(attempt-1)` capped at 8s), respects `retry-after` up to 15s, and does not retry non-429 4xx responses (including HTTP 418).
2. **Binance USD-M Normalization (`packages/market-data/src/index.ts:42-176`):** Validates symbol/interval/limit, computes `complete: closeMs < now`, and filters incomplete candles in `persistNormalizedCandles` (`ingestion-repository.ts:76`).
3. **Twelve Data Credit Protection (`packages/market-data/src/twelve-data.ts:93-293`, `apps/worker/src/ingestion.ts:96-118`):** Sets `retryOn429=false`, redacts `apikey=` in errors, and checks `/api_usage` against `FOREX_DAILY_CREDIT_BUDGET` and `FOREX_CREDIT_SAFETY_MARGIN`. Missing `TWELVE_DATA_API_KEY` marks `provider:twelve_data` as `degraded` without spending credits.
4. **Gap Detection (`packages/market-data/src/validation.ts:34-66`):** `findMissingCandles` detects missing timestamps and skips forex weekend closures (`isForexMarketClosed`).

---

## 2. Defects & Gaps Found

| ID | Severity | Location | Finding |
|---|---|---|---|
| MD-01 | **High** | `packages/market-data/src/index.ts:133-172` | `BinanceUsdMProvider.fetchCandlesRange` loops up to 1,000 pages (`limit=1500`) with zero inter-page delay and never reads `x-mbx-used-weight-1m` headers, risking IP rate-limit bans during catch-up/backfill. |
| MD-02 | **High** | `apps/worker/src/ingestion.ts:57-68` | `ingestCrypto` never records `provider:binance_usdm` health status to `system_health` (unlike `ingestForex` for `provider:twelve_data`). `DashboardController.marketHealth()` (`dashboard.controller.ts:475`) therefore defaults `binance_usdm` to `"healthy"` even during outages. |
| MD-03 | **High** | `apps/worker/src/ingestion.ts:44-46` | Regular ingestion only fetches forward from `latestCandleTime + 1`. Historical or mid-series candle gaps are never detected or auto-repaired. |
| MD-04 | **Medium** | `docker-compose.yml:161,174` | `CRYPTO_SYMBOLS` default env var still includes `TONUSDT`, while worker code (`ingestion.ts:7`, `backfill.ts:13`, `scanner.ts:76`) strips it at module load (making the per-symbol `TONUSDT` guards inside `ingestCrypto`/`processScan` dead code). |
| MD-05 | **Medium** | `packages/market-data/src/validation.ts:318-321` | `assessTimeframeCoverageHealth` only computes `missingCandlesEstimate` when `market === "crypto_perpetual"`, returning `0` for all `forex` instruments even when intraday gaps exist. |
| MD-06 | **Medium** | `packages/core/src/index.ts:101-110` | `pricePrecisionFor` uses hardcoded regex heuristics instead of persisted `instruments.pricePrecision`, and omits `XAG_USD` (returns `5` instead of `2` from `forexPricePrecision`). |
| MD-07 | **Medium** | `apps/api/src/dashboard.controller.ts:513-515` | `marketHealth()` marks an instrument `eligibleForSignalGeneration: true` if **any single** timeframe in `["15m","1h","4h","1d"]` is eligible, even if higher-timeframe context (`4h`/`1d`) is `STALE` or `UNAVAILABLE`. |
| MD-08 | **Low** | `packages/market-data/src/twelve-data.ts:219` | `1d` `cappedEnd` uses UTC midnight while `parseTwelveDataTime` (`:66-78`) treats `1d` as exchange-local date anchored to UTC midnight. |
| MD-09 | **Info** | Staging environment | Staging `system_health` reports `candles` `degraded`: 15/19 crypto symbols stale because staging ingestion only polls 4 symbols (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`). |

---

## 3. Missing Tests

- `fetchWithRetry` (HTTP 429 `retry-after`, 5xx backoff, timeout, HTTP 418 non-retry).
- `BinanceUsdMProvider.fetchCandlesRange` pagination, weight throttling, and outage error propagation.
- `ingestCrypto` and `ingestForex` unit/integration tests for outage/quota/metadata persistence.
- `assessTimeframeCoverageHealth` for `forex` missing candle estimation.
