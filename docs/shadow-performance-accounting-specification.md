# Instrument Readiness & Shadow Accounting (Stages 5–7)

## Instrument Readiness (`GET /api/v1/intelligence/instrument-readiness`)
- **19 Crypto Perpetuals (`binance_usdm`):** `SHADOW_READY` (`4,301`–`12,436` candles each in `signal_engine_staging.market_candles`).
- **`TONUSDT` (`binance_usdm`):** `CONFIGURED` / `DISABLED_AND_UNAVAILABLE` (`enabled=false, available=false, candles=0`).
- **5 Forex/Metals (`twelve_data` — `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`):** `CONFIGURED` / `QUOTA_PROTECTED_UNAVAILABLE` (`0` candles; no paid credits spent).

## Accounting & Reporting (`packages/core/src/shadow-accounting.ts`)
- `computeShadowPerformance()` computes net expectancy, profit factor, average/median R, chronological max drawdown, losing streak, MAE, and MFE, strictly excluding open and `AMBIGUOUS_INTRABAR` signals from completed wins/losses.
- `reconcileShadowEvaluations()` verifies transition chain validity, monotonic timestamps, and state consistency.
- `buildShadowPeriodReport()` generates reproducible `daily` / `weekly` reports persisted in `shadow_reports` and exposed via `GET /api/v1/intelligence/shadow-reports`.
