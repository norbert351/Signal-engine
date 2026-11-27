# 02 — Market Data Infrastructure Repair

**Date (UTC):** `2026-11-27T23:20Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Fixes Implemented

1. **`TONUSDT` Ingestion, Scanner & Backfill Exclusion**
   - Removed `TONUSDT` from default `cryptoSymbols` / `crypto` lists in `apps/worker/src/ingestion.ts`, `apps/worker/src/scanner.ts`, and `apps/worker/src/backfill.ts`.
   - Added explicit runtime guards in `ingestCrypto()`, `processScan()`, and `runBackfillJob()` so `TONUSDT` is never fetched, scanned, or backfilled even if passed via `CRYPTO_SYMBOLS` or `backfill_progress`.
2. **Forex / Metals Metadata & Quota Persistence (`apps/worker/src/ingestion.ts`)**
   - `ingestForex()` now performs best-effort `fetchInstrumentMetadata()` + `updateInstrumentMetadata()` once per unverified instrument (preserving credits when already verified).
   - `ingestForex()` now persists Twelve Data quota/budget state (`dailyUsage`, `planDailyLimit`, `remainingBudget`, `dueSeries`, `spentCreditsThisRun`, `state`) to `system_health` (`provider:twelve_data`) on unconfigured, exhausted, rate-limited, and healthy runs.
3. **Shared Market Data Coverage Health Service (`packages/market-data/src/validation.ts`, `packages/database/src/system-repository.ts`, `apps/api/src/dashboard.controller.ts`)**
   - Added `marketDataCoverageSummary()` SQL aggregate query in `packages/database/src/system-repository.ts` (per-instrument, per-timeframe `latest`, `oldest`, `candles`, `incompleteCandles`, `enabled`, `available`, `pricePrecision`, `verifiedAt`).
   - Added deterministic `assessTimeframeCoverageHealth()` in `packages/market-data/src/validation.ts` computing `dataAgeMs`, `dataAgeSeconds`, `expectedCandlesEstimate`, `missingCandlesEstimate`, `qualityState`, and `eligibleForSignalGeneration`.
   - Exposed `GET /api/v1/dashboard/market-health` in `apps/api/src/dashboard.controller.ts`.

---

## 2. Owner-Gated Forex Staging Activation Procedure (NOT EXECUTED)

No `TWELVE_DATA_API_KEY` was configured and `0` Twelve Data credits were consumed. To activate Forex/metals ingestion in staging when authorized:
1. Ensure `.env.staging` has `TWELVE_DATA_API_KEY` and `FOREX_SYMBOLS=EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD`.
2. Recreate staging ingestion & monitor containers:
   `docker compose -p signal-engine-staging --env-file .env.staging up -d --no-deps --force-recreate worker-ingestion worker-monitor`
