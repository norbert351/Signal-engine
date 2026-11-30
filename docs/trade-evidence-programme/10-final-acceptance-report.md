# 10. Final Acceptance Report — Trade-Level Evidence, Chronological Equity Replay & Cluster-Adjusted Statistical Validation

**Date:** 2026-11-30  
**Branch:** `feat/crypto-signal-pipeline`  
**Starting Commit:** `c76b9f6`  
**Verdict:** **COMPLETE WITH LIMITATIONS** (`tradingExecution = false`, `autoPromotionAllowed = false`, `autoRetrainAllowed = false`)

## 1. Deliverables Summary

1. **Canonical Trade-Level Evidence (`packages/core/src/research-trade-evidence.ts`)**: `ResearchTradeEvidence`, lifecycle states (`OPEN`, `CLOSED`, `CANCELLED`, `INVALID`, `INCOMPLETE_EVIDENCE`), duplicate rejection, zero-fabrication missing-data tracking, immutable `immutableHash`, and audited corrections (`appendTradeEvidenceCorrection`).
2. **Chronological Equity Replay (`packages/core/src/chronological-equity-replay.ts`)**: Deterministic overlap-cap admission (`maxConcurrentOpen = 5`, `maxSameDirection = 2`, `(entryMs, symbol, exitMs, tradeId)`) and chronological equity/drawdown reconstruction (`(exitMs, symbol, tradeId)` tie-breaks, `hypotheticalOnly = true`, `actualAccountExposureKnown = false`).
3. **Deterministic Clustering & Cluster-Adjusted Statistics (`packages/core/src/trade-clustering-and-stats.ts`)**: `TIME_WINDOW`, `MARKET_EVENT`, `SYMBOL_OVERLAP`, and `HYBRID_CAUSAL` clustering; deterministic bootstrap (`Mulberry32` in TS / `MT19937` in Python, `seed = 42`, `1000` iterations); `evaluateClusterAdjustedRegimeStats` enforcing `trades >= 15`, `clusterCount >= 5`, and `effectiveSampleSize >= 15`.
4. **Intelligence Integration (`packages/core/src/nextgen-continuous-validation.ts`)**: `evaluateDegradationFromTradeEvidence` feeds chronological OOS replay and cluster-adjusted statistics into continuous degradation evaluation.
5. **Historical Materialization (`scripts/run_trade_evidence_programme.py`)**: Exported `14,502` raw trades across `14` strategies, reconciling `14/14` admitted trade counts against `validation_results.json` and `track_b_swing_results.json`.
6. **Dashboard Explorer (`apps/api/src/dashboard.controller.ts`, `apps/api/src/dashboard.ui.ts`)**: Added `GET /nextgen/trade-evidence` and `13. Trade Evidence` view.

## 2. Protected-State Verification

- `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`): `RUNNING`.
- `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`): `RUNNING`.
- `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`6c454019d7daddf2`): `OWNER_APPROVED`, `started_at = NULL`, no cron, `EXP10_ENABLED` unset.
- `TONUSDT`: `enabled = false`, `available = false`; all original/SQ/next-gen strategies `DISABLED`.
- `tradingExecution = false`, `autoPromotionAllowed = false`, `autoRetrainAllowed = false`.

## 3. Remaining Limitations

- Historical backtest `Trade` records do not store intra-trade bar-by-bar MFE/MAE or `exitRegime`; those fields are explicitly preserved as `null` (`MFE_UNAVAILABLE`, `MAE_UNAVAILABLE`, `EXIT_REGIME_UNAVAILABLE`) rather than fabricated.
- `Track A Intraday` (6 legacy Track A strategies) was not exported into this 14-strategy bundle (focused on the 8 Signal Quality + 6 Track B Swing strategies); can be added with the same `run_trade_evidence_programme.py` runner if requested.
