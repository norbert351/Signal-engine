# EMA OOS Performance Discrepancy Investigation (Stage 2)

**Date:** 2026-11-20  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Root Cause of the Train (`0.9736` / `0.5756`) vs OOS (`1.8347` / `2.2895`) Discrepancy

1. **No Lookahead or Event Leakage:** `0` canonical event keys cross Train/Val into OOS; strategy parameters (`emaFast=20`, `emaSlow=50`, `stopAtrMultiple=1.5`) were fixed prior to OOS; regime snapshots use `closeTime <= evaluationTimestamp`.
2. **Short `62`-Day `1h` Window Artifact:** In `full_crypto_19_dataset.json`, `1h` data only spanned `2026-09-18` to `2026-11-20` (`62` days). Consequently, the `20%` `ema-1h` OOS partition (`88` trades) spanned only **`9` days** (`2026-11-09T21:59Z` to `2026-11-18T04:59Z`), which coincided with a broad crypto selloff (`16/19` symbols profitable, mostly `SHORT`).
3. **Need for 365-Day Validation:** Because a `9`-day OOS window cannot establish multi-regime robustness, Stage 10 evaluates `ema-1h` across `365` days (`304,304` candles) with rolling walk-forward folds.
