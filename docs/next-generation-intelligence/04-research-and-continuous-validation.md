# Module 4: Continuous Validation, Drift Detection & Grounded AI/KB

**Date:** 2026-11-30  
**Modules:**  
- `packages/core/src/nextgen-continuous-validation.ts`  
- `scripts/run_nextgen_continuous_validation.py`  
- `research/next_generation_intelligence/continuous_validation_report.json`  
**Status:** Implemented & Tested (`autoRetrainAllowed: false`, `autoPromotionAllowed: false`, `tradingExecution: false`)

## 1. TypeScript Capabilities (`nextgen-continuous-validation.ts`)

- `detectStrategyDegradation(...)`:
  - Classifies rolling strategy health into `INSUFFICIENT` (`< 20` samples), `HEALTHY`, `WATCH`, `DEGRADED`, or `CRITICAL` across rolling expectancy, profit factor, max drawdown, calibration drift, and data quality.
  - Enforces `autoRetrainAllowed: false` and `autoPromotionAllowed: false`.
- `buildLearningOutcomeEvidence(...)`:
  - Captures deterministic learning records (market condition snapshot, strategy compatibility, realized netR / MFE / MAE / costBps, and predicted probability) without ever modifying weights automatically.
- `buildGroundedResearchExplanation(...)`:
  - Wraps `enforceAiReadOnlyGuard` from `ai-kb-guard.ts` so AI/KB explanations require traceable source citations and can never override deterministic entry, SL, TP, quality score, or qualification status.

## 2. Background Continuous Validation Job (`scripts/run_nextgen_continuous_validation.py`)

- Single-instance `flock` lock (`/tmp/signal-engine-nextgen-continuous-validation.lock`) + `os.nice(10)`.
- Resource preflight (`MemAvailable >= 400 MB`) before processing.
- Pure read-only research evaluation across frozen backtest evidence (`validation_results.json` and `track_b_swing_results.json`); never touches `EXP-08`, `EXP-09`, `EXP-10`, `TONUSDT`, or live execution.
