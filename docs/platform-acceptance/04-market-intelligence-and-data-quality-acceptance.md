# 04 — Market Intelligence and Data Quality Acceptance (Area 3)

**Verdict:** **PASS WITH LIMITATIONS**

## 1. Instrument & Timeframe Verification
- **Crypto Universe**: 19 active Binance USD-M perpetuals configured; `TONUSDT` verified `enabled=f, available=f` in `signal_engine_staging` and explicitly blocked (`400 BadRequestException`) in `GET /api/v1/dashboard/market-intelligence?symbol=TONUSDT`.
- **Forex & Metals**: `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD` mapped to `twelve_data` / `forex`. When zero closed candles exist, `marketIntelligence` returns `liveAnalysis: null` honestly without fabricating coverage.
- **Timeframes & Causality**: `15m`, `1h`, `4h`, and `1d` closed candles drive `buildMarketIntelligenceSnapshot`, `supportResistance`, `computeTrendDiagnostics`, and `detectMarketRegimeV2`.
- **Defect Remediated**: Added `.filter((row) => row.isComplete)` in `toCoreCandles` ([dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts)) and regression-tested incomplete candle rejection in [platform-acceptance.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/platform-acceptance.spec.ts).

## 2. Limitations
- Live Twelve Data API tests (`packages/market-data/src/twelve-data.live.spec.ts`, 4 tests) were skipped to preserve Twelve Data API credits.
- Live staging `system/health` reported `candles` as `degraded` (`staleSymbols: 15`, `forexMarketClosed: true`) at inspection time due to staging ingestion cadence/market hours.
