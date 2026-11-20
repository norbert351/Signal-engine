# Signal Lifecycle Current State (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/continuous-shadow-validation`

## 1. End-to-End Trace
1. **Ingestion (`apps/worker/src/ingestion.ts`)**: `binance_usdm` and `twelve_data` workers run on `market-ingestion` queue (`300_000 ms`). Crypto candles are persisted to `market_candles` (`is_complete=true`).
2. **Scanner (`apps/worker/src/scanner.ts`)**: `processScan()` runs on `market-scan` (`60_000 ms`), checks `findEnabledStrategies()`, and returns `no_enabled_strategies` (`0` published). `runShadowEvaluationCycle()` exists in `scanner.ts` but is **not** wired into `main.ts` or any BullMQ queue.
3. **Shadow Tracker (`packages/core/src/shadow-tracker.ts`)**: Pure function `trackShadowSignalOutcome()` replays closed bars after `evaluatedAt`. Uses conservative SL-first intrabar tie-break without distinguishing `AMBIGUOUS_INTRABAR` vs verified lower-timeframe resolution.
4. **Persistence (`packages/database/src/schema.ts`)**: `shadow_signal_evaluations` stores evaluation-time snapshot, blockers, warnings, and `preservedLevels`, but lacks:
   - Lifecycle state (`DETECTED`, `PENDING_CONFIRMATION`, `ACTIVE`, `TARGET_1_HIT`, `TARGET_2_HIT`, `STOP_LOSS_HIT`, `INVALIDATED`, `EXPIRED`, `CLOSED`, `CANCELLED`, `AMBIGUOUS_INTRABAR`).
   - Append-only state transition history (`shadow_signal_transitions`).
   - Incremental scheduler job runs & checkpoints (`shadow_job_runs`, `shadow_checkpoints`).
   - Daily/weekly reproducible reports (`shadow_reports`).
5. **API (`apps/api/src/intelligence.controller.ts`)**: Exposes read-only snapshots, regimes, cross-market, shadow evaluations, shadow summary, and data quality.
