# 05 — Twelve Data and Forex/Metals Readiness

**Date (UTC):** `2026-11-28T05:56Z`  
**Status:** Code Ready; Credentials & Staging `FOREX_SYMBOLS` Incomplete

---

## 1. Instrument Registration & Metadata

All 5 intended Forex/metals instruments are registered in staging `instruments` under `provider = 'twelve_data'`, `market = 'forex'`, `enabled = true`, `available = true` (with `0` candles):
- `EUR_USD` (`price_precision = 5`)
- `GBP_USD` (`price_precision = 5`)
- `USD_JPY` (`price_precision = 3`)
- `EUR_JPY` (`price_precision = 3`)
- `XAU_USD` (`price_precision = 2`)

*(11 legacy `oanda_v20` rows exist with `enabled = false`.)*

---

## 2. Implementation & Configuration Audit

- **Symbol Normalization:** [packages/market-data/src/twelve-data.ts](file:///home/deploy/Signal-engine/packages/market-data/src/twelve-data.ts#L30-L38) (`toTwelveDataSymbol` / `fromTwelveDataSymbol`) converts `EUR_USD` <-> `EUR/USD` and validates against `SYMBOL_PATTERN`.
- **Quota & Schedule Controls:** [apps/worker/src/ingestion.ts](file:///home/deploy/Signal-engine/apps/worker/src/ingestion.ts#L16-L30) orders timeframes by priority (`1d, 4h, 1h, 15m, 5m, 1m`), enforces `FOREX_POLL_*_MINUTES` (`isDue`), caps `FOREX_MAX_REQUESTS_PER_RUN` (`5`), tracks `/api_usage` against `FOREX_DAILY_CREDIT_BUDGET` (`640`) minus `FOREX_CREDIT_SAFETY_MARGIN` (`80`), and never retries HTTP `429` (`TwelveDataError`).
- **Missing Credentials Reporting:** Without `TWELVE_DATA_API_KEY`, `ingestForex()` records `provider:twelve_data` as `degraded` (`state: "unconfigured"`, `reason: "TWELVE_DATA_API_KEY missing; forex ingestion skipped"`), matching live `system_health` and worker logs.
- **Staging Env Gap:** Inside `signal-engine-staging-worker-ingestion`, `FOREX_SYMBOLS` is currently set to `EUR_USD,GBP_USD` (2 symbols) instead of all 5 (`EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD`).

---

## 3. Owner Readiness Checklist

1. Provide `TWELVE_DATA_API_KEY` for staging (Checkpoint D).
2. Update staging `FOREX_SYMBOLS` to `EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD`.
3. Recreate `signal-engine-staging-worker-ingestion` and `signal-engine-staging-worker-scanner`.
4. Verify `provider:twelve_data` transitions to `ok` and `market_candles` populates without `429` errors.
