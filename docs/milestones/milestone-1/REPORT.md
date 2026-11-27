# Milestone 1 Report — Infrastructure and Market Data Reliability

**Date (UTC):** `2026-11-27T23:12Z`  
**Status:** **Completed**  
**Acceptance Verdict:** **PASSED**

---

## 1. Starting State
- `BinanceUsdMProvider.fetchCandlesRange` paginated up to 1,000 pages with zero delay and ignored `x-mbx-used-weight-1m`.
- `ingestCrypto()` did not persist `provider:binance_usdm` health to `system_health`.
- `docker-compose.yml` still listed `TONUSDT` in default `CRYPTO_SYMBOLS`.
- `assessTimeframeCoverageHealth` skipped `missingCandlesEstimate` for `forex`.
- `pricePrecisionFor("XAG_USD")` returned `5` instead of `2`.
- `DashboardController.marketHealth()` did not report multi-timeframe readiness (`mtfContextReady`).

## 2. Work Completed
- Added adaptive `x-mbx-used-weight-1m` pacing (`50ms` / `250ms` / `1000ms`) and `closeMs > openMs` validation in `BinanceUsdMProvider.fetchCandlesRange`.
- Wired `provider:binance_usdm` health persistence (`ok` / `degraded` / `error`) into `ingestCrypto()`.
- Added weekend-adjusted `missingCandlesEstimate` for `forex` in `assessTimeframeCoverageHealth()`.
- Fixed `pricePrecisionFor("XAG_USD")` to return `2` (matching `forexPricePrecision`).
- Removed `TONUSDT` from `docker-compose.yml` `CRYPTO_SYMBOLS` defaults.
- Added `mtfContextReady` to `DashboardController.marketHealth()`.
- Added unit tests in `packages/market-data/src/providers.spec.ts` for forex missing-candle estimation and HTTP 418 non-retry behavior.

## 3. Files Changed
- `packages/market-data/src/index.ts`
- `packages/market-data/src/validation.ts`
- `packages/market-data/src/providers.spec.ts`
- `packages/core/src/index.ts`
- `apps/worker/src/ingestion.ts`
- `apps/api/src/dashboard.controller.ts`
- `docker-compose.yml`

## 4. Database Changes
- None (uses existing `system_health` and `instruments` tables).

## 5. Tests Run & Results
- `pnpm build`: **5/5 tasks passed**
- `pnpm typecheck`: **8/8 tasks passed**
- `pnpm --filter @signal-engine/market-data test -- --run`: **46 passed, 4 skipped** (live Twelve Data tests skipped per credential/paid-API restriction)
- `pnpm --filter @signal-engine/api test -- --run`: **37/37 passed**
- `pnpm --filter @signal-engine/worker test -- --run`: **43/43 passed**

## 6. Outstanding Problems & Known Limitations
- Staging containers (`signal-engine-staging-*`) are frozen on an older build and only poll 4/19 crypto symbols; live staging refresh requires owner authorization.
- `TWELVE_DATA_API_KEY` is not configured in staging; live Forex/metals ingestion remains unavailable until authorized.

## 7. Resource Impact
- Negligible; adaptive pacing reduces bursty Binance API weight usage during range fetches.
