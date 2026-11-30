# 02. Chronological Equity and Portfolio Replay

**Module:** `packages/core/src/chronological-equity-replay.ts`  
**Extends:** `entry-exit-portfolio-risk.ts`, `research-trade-evidence.ts`  
**Status:** Implemented & Tested (`hypotheticalOnly: true`, `actualAccountExposureKnown: false`)

## 1. Chronological Ordering & Overlap Rules

- **Admission Order:** `CLOSED` trades with valid UTC timestamps and finite `netReturnR` / `grossReturnR` are ordered deterministically by `(entryMs, exitMs, symbol, tradeId)`. Overlapping positions are enforced against `maxConcurrentOpen` (default `5`) and `maxSameDirection` (default `2`) using active trades where `active.exitMs > candidate.entryMs`.
- **Equity Reconstruction Order:** Admitted trades are replayed chronologically by `(exitMs, entryMs, symbol, tradeId)`.
- **Hypothetical Capital Model:** Fixed-fractional simulation (`initialCapitalUsd = 100,000`, `riskPerTradePct = 0.01`) with `equity *= (1 + netReturnR * riskPerTradePct)`. Actual exchange account equity remains unknown.
- **Metrics Computed:** Gross & net expectancy, PF, win rate, cumulative net/gross R, chronological max drawdown %, max drawdown duration, max recovery duration, max consecutive losses, exposure utilization %, per-symbol, per-regime, and per-split (`TRAIN` / `VAL` / `OOS`) breakdowns.
