# Historical Data Coverage & Integrity Report

**Date:** 2026-11-19  
**Source Database:** `signal-engine-staging-postgres` (`signal_engine_staging`)  
**Validator:** `validate_dataset()` & `classify_bar_regimes()` ([data_integrity.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/data_integrity.py))

---

## 1. Universe & Provider Status

| Market | Provider | Total Instruments | Enabled | Staging Candles |
|---|---|---:|---:|---|
| `crypto_perpetual` | `binance_usdm` | 20 | 19 (`TONUSDT` disabled) | Populated for `BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` |
| `forex` | `twelve_data` | 5 | 5 | `0` candles (no historical Twelve Data backfill configured) |
| `forex` | `oanda_v20` | 11 | 0 | `0` candles |

---

## 2. Primary Research Coverage (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`)

All 16 `(symbol, timeframe)` datasets across `15m`, `1h`, `4h`, and `1d` passed every integrity check (`missingCandleCount = 0`, `duplicateCount = 0`, `invalidOhlcCount = 0`, `invalidTimestampCount = 0`, `nonMonotonicCount = 0`, `outlierCount = 0`, `dataQualityStatus = VALID`):

| Symbol | Timeframe | Candles | Date Range (UTC) | Dataset Version (SHA-256) | Sources |
|---|---|---:|---|---|---|
| `BTCUSDT` | `15m` | 2,892 | `2026-10-20` → `2026-11-19` | `c46518d82661feb2` | `binance_usdm`, `binance_usdm_backfill` |
| `BTCUSDT` | `1h` | 2,162 | `2026-08-21` → `2026-11-19` | `2fa9a830c2c607b2` | `binance_usdm`, `binance_usdm_backfill` |
| `BTCUSDT` | `4h` | 1,079 | `2026-05-23` → `2026-11-18` | `121afd3df9f0820a` | `binance_usdm`, `binance_usdm_backfill` |
| `BTCUSDT` | `1d` | 301 | `2026-01-22` → `2026-11-18` | `fd625a698d815b86` | `binance_usdm` |
| `ETHUSDT` | `15m` | 2,892 | `2026-10-20` → `2026-11-19` | `1c7d6ec9510f5332` | `binance_usdm`, `binance_usdm_backfill` |
| `ETHUSDT` | `1h` | 2,162 | `2026-08-21` → `2026-11-19` | `e4d20be0377856d1` | `binance_usdm`, `binance_usdm_backfill` |
| `ETHUSDT` | `4h` | 1,079 | `2026-05-23` → `2026-11-18` | `9c1dc3c8dcae6719` | `binance_usdm`, `binance_usdm_backfill` |
| `ETHUSDT` | `1d` | 301 | `2026-01-22` → `2026-11-18` | `fcedf75d98479341` | `binance_usdm` |
| `BNBUSDT` | `15m` | 2,892 | `2026-10-20` → `2026-11-19` | `6f05cffd2a8a355d` | `binance_usdm`, `binance_usdm_backfill` |
| `BNBUSDT` | `1h` | 2,162 | `2026-08-21` → `2026-11-19` | `a8a049cec19b96b8` | `binance_usdm`, `binance_usdm_backfill` |
| `BNBUSDT` | `4h` | 1,079 | `2026-05-23` → `2026-11-18` | `87fc5d9b8a9b62ac` | `binance_usdm`, `binance_usdm_backfill` |
| `BNBUSDT` | `1d` | 301 | `2026-01-22` → `2026-11-18` | `b3e52747a1104ab2` | `binance_usdm` |
| `SOLUSDT` | `15m` | 2,892 | `2026-10-20` → `2026-11-19` | `738f19c82b3c43a7` | `binance_usdm`, `binance_usdm_backfill` |
| `SOLUSDT` | `1h` | 2,162 | `2026-08-21` → `2026-11-19` | `14aad2ddf2b05fad` | `binance_usdm`, `binance_usdm_backfill` |
| `SOLUSDT` | `4h` | 1,079 | `2026-05-23` → `2026-11-18` | `85c88cb9f107d71f` | `binance_usdm`, `binance_usdm_backfill` |
| `SOLUSDT` | `1d` | 301 | `2026-01-22` → `2026-11-18` | `1ed0dbb927c7aad2` | `binance_usdm` |

Supplementary `1m` (`2,968–2,969` candles, `2026-11-17` → `2026-11-19`) and `5m` (`833` candles, `2026-11-16` → `2026-11-19`) candles are also present in staging but excluded from the primary promotion universe.

---

## 3. Market Regime Distribution (Bar-Level, Zero Lookahead)

Using `classify_bar_regimes()` (warmup `20` bars tagged `unknown`):
- **`15m` (2,892 bars/sym):** Heavily dominated by `ranging` (`2,142–2,313` bars, 74%–80%), followed by `high_volatility` (`282–380`) and `low_volatility` (`254–343`), with very few sustained `trending_bull`/`trending_bear` bars (`7–44`).
- **`1h` (2,162 bars/sym):** `ranging` (`1,503–1,674` bars, 70%–77%), `low_volatility` (`207–330`), `high_volatility` (`130–228`), `trending_bull`/`trending_bear` (`81–260`).
- **`4h` (1,079 bars/sym):** `ranging` (`538–734`), `trending_bull`/`trending_bear` (`167–401`, highest in `SOLUSDT`), `high_volatility` (`74–98`), `low_volatility` (`41–87`).
- **`1d` (301 bars/sym):** Strongest directional representation (`trending_bull` `80–104`, `trending_bear` `79–112`), `ranging` (`43–76`), `low_volatility` (`11–30`), `high_volatility` (`10–23`).

---

## 4. Limitations

1. Remaining 15 enabled crypto instruments have not yet been backfilled into staging.
2. Forex (`EUR/USD`, `GBP/USD`, `USD/JPY`, `EUR/JPY`) and Gold (`XAU/USD`) have `0` candles in staging.
3. `15m` history covers 30 days and `1d` covers 301 days; multi-year cycle coverage requires longer archival backfill when authorized.
