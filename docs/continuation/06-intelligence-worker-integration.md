# 06 — Intelligence Worker Integration

**Date (UTC):** `2026-11-27T18:00Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Root Cause Analysis

`apps/worker/src/intelligence-worker.ts` already defined `startIntelligenceQueueWorkers()`, while `apps/worker/src/queues.ts` exported `ALL_INTELLIGENCE_QUEUES` and `apps/worker/src/monitoring.ts` already inspected their BullMQ queue counts. However, `apps/worker/src/main.ts` only registered `["ingestion", "scanner", "paper", "notifications", "backtests", "monitor"]` and never imported or wired `intelligence-worker.ts`.

---

## 2. Queue, Dependency & Safety Audit

- **Consumed Queues (9 BullMQ queues on shared Redis `connection`, `bull:<queueName>:*`):**
  1. `news-ingestion` -> `processRawNewsBatch`
  2. `news-normalization` -> `processRawNewsBatch`
  3. `news-analysis` -> `processRawNewsBatch`
  4. `event-calendar-sync` -> `processGlobalEventsBatch`
  5. `event-monitoring` -> `processGlobalEventsBatch`
  6. `event-impact-analysis` -> `processGlobalEventsBatch`
  7. `event-trading-analysis` -> `evaluateEventTradingForEvent`
  8. `ai-reasoning` -> `processRawNewsBatch`
  9. `intelligence-reporting` -> `generateAndPersistDailyIntelligenceReport`
- **Dependencies:** `@signal-engine/core` (`NewsIntelligenceService`, `EventNormalizationService`, `FastProcessingLayer`, `AiProviderRegistry`, `CentralIntelligenceService`, `PreEventPositioningService`, `PostEventMomentumService`, `PostEventReversalService`, `TradingKnowledgeService`) and `@signal-engine/database` (`intelligence-repository`, `scanner-repository`).
- **Overlap:** Zero overlap with the 6 existing worker queues (`market-ingestion`, `market-scan`, `shadow-evaluation`, `paper-tracking`, `notification-delivery`, `backtests`, `monitoring`).
- **Event Strategy & Notification Safety:**
  - `evaluateEventTradingForEvent` checks `Boolean(configRow?.enabled && configRow?.approved)` from `event_strategy_configs`. Disabled/unapproved strategies remain `"pending_validation"` or `"rejected"` and are never `"published"`.
  - None of the 9 queue handlers dispatch production Telegram notifications (`enqueueGuardedIntelligenceNotification` is not invoked by queue handlers and independently requires `authorized === true` and `strategyEnabled && strategyApproved` for `event_trade`).
- **Retry & Shutdown:** `intelligenceQueueOptions` configures `attempts: 3`, exponential backoff (`delay: 2000`), `removeOnComplete: 100`, `removeOnFail: 500`. Workers run with `concurrency: 1` and `limiter: { max: 20, duration: 60_000 }`.

---

## 3. Implementation (Default Disabled)

- Added `resolveIntelligenceWorkerConfig(env)`, `buildIntelligenceJobId(queueName, dedupeKey)`, `INTELLIGENCE_QUEUE_NAMES`, and `startIntelligenceWorkersIfEnabled(options)` in `apps/worker/src/intelligence-worker.ts`.
- Wired `"intelligence"` role into `apps/worker/src/main.ts` and `apps/worker/src/healthcheck.ts` behind explicit opt-in:
  - Default (`WORKER_ROLE=all` or unset, `ENABLE_INTELLIGENCE_WORKER` unset/`"false"`): **disabled** (0 intelligence workers started).
  - Explicit enablement (`ENABLE_INTELLIGENCE_WORKER=true` or `WORKER_ROLE=intelligence` when `ENABLE_INTELLIGENCE_WORKER !== "false"`): starts all 9 workers and closes both workers and `ALL_INTELLIGENCE_QUEUES` on `SIGINT`/`SIGTERM`.
- Added isolated unit tests in `apps/worker/src/intelligence-worker.spec.ts` covering disabled config, enabled config, queue registration, graceful startup/shutdown, duplicate job prevention, retry config, and failure isolation.
