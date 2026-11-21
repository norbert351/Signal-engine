# 05 — Dataset Coverage and Integrity Report

**Dataset File:** `/home/deploy/.gemini/antigravity-cli/brain/9a3de71a-4dbc-400b-92c5-43953cbe9c3a/scratch/extended_crypto_19_dataset_v2.json`  
**SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`  
**Total Raw Rows (All Timeframes):** `304,304`  
**`TONUSDT` Rows Excluded:** `0` (verified absent / excluded)

---

## 1. Per-Symbol 1h & 15m Coverage (`19/19` Active Instruments)

Every one of the `19` active symbols (`ADAUSDT`, `APTUSDT`, `ARBUSDT`, `AVAXUSDT`, `BCHUSDT`, `BNBUSDT`, `BTCUSDT`, `DOGEUSDT`, `DOTUSDT`, `ETHUSDT`, `LINKUSDT`, `LTCUSDT`, `NEARUSDT`, `OPUSDT`, `SOLUSDT`, `SUIUSDT`, `TRXUSDT`, `UNIUSDT`, `XRPUSDT`) has identical, gap-free coverage:

- **1h Candles:** `8,759` per symbol (`166,421` total; `8,738` post-21-bar-warmup evaluated per symbol = `166,022`)
- **15m Candles (for LTF intrabar `outcome-v3`):** `4,319` per symbol (`82,061` total)
- **Start (UTC):** `2025-11-20T23:00:00.000Z`
- **End (UTC):** `2026-11-20T21:59:59.999Z`
- **Span:** `364.96` days (`52.14` weeks)
- **Duplicates:** `0` across all 19 symbols
- **Invalid OHLCV:** `0` across all 19 symbols
- **Missing-Bar Gaps (`> 1.5h`):** `0` across all 19 symbols

---

## 2. Integrity & Limitations

- All `19` symbols satisfy `HEALTHY` data-quality requirements with synchronized timestamps.
- `15m` lower-timeframe coverage (`4,319` bars ≈ `45` days) covers only the trailing portion of the 365-day window; earlier bars rely on `1h` OHLCV for `simulateTradeOutcome`.
- The dataset ends `2026-11-20T21:59:59.999Z`, immediately prior to the `2026-11-21T08:09:40.278Z` prospective start of `EXP-08-FORWARD-SHADOW-V1`.
