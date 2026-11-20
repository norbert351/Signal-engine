# Strategy Specialization Baseline Reproduction (Stage 1)

**Date:** 2026-11-20  
**Script:** [run_regime_and_specialization_research.mjs](file:///home/deploy/Signal-engine/scripts/run_regime_and_specialization_research.mjs)  
**Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` symbols, SHA-256 `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)  
**Cost Model:** `cost-v2-20bps` (`outcome-v3`)

---

## 1. Exact Reproduction Verification

| Strategy / Slice | Previous Milestone (`6fa067b`) | Current Reproduction | Exact Match |
|---|---:|---:|---|
| `ema-trend-pullback` (overall) | `773` trades, `PF 0.8806`, `DD 75.41%`, `OOS PF 1.8347` | `773` trades, `PF 0.8806`, `DD 75.41%`, `OOS PF 1.8347` | **Yes** |
| `ema-trend-pullback` (`1h`) | `436` trades, `PF 1.1805`, `DD 36.10%`, `OOS PF 2.2895` | `436` trades, `PF 1.1805`, `DD 36.10%`, `OOS PF 2.2895` | **Yes** |
| `ema-trend-pullback` (`4h`) | `337` trades, `PF 0.5361`, `DD 67.64%` | `337` trades, `PF 0.5361`, `DD 67.64%` | **Yes** |
| `range-breakout-retest` | `89` trades, `PF 1.0089`, `DD 26.29%` | `89` trades, `PF 1.0089`, `DD 26.29%` | **Yes** |
| `market-structure-continuation` | `652` trades, `PF 0.7937`, `DD 77.34%` | `652` trades, `PF 0.7937`, `DD 77.34%` | **Yes** |
| `support-resistance-rejection` | `688` trades, `PF 0.5615`, `DD 90.74%` | `688` trades, `PF 0.5615`, `DD 90.74%` | **Yes** |
| `trend-reversal-momentum` | `533` trades, `PF 0.7454`, `DD 70.89%` | `533` trades, `PF 0.7454`, `DD 70.89%` | **Yes** |
| `volatility-expansion-breakout` | `30` trades, `PF 1.2571`, `DD 12.33%` | `30` trades, `PF 1.2571`, `DD 12.33%` | **Yes** |
