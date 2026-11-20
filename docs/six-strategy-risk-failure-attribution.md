# Six-Strategy Risk & Failure Attribution (Stage 8)

**Date:** 2026-11-20  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` symbols)  
**Cost Model:** `cost-v2-20bps` (`outcome-v3`)

---

## 1. Failure Attribution Summary (`20 bps`)

| Strategy | Trades | PF | Avg Net R | Max DD | Profitable Symbols | Primary Failure Cause(s) | Research Priority |
|---|---:|---:|---:|---:|---:|---|---|
| `ema-trend-pullback` | `773` | `0.8806` | `-0.0702R` | `75.41%` | `6/19` | `4h` timeframe failure (`PF 0.5361`), `LONG` failure (`PF 0.4205`), `2R/3R` targets too far vs `1.24R` MFE, same-symbol overlap | **Primary** (`1h` shows `PF 1.1805`, `OOS PF 2.2895`) |
| `range-breakout-retest` | `89` | `1.0089` | `+0.0061R` | `26.29%` | `10/19` | `INSUFFICIENT_SAMPLE` (`89 < 100`, `18 < 30` OOS), `1h` drag (`PF 0.7965` vs `4h PF 1.4394`) | **Primary** (continue forward shadow observation) |
| `market-structure-continuation` | `652` | `0.7937` | `-0.1229R` | `77.34%` | `4/19` | Poor entry edge (`PF 0.8827` even at `0 bps`), severe `LONG` failure (`PF 0.2753`) | Secondary (archived/diagnostic) |
| `support-resistance-rejection` | `688` | `0.5615` | `-0.3313R` | `90.74%` | `1/19` | Structural failure across all timeframes/regimes (`PF 0.6354` at `0 bps`) | Deprioritize |
| `trend-reversal-momentum` | `533` | `0.7454` | `-0.1624R` | `70.89%` | `4/19` | `LONG` counter-trend failure (`392` trades, `PF 0.4201`) vs `SHORT` (`141` trades, `PF 2.4815`) | Secondary (directional asymmetry) |
| `volatility-expansion-breakout` | `30` | `1.2571` | `+0.1396R` | `12.33%` | `7/15` | `INSUFFICIENT_SAMPLE` (`30 < 100`, `6 < 30` OOS) | Secondary (observe) |
