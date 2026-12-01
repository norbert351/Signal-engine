# 10. Final Acceptance Report — Trade Evidence Completion, Excursion Reconstruction & Independent Validation

**Date:** 2026-12-01  
**Branch:** `research/trade-evidence-completion`  
**Starting Commit:** `01143e0`  
**Verdict:** **COMPLETE WITH LIMITATIONS** (`tradingExecution=false`, `autoPromotionAllowed=false`, `autoRetrainAllowed=false`)

## 1. Implementation Summary

1. **Track A Intraday Evidence Export (`scripts/run_trade_evidence_programme.py`):** Extended to export all `6` Track A Intraday strategies (`31,519` raw Track A trades) alongside the `6` Track B Swing and `8` Signal Quality strategies (**20 strategies**, **46,021 raw trades**, SHA-256 prefix `f957f171cc75ee3f`).
2. **MFE, MAE & Causal Exit Regime Reconstruction (`packages/core/src/excursion-and-exit-regime.ts` & Python):** Reconstructed MFE, MAE (normalized by `|entryPrice - initialStopPrice|`), and causal exit regime for **46,021 / 46,021 (`100.0%`)** trades (`46,005 RECONSTRUCTED`, `16 INTRABAR_ORDER_AMBIGUOUS`; `TREND_UP: 17,333`, `TREND_DOWN: 19,468`, `RANGE: 9,220`), plus `25` manual verification fixtures (`manual_verification_fixtures.json`).
3. **Independent Statistical & Replay Audit (`packages/core/src/trade-clustering-and-stats.ts`, `trade-evidence-completion.spec.ts`):** Added adversarial replay tests (simultaneous entries/exits, 5-open/2-same-dir caps, duplicate/invalid rejections) and replaced the equal-cluster-size `nEff` approximation with the bounded unequal-cluster Kish design effect (`nEff <= equalSizeNEff <= rawTradeCount`).
4. **Continuous Validation & Dashboard (`nextgen-continuous-validation.ts`, `dashboard.controller.ts`, `dashboard.ui.ts`):** Added `reconstructionCoverage` to `evaluateDegradationFromTradeEvidence()`, `ng-trade-evidence-api-v2`, and Track A / MFE-MAE / Exit Regime cards to `13. Trade Evidence`.

## 2. Resource Usage & Protected-State Verification

- **Host Resources (`free -m`, `df -h /`):** `7941 MB` total RAM, `3279 MB` available, `457 MB` free swap, `18G` free disk.
- **Protected State:**
  - `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`): `RUNNING`
  - `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`): `RUNNING`
  - `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`6c454019d7daddf2`): `OWNER_APPROVED`, `started_at = NULL`, no cron, `EXP10_ENABLED` unset
  - `TONUSDT`: `enabled = false, available = false`; all original/SQ/next-gen strategies `DISABLED`; `tradingExecution=false`, `autoPromotionAllowed=false`, `autoRetrainAllowed=false`.

## 3. Outstanding Limitations

- Track A reconciliation differs by `1–4` admitted trades on 5 of 6 strategies (`2106 vs 2104`, `1779 vs 1779`, `2741 vs 2740`, `418 vs 414`, `4373 vs 4369`) due to ~25 hours of live `market_candles` ingestion after `track_a_intraday_results.json` (`2026-11-29T22:57Z`) shifting `int(n * 0.75)` split indices.
- Exit-bar MFE/MAE uses full OHLC candle extremes (so `SL` exits can show `maeR > 1.0` when an intrabar wick exceeds `initialStopPrice`).
- Bootstrap PRNG differs between TS (`Mulberry32`) and Python (`MT19937`), causing minor Monte Carlo CI variance on small `n=20` samples while point estimates, `nEff`, replay equity, and drawdown match identically.
