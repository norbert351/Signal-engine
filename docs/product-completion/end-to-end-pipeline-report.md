# End-to-End Signal Pipeline Report

## 1. Pipeline Architecture & Data Flow
```
Binance USD-M (19 active crypto perpetuals; TONUSDT disabled; 1m, 5m, 15m, 1h, 4h, 1d)
  -> BinanceUsdMProvider (packages/market-data/src/index.ts): closed-candle enforcement (complete: closeMs < now)
  -> Candle Validation (packages/market-data/src/validation.ts): deduplication, gap & stale detection
  -> Ingestion Worker (apps/worker/src/ingestion.ts): persists complete candles only
  -> BullMQ Queues (apps/worker/src/queues.ts): Redis error listener + defaultJobOptions (3 attempts, exp backoff)
  -> Scanner & Shadow Cycle (apps/worker/src/scanner.ts):
       1. Deterministic indicator & regime calculation
       2. Strategy evaluation + FROZEN_STRATEGY_ELIGIBILITY_REGISTRY
       3. Risk & hypothetical sizing (assessSignalRisk, computeInitialRisk, computePositionSizing)
       4. Optional AI explanation (DeepSeek w/ schema & price-hallucination guard + deterministic fallback)
       5. Atomic signal & transition persistence -> Dashboard API & UI -> Outcome Tracker
```

## 2. Implemented Improvements
- Added Redis `error` event listener and bounded `defaultJobOptions` (`attempts: 3`, exponential backoff `5000ms`, `removeOnComplete: 100`, `removeOnFail: 500`) to all core BullMQ queues in `apps/worker/src/queues.ts`.
- Wired `computeInitialRisk` and `computePositionSizing` (`FIXED_RISK_PCT`, `$10,000` reference capital, `1%` risk, `actualUserAccountExposureKnown: false`) into `processScan()` in `apps/worker/src/scanner.ts`.
- Added deterministic end-to-end integration test suite `packages/core/src/e2e-pipeline.spec.ts` (**3/3 tests passed**).
