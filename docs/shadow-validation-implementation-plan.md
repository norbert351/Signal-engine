# Shadow Validation Implementation Plan (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/continuous-shadow-validation`

## Sequential Stages
1. **Stage 0 (Complete):** Baseline audit, lifecycle trace, gap analysis, and plan.
2. **Stage 1 & 2 (Database & Scheduler):** Add reversible migration `0015_continuous_shadow_validation.sql` (`shadow_signal_transitions`, `shadow_job_runs`, `shadow_checkpoints`, `shadow_reports`, and outcome columns on `shadow_signal_evaluations`). Wire `shadow-evaluation` BullMQ queue & recurring worker in `apps/worker/src/main.ts` with incremental candle checkpoints, deterministic job IDs, and failure/retry tracking.
3. **Stage 2, 3 & 4 (Lifecycle, Ambiguous Candles & Accounting):** Upgrade `packages/core/src/shadow-tracker.ts` with full state machine (`DETECTED..CANCELLED`), `AMBIGUOUS_INTRABAR` detection, lower-timeframe resolution hierarchy, gap-through pricing, immutable transitions, and `computeShadowPerformance()` + `reconcileShadowEvaluations()`.
4. **Stage 5, 6, 7 & 8 (Coverage, Reports & Read-Only API):** Add instrument readiness matrix (`CONFIGURED`..`VALIDATED`), daily & weekly reproducible report generator, and read-only endpoints in `apps/api/src/intelligence.controller.ts`.
5. **Stage 9, 10, 11 & 12 (Staging Migration, Live Observation, Failure Tests & Full Suite):** Apply migrations `0014` & `0015` to `signal_engine_staging`, execute real recurring shadow evaluation cycles against `signal_engine_staging`, run reliability/recovery tests, run `pnpm typecheck`, `pnpm build`, `pnpm test --concurrency=2`, and `services/research pytest -q`, and deliver `docs/signal-lifecycle-verification-and-shadow-validation-final-report.md`.
