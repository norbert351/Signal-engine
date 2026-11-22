# 02 — Implementation Report

**Date (UTC):** `2026-11-22T03:21Z`  
**Branch:** `ops/final-deployment-signoff`  
**Starting Commit:** `36dc945`

---

## 1. Selected Priorities Implemented

1. **AI Signal Explanation Audit Persistence, Snapshot Deduplication & Dashboard Observability**
   - **Problem:** `GET /api/v1/dashboard/signals/:key` invoked `explainSignalWithDeepSeek()` on every request without caching or persisting `ai_model_runs` / `ai_validation_results` / `ai_usage_records` to PostgreSQL, risking duplicate paid DeepSeek API calls on repeated page loads and leaving no DB audit trail. Additionally, `GET /api/v1/dashboard/overview` did not surface persisted AI run counts, fallback frequency, or estimated USD cost.
   - **Implementation:**
     - Added `persistSignalAiRun`, `findCachedAiModelRun`, and `summarizeAiModelRuns` to [intelligence-repository.ts](file:///home/deploy/Signal-engine/packages/database/src/intelligence-repository.ts).
     - Updated [dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts) (`overview()` and `getDashboardSignalDetail()`) to check for a cached non-rejected `ai_model_runs` record matching `signal_explanation:<signalId>` and `inputSnapshotId` before invoking `explainSignalWithDeepSeek`, persist new runs atomically, preserve deterministic `entry`/`stopLoss`/`targets` levels, and include `aiStatus.auditSummary` in `overview()`.
     - Updated [dashboard.ui.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.ui.ts) to display persisted AI run count, fallback count, and estimated USD cost on the Overview card.
     - Added unit & integration tests in [dashboard.controller.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.spec.ts), [platform-acceptance.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/platform-acceptance.spec.ts), and [system-repository.spec.ts](file:///home/deploy/Signal-engine/packages/database/src/system-repository.spec.ts).

2. **Twelve Data Forex Instrument Precision & Ingestion Safety**
   - **Problem:** `ingestForex()` in [ingestion.ts](file:///home/deploy/Signal-engine/apps/worker/src/ingestion.ts) called `ensureInstrument(twelve.name, "forex", symbol)` without `pricePrecision`, `quantityPrecision`, or `available`, defaulting forex pairs (`EUR_USD`, `USD_JPY`, etc.) to `pricePrecision = 2` instead of `forexPricePrecision(symbol)` (`5` / `3` / `2`).
   - **Implementation:**
     - Updated `ingestForex()` in [ingestion.ts](file:///home/deploy/Signal-engine/apps/worker/src/ingestion.ts) to pass `{ pricePrecision: forexPricePrecision(symbol), quantityPrecision: 0, available: true }`.
     - Added a unit test in [operational.spec.ts](file:///home/deploy/Signal-engine/apps/worker/src/operational.spec.ts) verifying `ingestForex()` skips safely when `TWELVE_DATA_API_KEY` is unset.

---

## 2. Files Changed & Database Migrations

- **Files modified:**
  - `packages/database/src/intelligence-repository.ts`
  - `packages/database/src/system-repository.spec.ts`
  - `apps/api/src/dashboard.controller.ts`
  - `apps/api/src/dashboard.controller.spec.ts`
  - `apps/api/src/dashboard.ui.ts`
  - `apps/api/src/platform-acceptance.spec.ts`
  - `apps/worker/src/ingestion.ts`
  - `apps/worker/src/operational.spec.ts`
- **Database migrations added:** `None` (reused existing `ai_model_runs`, `ai_validation_results`, `ai_usage_records`, and `instruments` tables).
