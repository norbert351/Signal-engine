# Signal Quality Optimization — Baseline Audit (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/signal-quality-optimization` (branched from `feat/signal-performance-validation` at `946f9c8c4f456ffe5b23aa3169c7f3a589a823ea`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

## 1. Repository & Runtime State
- **Strategies:** All `6` original technical strategies (`ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `market-structure-continuation`, `trend-reversal-momentum`, `volatility-expansion-breakout`) are disabled (`enabled=false`) and unapproved (`approved=false`).
- **Safety:** `tradingExecution=false`, `TONUSDT` `enabled=false, available=false`, `twelve_data` forex/metals `QUOTA_PROTECTED_UNAVAILABLE` (`0` credits spent).
- **Staging Shadow State:** `16` active hypothetical shadow candidates (`ACTIVE / PENDING`) + `21` cancelled setups (`CANCELLED / INVALIDATED`); `reconcileShadowEvaluations()` `37/37` valid.
- **API:** `apps/api/src/research.controller.ts` exposes `/research/candidates`, `/research/hypotheses`, etc., and `intelligence.controller.ts` exposes `/intelligence/shadow-*` and `/intelligence/data-quality`. Missing optimization/drawdown/ablation/directional/correlation endpoints under `/research/*`.

## 2. Baseline Qualification Summary (from `946f9c8c`)
- `market-structure-continuation`: `RESEARCH_CANDIDATE` (`5,825t`, `PF 1.2751`, `OOS PF 2.3833`, `DD 99.89%` uncapped / `37.16%` capped-3, `LONG PF 0.4327`, `SHORT PF 1.6819`).
- `ema-trend-pullback`: `RESEARCH_CANDIDATE` (`4,787t`, `PF 1.0506`, fails `20 bps`, `DD 99.96%`).
- `range-breakout-retest`, `support-resistance-rejection`, `trend-reversal-momentum`: `FAILED`.
- `volatility-expansion-breakout`: `INSUFFICIENT_SAMPLE` (`43t`).
