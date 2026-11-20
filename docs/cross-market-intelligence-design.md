# Cross-Market Intelligence Design (Stage 5)

**Date:** 2026-11-20  
**Module:** [cross-market.ts](file:///home/deploy/Signal-engine/packages/core/src/cross-market.ts)

---

## 1. Synchronized Correlation & Relative Strength
- Aligns closed candles strictly on matching `closeTime` timestamps (`xmk-v1`), computing log returns over a configurable observation window (`windowBars`, default `60`).
- Computes both **Pearson** and **Spearman** (rank) correlations, plus first-half vs second-half **rolling correlation drift** (`STABLE`, `MODERATE_DRIFT`, `UNSTABLE`, `INSUFFICIENT_SAMPLE`).
- Computes cumulative relative strength (`relativeStrengthPct`) and explicitly records `sampleSize` and `confidenceLimitations`.

## 2. Advisory Exposure Intelligence
- `assessAdvisoryExposure()` evaluates **hypothetical combined signal exposure only** (`CRYPTO_DIRECTIONAL_CLUSTER`, `USD_MACRO_CLUSTER`, `CROSS_MARKET_VOLATILITY_SHOCK`).
- Explicitly enforces `exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY"` and `actualUserAccountExposureKnown: false`—never managing or claiming knowledge of any user's real account.
