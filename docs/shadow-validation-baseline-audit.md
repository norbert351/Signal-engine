# Shadow Validation Baseline Audit (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/continuous-shadow-validation` (branched from `feat/complete-signal-generation-engine` at `917968175557cfa27bca9a67d2406f143a0062ed`)  
**Safety Status:** `tradingExecution=false`, `6` strategies (`0` enabled, `0` approved), `TONUSDT` `enabled=false, available=false`, `main` untouched.

---

## 1. Runtime & Repository Verification

| Component | Inspected Evidence | Current Status |
|---|---|---|
| **Worker Scheduler (`apps/worker/src/main.ts`)** | `scanner` role only runs `processScan()` on `market-scan` queue every `60_000 ms`. `processScan()` returns immediately (`no_enabled_strategies`). **`runShadowEvaluationCycle()` is exported in `apps/worker/src/scanner.ts` but never invoked by any worker or queue.** | **NOT SCHEDULED** |
| **Database Migrations (`signal_engine_staging`)** | `0014_market_intelligence_snapshots.sql` (which creates `shadow_signal_evaluations` and `market_intelligence_snapshots`) has **not** been applied to `signal_engine_staging`. Only legacy `shadow_evaluations` exists. | **PENDING MIGRATION** |
| **Market Candles (`signal_engine_staging.market_candles`)** | Verified via `psql`: all `19` enabled crypto symbols have `4,301`–`12,436` candles (`TONUSDT` = `0`); `5` `twelve_data` forex/metals symbols = `0` (`QUOTA_PROTECTED_UNAVAILABLE`). | **CRYPTO VERIFIED / FOREX QUOTA-PROTECTED** |
| **Shadow Tracker (`packages/core/src/shadow-tracker.ts`)** | Supports `PENDING`, `TARGET_1_HIT`, `TARGET_2_HIT`, `STOP_LOSS_HIT`, `EXPIRED`, `INVALIDATED`. **Missing:** `DETECTED`, `PENDING_CONFIRMATION`, `ACTIVE`, `CLOSED`, `CANCELLED`, `AMBIGUOUS_INTRABAR` classification, lower-timeframe intrabar resolution, gap-through execution realism, immutable state transition log, and costed R-multiple / drawdown accounting. | **PARTIAL** |
| **API (`apps/api/src/intelligence.controller.ts`)** | Has `/intelligence/shadow-evaluations`, `/intelligence/shadow-summary`, `/intelligence/data-quality`. **Missing:** `/intelligence/shadow-jobs`, `/intelligence/shadow-lifecycle/:id`, `/intelligence/shadow-reports/daily`, `/intelligence/shadow-reports/weekly`, `/intelligence/shadow-reconcile`, `/intelligence/instrument-readiness`. | **PARTIAL** |
| **Reporting & Observation** | No automated daily/weekly shadow report generator or persistence; no continuous job checkpointing or failure/reconciliation tracking. | **MISSING** |
