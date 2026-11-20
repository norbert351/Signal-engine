# Signal Lifecycle Verification & Continuous Shadow Validation — Final Report

**Date:** 2026-11-20  
**Branch:** `feat/continuous-shadow-validation` (branched from `feat/complete-signal-generation-engine` at `917968175557cfa27bca9a67d2406f143a0062ed`)  
**Calculation Version:** `shadow-lifecycle-v2`

---

## 1. Initial Audit & Gaps Found
- Audited in [shadow-validation-baseline-audit.md](file:///home/deploy/Signal-engine/docs/shadow-validation-baseline-audit.md), [signal-lifecycle-current-state.md](file:///home/deploy/Signal-engine/docs/signal-lifecycle-current-state.md), [shadow-validation-gap-analysis.md](file:///home/deploy/Signal-engine/docs/shadow-validation-gap-analysis.md), and [shadow-validation-implementation-plan.md](file:///home/deploy/Signal-engine/docs/shadow-validation-implementation-plan.md).
- Discovered that `runShadowEvaluationCycle()` was exported in `apps/worker/src/scanner.ts` but **not scheduled** in `apps/worker/src/main.ts`, and `0014_market_intelligence_snapshots.sql` had not been applied to `signal_engine_staging`.

## 2. Scheduler, Migrations & Recurring Execution Verification
- Added reversible migration [0015_continuous_shadow_validation.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0015_continuous_shadow_validation.sql) and applied both `0014` and `0015` to `signal_engine_staging`.
- Wired `shadow-evaluation` BullMQ queue (`apps/worker/src/queues.ts`) and recurring worker (`apps/worker/src/main.ts`, `SHADOW_EVAL_INTERVAL_MS = 300_000`) calling `runShadowEvaluationCycle()`.
- **Live Staging Verification (`signal_engine_staging`):**
  - `shadow_staging_verify_1`: `PARTIAL` (`6,326 ms`), `19` crypto instruments processed, `6` skipped (`TONUSDT` + `5` `twelve_data`), `94` setups detected, `37` shadow evaluations persisted, `74` transitions (`DETECTED -> ACTIVE`), `76` checkpoints (`19 × 4` timeframes), `daily:2026-11-20` report persisted, `eligiblePublished = 0`.
  - `shadow_staging_verify_2`: `PARTIAL` (`3,029 ms`), `0` setups/evaluations created — confirming incremental checkpoint idempotency.

## 3. Lifecycle, Ambiguous Intrabar, Accounting & API
- Implemented `evaluateShadowLifecycle()` ([shadow-tracker.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-tracker.ts)) with 11 states (`DETECTED..CANCELLED`, `AMBIGUOUS_INTRABAR`), LTF tie-breaking, gap-through-SL/TP fills, and append-only transitions.
- Implemented `computeShadowPerformance()`, `reconcileShadowEvaluations()`, and `buildShadowPeriodReport()` ([shadow-accounting.ts](file:///home/deploy/Signal-engine/packages/core/src/shadow-accounting.ts)).
- Added read-only endpoints in [intelligence.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/intelligence.controller.ts): `/intelligence/shadow-jobs`, `/intelligence/shadow-lifecycle/:id`, `/intelligence/shadow-reports`, `/intelligence/shadow-reconcile`, `/intelligence/instrument-readiness`.

## 4. Test Results
- `pnpm typecheck`: `8/8` tasks passed.
- `pnpm build`: `5/5` tasks passed.
- `pnpm test --concurrency=2`: `8/8` tasks passed (`@signal-engine/core` including `shadow-lifecycle.spec.ts` `5/5` and `signal-pipeline.spec.ts`, `@signal-engine/api` `22/22`, `@signal-engine/worker` `35/35`).
- `services/research pytest -q`: `59 passed` (verified against mounted `/repo`).

## 5. Status Separation & Safety Verification
- **Status:** `IMPLEMENTED`, `TESTED`, `OPERATIONALLY_VERIFIED` (on `signal_engine_staging`), `SHADOW_OBSERVED` (`37` initial evaluations, `0` resolved yet — observation ongoing). **Not** `STATISTICALLY_VALIDATED` or `APPROVED`.
- **Safety:** `tradingExecution=false`, `6` strategies (`0` enabled, `0` approved), `TONUSDT` `enabled=false, available=false`, `twelve_data` `0` credits spent, `main` untouched, no production changes or Telegram messages sent.
