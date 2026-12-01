# Signal Engine — Product Completion Baseline Assessment

**Branch:** `feat/signal-engine-product-completion` (from `release/one-day-engineering-closeout` @ `b804842d4cc069c8593249c5b347cb9d6cbfd4fa`)
**Date:** 2026-12-01

## 1. Completed Components (Verified Working)
- **Market Data Ingestion (`packages/market-data`, `apps/worker/src/ingestion.ts`)**: `BinanceUsdMProvider` with 19 active crypto perpetuals (`TONUSDT` disabled), 6 timeframes (`1m`–`1d`), closed-candle enforcement (`complete: closeMs < now`), deduplication, gap/stale detection (`validation.ts`), and bounded retry/rate-limit throttling (`http.ts`).
- **Deterministic Signal & Risk Core (`packages/core`)**: Strategy evaluation, `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` (`strategy-selection-engine.ts`), `validateSignalLevels`, `assessSignalRisk`, `computeInitialRisk` & `computePositionSizing` (`risk-engine.ts`), `evaluatePreSendGates` (`signal-output.ts`), `shadow-tracker.ts` state machine, and `simulateTradeOutcome` (`trade-outcome.ts`).
- **AI & News Intelligence (`packages/core/src/deepseek-research.ts`)**: Schema-validated DeepSeek explanations with 12s timeout, cost/token caps, 3-failure/60s circuit breaker, price-hallucination guard (`validateAiContextNote`), and `deterministic_fallback`.
- **Staging Infrastructure & Security**: 10 healthy staging containers (`signal-engine-staging-*`), fail-closed `DashboardGuard` (`DASHBOARD_ACCESS_TOKEN`), `signal_monitor` least-privilege PostgreSQL role, `MONITORING_DATABASE_URL` isolation, `15 */2 * * *` monitoring cron, and protected `EXP-08`, `EXP-09`, `EXP-10` forward-shadow experiments.
- **Backup & Restore Scripts**: `scripts/backup-db.sh`, `scripts/restore-db.sh`, `scripts/test-backup-restore-drill.sh`.

## 2. Incomplete Components & Real Gaps Identified
1. **BullMQ Queue Resilience (`apps/worker/src/queues.ts`)**: Core queues (`ingestionQueue`, `scanQueue`, `paperQueue`, `backtestQueue`, `notificationQueue`, `monitorQueue`) lack `defaultJobOptions` (retry attempts/exponential backoff) and `connection` lacks an explicit `error` event listener.
2. **Unwired Ops Alerting (`apps/worker/src/ops-alerts.ts` vs `monitoring.ts`)**: `evaluateOpsConditions` and `syncOpsAlertsAndNotify` (PSI CPU/memory, dead-letter backlog, AI cost cap, stale-data Telegram auto-pause) are tested in `ops-alerts.spec.ts` but not wired into `runMonitoring()`.
3. **Hypothetical Sizing in Live Scanner (`apps/worker/src/scanner.ts`)**: `computePositionSizing` (`risk-engine.ts`) is not invoked in `processScan()` to attach hypothetical sizing context (`actualUserAccountExposureKnown: false`) to signal explanations.
4. **Dashboard UX & Portfolio Gaps (`apps/api/src/dashboard.ui.ts`, `dashboard.controller.ts`)**:
   - `renderSignals` omits UI controls for `from`/`to` date range and `regime` filters even though the backend API supports them.
   - `renderStrategies` does not display the authoritative `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` portfolio statuses (`QUALIFIED`, `SHADOW_ONLY`, `RESEARCH_RETAINED`, `INSUFFICIENT_EVIDENCE`, `RETIRED`).
   - `renderSignalDetail` displays `d.transitions` as raw JSON rather than a structured lifecycle timeline table.
5. **Operational Documentation Organization**: Existing docs are scattered across 50+ per-milestone folders; standardized `docs/architecture/`, `docs/operations/` (12 runbooks), `docs/security/`, `docs/monitoring/`, `docs/research/`, and `docs/deployment/` are needed.

## 3. Prioritized Implementation Plan
1. **Phase 1–2**: Harden `apps/worker/src/queues.ts`, wire hypothetical sizing into `scanner.ts`, and add comprehensive E2E pipeline & risk/lifecycle tests (`packages/core/src/e2e-pipeline.spec.ts`).
2. **Phase 3**: Add date-range & regime UI filters, authoritative strategy portfolio status badges, and structured lifecycle timeline table in `apps/api/src/dashboard.controller.ts` & `dashboard.ui.ts` (+ API tests).
3. **Phase 4–5**: Wire `ops-alerts.ts` into `apps/worker/src/monitoring.ts`, verify Redis/DB/AI failure resilience, and author `docs/{architecture,operations,security,monitoring,research,deployment}/`.
4. **Phase 6 & Audit**: Verify `EXP-08`/`EXP-09`/`EXP-10`, rebuild staging API if UI/controller updated, run full test suite, conduct independent audit, write `docs/product-completion/*.md`, commit & push.
