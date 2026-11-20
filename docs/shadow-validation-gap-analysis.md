# Shadow Validation Gap Analysis (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/continuous-shadow-validation`

| ID | Gap | Severity | Affected Modules | Required Fix |
|---|---|---|---|---|
| **GAP-SH-01** | `runShadowEvaluationCycle()` is not scheduled in `apps/worker/src/main.ts` and has no incremental candle checkpointing or job-run persistence. | **CRITICAL** | `apps/worker/src/main.ts`, `queues.ts`, `scanner.ts`, `schema.ts` | Add `shadow-evaluation` BullMQ queue & worker with DB-backed job runs (`QUEUED..FAILED`), deterministic job IDs, and per-instrument/timeframe candle checkpoints. |
| **GAP-SH-02** | `0014_market_intelligence_snapshots.sql` is not applied to `signal_engine_staging`, and there are no tables for shadow transitions, checkpoints, job runs, or reports. | **CRITICAL** | `packages/database/drizzle/`, `schema.ts` | Create reversible migration `0015_continuous_shadow_validation.sql`, apply `0014` + `0015` to `signal_engine_staging`. |
| **GAP-SH-03** | `shadow-tracker.ts` lacks full 10-state lifecycle, append-only transition records, `AMBIGUOUS_INTRABAR` classification, LTF resolution hierarchy, and gap-through fill realism. | **HIGH** | `packages/core/src/shadow-tracker.ts` | Implement `evaluateShadowLifecycle()` with full state machine, LTF tie-breaker, `AMBIGUOUS_INTRABAR`, gap-through-SL/TP pricing, and immutable original levels. |
| **GAP-SH-04** | No reproducible costed shadow performance accounting (net R, gross/net PnL, drawdown, streak, MAE/MFE, excluding open/ambiguous) or reconciliation check. | **HIGH** | `packages/core/src/shadow-accounting.ts` | Implement `computeShadowPerformance()` and `reconcileShadowEvaluations()`. |
| **GAP-SH-05** | No automated daily/weekly shadow research reports or read-only operational/lifecycle/report API endpoints. | **MEDIUM** | `packages/core`, `apps/worker`, `apps/api` | Implement daily/weekly report generator, persist to `shadow_reports`, expose read-only API endpoints. |
