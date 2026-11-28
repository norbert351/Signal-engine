# 02 — Crypto Market-Data Coverage Investigation

**Date (UTC):** `2026-11-28T05:55Z`  
**Database:** `signal_engine_staging` (`instruments`: 36 total rows; `market_candles`: 172,890+ rows)

---

## 1. Root Cause of 15 Stale Crypto Symbols

- **DB Registry:** All **19** intended crypto perpetual symbols are registered in `instruments` with `provider = 'binance_usdm'`, `enabled = true`, `available = true`. `TONUSDT` is `enabled = false`, `available = false` (`0` candles).
- **Runtime Configuration Mismatch:** Inside `signal-engine-staging-worker-ingestion`, `CRYPTO_SYMBOLS` is explicitly set to only 4 symbols: `BTCUSDT,ETHUSDT,BNBUSDT,SOLUSDT` (whereas production has all 20 symbols with `TONUSDT` filtered out at runtime).
- **Code Default vs Staging Override:** [apps/worker/src/ingestion.ts](file:///home/deploy/Signal-engine/apps/worker/src/ingestion.ts#L7) and [apps/worker/src/scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts#L76) default to all 19 symbols if `CRYPTO_SYMBOLS` is unset, but the staging environment override restricts runtime ingestion to 4 symbols.
- **Global Provider Health:** `ingestCrypto()` computes `provider:binance_usdm` health globally over the configured `cryptoSymbols` (`symbols: 4, errorCount: 0, symbolFailures: 0` -> `ok`), so the 15 unsubscribed symbols never trigger an error.
- **Historical Backfill Masking:** The 15 stale symbols each have `4,301` candles (`15m`: 1,499, `1h`: 1,499, `4h`: 999, `1d`: 304, `1m`: **0**) from a Nov 20 backfill, giving the appearance of historical data without live ingestion.

---

## 2. All 19 Enabled Crypto Symbols (+ TONUSDT)

| Symbol | DB Enabled | Runtime `CRYPTO_SYMBOLS` | Latest Candle (`UTC`) | Freshness | `1m` | `15m` | `1h` | `4h` | `1d` | Last Attempt / Error | Probable Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `BTCUSDT` | `true` | Configured | `2026-11-28 05:54:59.999` | **FRESH** | 16,054 | 3,764 | 2,380 | 1,134 | 312 | `05:55:15Z` / None | Active live ingestion |
| `ETHUSDT` | `true` | Configured | `2026-11-28 05:54:59.999` | **FRESH** | 16,053 | 3,764 | 2,380 | 1,134 | 312 | `05:55:15Z` / None | Active live ingestion |
| `BNBUSDT` | `true` | Configured | `2026-11-28 05:54:59.999` | **FRESH** | 16,053 | 3,764 | 2,380 | 1,134 | 312 | `05:55:15Z` / None | Active live ingestion |
| `SOLUSDT` | `true` | Configured | `2026-11-28 05:54:59.999` | **FRESH** | 16,053 | 3,764 | 2,380 | 1,134 | 312 | `05:55:15Z` / None | Active live ingestion |
| `XRPUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `DOGEUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `ADAUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `LINKUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `AVAXUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `LTCUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `DOTUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `TRXUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `SUIUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `NEARUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `APTUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `ARBUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `OPUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `UNIUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `BCHUSDT` | `true` | **Not configured** | `2026-11-20 07:44:59.999` | **STALE** | 0 | 1,499 | 1,499 | 999 | 304 | Not attempted / None | Omitted from staging `CRYPTO_SYMBOLS` |
| `TONUSDT` | `false` | Excluded | `NULL` | **DISABLED** | 0 | 0 | 0 | 0 | 0 | Filtered at runtime | Intentionally disabled (`available=false`) |

---

## 3. Configuration & Rate-Limit Assessment

- **Intentional vs Intended Scope:** The 4-symbol staging `CRYPTO_SYMBOLS` was a temporary staging resource-reduction setting, not the intended 19-symbol staging scope.
- **Required Change:** Update staging `.env` `CRYPTO_SYMBOLS` to the 19-symbol list (excluding `TONUSDT`) and recreate `signal-engine-staging-worker-ingestion` and `signal-engine-staging-worker-scanner` (requires owner authorization).
- **Rate-Limit & Resource Implications:** `ingestSymbol()` fetches 6 timeframes per symbol with `INGESTION_REQUEST_DELAY_MS` (default `50ms`), plus an initial 8-day catch-up range (`2026-11-20` to `2026-11-28`, including `1m` bars) on first activation, increasing Binance USD-M REST weight ~4.75x (`19/4`) and adding transient ingestion CPU/DB write load.
