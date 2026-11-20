# Multi-Timeframe Validation Across 19 Markets (Stage 3)

**Date:** 2026-11-20  
**Job:** `full-signal-val-v1` | **Dataset:** `full_crypto_19_dataset.json` (`81,719` candles)

---

## 1. Cross-Symbol MTF Alignment Distribution (`874` Sampled Windows)

- `PARTIAL_ALIGNMENT`: `467` (`53.43%`)
- `TRANSITIONAL`: `351` (`40.16%`)
- `CONFLICTING_STRUCTURE`: `44` (`5.03%`)
- `COUNTERTREND_MOVEMENT`: `7` (`0.80%`)
- `STRONG_ALIGNMENT`: `5` (`0.57%`)

## 2. Why Naive HTF Filtering (`C_mtf_aligned`) Failed
- In both the 4-symbol replay (`PF 0.9177` vs `0.9421`) and the 19-symbol ablation (`PF 0.9771` vs `1.0209`), requiring `STRONG_ALIGNMENT` / `PARTIAL_ALIGNMENT` (`1d` + `4h` agreement) degraded expectancy.
- **Root Cause:** `1d` EMA20/EMA50 lags `1h`/`4h` regime shifts, causing MTF alignment to filter out early trend-continuation/reversal entries while keeping late-cycle entries. MTF alignment must remain **advisory context**, not a hard strategy filter.
