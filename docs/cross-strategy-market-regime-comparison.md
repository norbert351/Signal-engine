# Cross-Strategy Market Regime Comparison (Stage 5)

**Date:** 2026-11-20  
**Regime Engine:** [regime-engine-v2.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.ts) (`regime-v2`)  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `20 bps`)

---

## 1. Six-Strategy Overall & Directional Comparison (`20 bps`)

| Strategy | Total | PF (`20 bps`) | Avg Net R | Max DD | `1h` PF | `4h` PF | `LONG` PF | `SHORT` PF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `ema-trend-pullback` | `773` | `0.8806` | `-0.0702R` | `75.41%` | `1.1805` (`436`) | `0.5361` (`337`) | `0.4205` (`139`) | `1.0169` (`634`) |
| `range-breakout-retest` | `89` | `1.0089` | `+0.0061R` | `26.29%` | `0.7965` (`56`) | `1.4394` (`33`) | `1.0477` (`30`) | `0.9877` (`59`) |
| `market-structure-continuation` | `652` | `0.7937` | `-0.1229R` | `77.34%` | `0.8520` (`379`) | `0.6982` (`273`) | `0.2753` (`128`) | `0.9849` (`524`) |
| `support-resistance-rejection` | `688` | `0.5615` | `-0.3313R` | `90.74%` | `0.7660` (`285`) | `0.4355` (`403`) | `0.3423` (`226`) | `0.6858` (`462`) |
| `trend-reversal-momentum` | `533` | `0.7454` | `-0.1624R` | `70.89%` | `0.6803` (`398`) | `0.9666` (`135`) | `0.4201` (`392`) | `2.4815` (`141`) |
| `volatility-expansion-breakout` | `30` | `1.2571` | `+0.1396R` | `12.33%` | `0.3625` (`19`) | `3.7977` (`11`) | `8.1295` (`10`) | `0.2234` (`20`) |

**Key Observation:** Every large-sample strategy (`ema-trend-pullback`, `market-structure-continuation`, `support-resistance-rejection`, `trend-reversal-momentum`) exhibits severe `LONG` losses (`PF 0.275–0.421`) during this historical crypto window, while small-sample strategies (`range-breakout-retest`, `volatility-expansion-breakout`) lack statistical power (`< 100` trades).
