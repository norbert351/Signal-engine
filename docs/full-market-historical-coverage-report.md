# Full-Market Historical Coverage Report (Stage 1)

**Date:** 2026-11-20  
**Branch:** `feat/complete-signal-generation-engine`  
**Detached Job ID:** `full-market-history-v1` (`exit_code = 0`, `peak_rss_mb = 175.79`)  
**Dataset SHA-256:** `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`  
**Total Candles Collected:** `81,719` (`19` crypto perpetuals x `4` timeframes)

---

## 1. Crypto Perpetuals Coverage (`binance_usdm`)

All `19` enabled crypto instruments achieved `100%` completeness and `HEALTHY` quality state across `15m`, `1h`, `4h`, and `1d`:
- **Symbols (`19`):** `ADAUSDT`, `APTUSDT`, `ARBUSDT`, `AVAXUSDT`, `BCHUSDT`, `BNBUSDT`, `BTCUSDT`, `DOGEUSDT`, `DOTUSDT`, `ETHUSDT`, `LINKUSDT`, `LTCUSDT`, `NEARUSDT`, `OPUSDT`, `SOLUSDT`, `SUIUSDT`, `TRXUSDT`, `UNIUSDT`, `XRPUSDT`.
- **Depth per Symbol:** `1d = 304` bars (`~10` months), `4h = 999` bars (`~166` days), `1h = 1,499` bars (`~62.5` days), `15m = 1,499` bars (`~15.6` days).
- **Missing / Duplicates / Invalid:** `0 / 0 / 0` across all `76` streams.
- **`TONUSDT`:** `DISABLED_AND_UNAVAILABLE` (`0` candles; preserved).

## 2. Forex & Metals Coverage (`twelve_data`)

- **Symbols (`5`):** `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD`.
- **Quota Check:** `/api_usage` reported `daily_usage = 718 / 800` (`plan_limit = 8/min`, `safety_margin = 80`), leaving only `2` credits above the safety floor. `TWELVE_DATA_API_KEY` is intentionally unset in `.env.staging`.
- **Status:** `QUOTA_PROTECTED / UNAVAILABLE` (`0` credits spent). No fabricated or interpolated forex candles were introduced.
