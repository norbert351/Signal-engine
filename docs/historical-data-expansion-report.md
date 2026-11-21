# Historical Data Expansion Report (Stage 1.2 & 1.3)

**Date:** 2026-11-20  
**Collector Script:** [collect_extended_crypto_history.mjs](file:///home/deploy/Signal-engine/scripts/collect_extended_crypto_history.mjs)  
**Dataset ID:** `extended-crypto-19-v2`  
**Provider:** `binance_usdm` (public historical klines, bounded retries + rate-limit backoff)  
**SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`  
**Total Candles:** `304,304` (`19` crypto symbols x `4` timeframes)

---

## 1. Versioning & Immutability

- `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721f...`) was preserved completely untouched.
- `extended_crypto_19_dataset_v2.json` expands `1h` coverage from `62` days to **`365` days (`8,759` bars/symbol)** and `4h` coverage from `167` days to **`420` days (`2,519` bars/symbol)**, enabling `90d/30d/30d` and `180d/30d/30d` rolling walk-forward validation across multiple market cycles.
- Coverage metadata is recorded in `extended_crypto_19_coverage_v2.json`.
