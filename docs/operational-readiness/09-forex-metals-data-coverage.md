# 09 — Forex and Metals Data Coverage

## 1. Staging Coverage Audit (`signal_engine_staging`)
Queried `instruments` joined with `market_candles` for all `market = 'forex'` instruments:
- **`EUR_USD`** (`twelve_data`): `enabled=t`, `available=t`, **`0` candles** (`Unavailable` in staging)
- **`GBP_USD`** (`twelve_data`): `enabled=t`, `available=t`, **`0` candles** (`Unavailable` in staging)
- **`USD_JPY`** (`twelve_data`): `enabled=t`, `available=t`, **`0` candles** (`Unavailable` in staging)
- **`EUR_JPY`** (`twelve_data`): `enabled=t`, `available=t`, **`0` candles** (`Unavailable` in staging)
- **`XAU_USD`** (`twelve_data`): `enabled=t`, `available=t`, **`0` candles** (`Unavailable` in staging)
- **`TONUSDT`** (`binance_usdm`): `enabled=f`, `available=f`, **`0` candles** (`Disabled`)

## 2. Adapter, Quota & Ingestion Policy
- Inspected [twelve-data.ts](file:///home/deploy/Signal-engine/packages/market-data/src/twelve-data.ts) & [ingestion.ts](file:///home/deploy/Signal-engine/apps/worker/src/ingestion.ts):
  - `TWELVE_DATA_INTERVAL`: `1m->1min, 5m->5min, 15m->15min, 1h->1h, 4h->4h, 1d->1day`.
  - Quota controls: `FOREX_DAILY_CREDIT_BUDGET=640` (vs 800/day free-tier cap), `FOREX_REQUEST_DELAY_MS=8000` (7.5 req/min <= 8/min), `FOREX_MAX_REQUESTS_PER_RUN=5`, and `planCap - used` check before fetching.
  - `packages/market-data/src/twelve-data.spec.ts` passed offline adapter/mapping/quota tests; `twelve-data.live.spec.ts` (`4` live tests) was skipped to preserve Twelve Data credits.
- Dashboard (`GET /api/v1/dashboard/market-intelligence?symbol=EUR_USD`) returns `liveAnalysis: null` honestly when zero closed candles exist.
