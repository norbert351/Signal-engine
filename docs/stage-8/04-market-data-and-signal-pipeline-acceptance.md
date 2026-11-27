# 04 — Market Data and Signal Pipeline Acceptance (Phase E)

**Date (UTC):** `2026-11-27T23:39Z`

---

## 1. Live Staging Market Data Coverage (`signal-engine-staging-postgres`)

| Universe | Count | Observed Staging Status |
|---|---|---|
| **Crypto Fresh (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`)** | 4 / 19 | Fresh across all 6 timeframes (`1m`–`1d`, latest `2026-11-27T23:29–23:34Z`), 0 incomplete rows persisted |
| **Crypto Stale (15 symbols: `ADA`, `APT`, `ARB`, `AVAX`, `BCH`, `DOGE`, `DOT`, `LINK`, `LTC`, `NEAR`, `OP`, `SUI`, `TRX`, `UNI`, `XRP`)** | 15 / 19 | Frozen at `2026-11-20T07:44:59Z` (`15m`/`1h`/`4h`/`1d`), **0 `1m` & `5m` candles** (staging ingestion container only polls 4 symbols) |
| **`TONUSDT`** | 1 | **Disabled & Unavailable** (`enabled=f, available=f`, `0` candles, blocked in code & `docker-compose.yml`) |
| **Forex & Metals (`EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`)** | 5 / 5 | `enabled=t`, **`0` candles** (`TWELVE_DATA_API_KEY` not configured; live ingestion unverified) |
| **`XAG_USD`** | Metadata only | Present in `pricePrecisionFor` / `forexPricePrecision` (`2`), **not** in `instruments` table |

---

## 2. Market Data & Pipeline Acceptance Verification

- **Incomplete Candle Exclusion:** `persistNormalizedCandles` (`packages/database/src/ingestion-repository.ts`) filters `rows.filter(r => r.complete)`; Binance & Twelve Data adapters set `complete: closeMs < now`.
- **Binance Weight Pacing & Provider Health:** Verified in `packages/market-data/src/index.ts` & `apps/worker/src/ingestion.ts` (`46 passed, 4 live skipped` in `@signal-engine/market-data`).
- **Signal Generation & Risk Validation:** Verified across `packages/core` (`130/130 passed`) and `tests/parity/compare.mjs` (`6/6 PARITY_OK`, 96 fixtures, 0 material differences).
  - LONG & SHORT deterministic entry/SL/TP calculations verified.
  - Stale/missing candles block signal publication (`processScan` & `assessSignalRisk`).
  - Disabled strategies (`0/6` enabled) cannot publish live signals.
  - AI non-interference verified (`evaluateSignalWithIntelligence` returns `preservedLevels` verbatim).
- **Forex & Metals:** Tested via deterministic fixtures (`packages/market-data/src/providers.spec.ts`, `twelve-data.spec.ts`); **live Twelve Data ingestion remains unverified** until `TWELVE_DATA_API_KEY` is authorized.
