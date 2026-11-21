# 10 — Forex and Metals Integration Coverage

## 1. Staging Coverage Audit (`signal_engine_staging`)
All 5 Twelve Data Forex/metals instruments (`EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`) are `enabled=t, available=t` in `instruments`, and all 5 currently have **`0` candles** in `market_candles` (`UNAVAILABLE` in staging). `TONUSDT` (`binance_usdm`) remains `enabled=f, available=f` (`0` candles).

| Internal Symbol | Provider Symbol | Timeframes (`1m`–`1d`) | Candle Count | Latest Close | Status | Expected Cost / Warmup |
|---|---|---|---|---|---|---|
| `EUR_USD` | `EUR/USD` | `1m,5m,15m,1h,4h,1d` | `0` | `null` | `UNAVAILABLE` | 1 req/TF/run; 200+ bars warmup |
| `GBP_USD` | `GBP/USD` | `1m,5m,15m,1h,4h,1d` | `0` | `null` | `UNAVAILABLE` | 1 req/TF/run; 200+ bars warmup |
| `USD_JPY` | `USD/JPY` | `1m,5m,15m,1h,4h,1d` | `0` | `null` | `UNAVAILABLE` | 1 req/TF/run; 200+ bars warmup |
| `EUR_JPY` | `EUR/JPY` | `1m,5m,15m,1h,4h,1d` | `0` | `null` | `UNAVAILABLE` | 1 req/TF/run; 200+ bars warmup |
| `XAU_USD` | `XAU/USD` | `1m,5m,15m,1h,4h,1d` | `0` | `null` | `UNAVAILABLE` | 1 req/TF/run; 200+ bars warmup |

## 2. Adapter & Quota Verification
- `packages/market-data/src/twelve-data.spec.ts` passed offline interval mapping, symbol normalization, and quota parsing (`8/min`, `800/day`); `twelve-data.live.spec.ts` (`4` live tests) was skipped to preserve Twelve Data credits.
- `apps/worker/src/ingestion.ts` enforces `FOREX_DAILY_CREDIT_BUDGET=640`, `FOREX_REQUEST_DELAY_MS=8000` (7.5 req/min <= 8/min), and `FOREX_MAX_REQUESTS_PER_RUN=5`.
- Dashboard `/api/v1/dashboard/market-intelligence?symbol=EUR_USD` returns `liveAnalysis: null` honestly when zero closed candles exist.
