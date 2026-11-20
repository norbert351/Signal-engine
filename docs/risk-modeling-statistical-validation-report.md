# Risk Modeling Statistical Validation Report (Stage 12)

**Date:** 2026-11-20  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` symbols, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Partitions:** Chronological `60%` Train / `20%` Validation / `20%` Untouched OOS  
**Bootstrap:** Dependence-aware Block Bootstrap (`blockSize = 5`, `500` resamples, `95%` CI on `netR`)

---

## 1. Six-Strategy Statistical & Promotion Gate Summary (`20 bps`)

| Strategy | Trades | OOS Trades | Overall PF (`10/20/30 bps`) | OOS PF (`20 bps`) | Max DD (`20 bps`) | Block Bootstrap 95% CI (`20 bps`) | Cross-Symbol Profitable | Qualification State |
|---|---:|---:|---|---:|---:|---|---:|---|
| `ema-trend-pullback` | `773` | `155` | `0.9163 / 0.8806 / 0.8360` | `1.8347` | `75.41%` | `[-0.1956, +0.0812]` | `6/19` | `FAILED` |
| `range-breakout-retest` | `89` | `18` | `1.0635 / 1.0089 / 0.9560` | `3.0604` | `26.29%` | `[-0.3868, +0.6210]` | `10/19` | `INSUFFICIENT_SAMPLE` |
| `market-structure-continuation` | `652` | `131` | `0.8266 / 0.7937 / 0.7533` | `1.3624` | `77.34%` | `[-0.2616, +0.0028]` | `4/19` | `FAILED` |
| `support-resistance-rejection` | `688` | `138` | `0.5933 / 0.5615 / 0.5287` | `0.7514` | `90.74%` | `[-0.4477, -0.2074]` | `1/19` | `FAILED` |
| `trend-reversal-momentum` | `533` | `107` | `0.8010 / 0.7454 / 0.6982` | `0.2754` | `70.89%` | `[-0.3266, +0.0132]` | `4/19` | `FAILED` |
| `volatility-expansion-breakout` | `30` | `6` | `1.3154 / 1.2571 / 1.1965` | `0.4726` | `12.33%` | `[-0.8046, +0.7164]` | `7/15` | `INSUFFICIENT_SAMPLE` |

**Result:** `0/6` strategies qualify (`0` `QUALIFIED_FOR_REVIEW`, `0` `APPROVED`). All promotion gates remain strictly enforced.
