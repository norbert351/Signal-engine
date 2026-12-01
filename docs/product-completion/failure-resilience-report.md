# Failure Resilience & Recovery Report

## 1. Implemented Resilience Hardening
- **BullMQ & Redis (`apps/worker/src/queues.ts`):** Added `connection.on("error", ...)` handler and bounded `defaultJobOptions` (`attempts: 3`, exponential backoff `delay: 5000`, `removeOnComplete: 100`, `removeOnFail: 500`) on `ingestionQueue`, `scanQueue`, `paperQueue`, `backtestQueue`, `notificationQueue`, and `monitorQueue`.
- **Operational Alerting (`apps/worker/src/monitoring.ts`):** Wired `syncOpsAlertsAndNotify` from `apps/worker/src/ops-alerts.ts` into `runMonitoring()`, isolated to `TELEGRAM_OPS_CHAT_ID` so operational alerts never touch signal delivery.
- **Monitoring Runner (`scripts/run_experiment_monitoring.mjs`):** Explicit fail-closed boundaries for `CONFIGURATION_ERROR`, `READ_FAILURE`, `PERSISTENCE_FAILURE`, `IDEMPOTENT_DUPLICATE`, and `PERSISTED` with credential redaction and non-zero CLI exit codes (`6/6` passed in `scripts/experiment_monitoring_runner.test.mjs`).

## 2. Verified Resilience Suites
- `@signal-engine/worker` (`78/78` passed against `se-pg-test`): covers `telegram-security.spec.ts` (`19/19`), `telegram-pipeline.spec.ts` (`2/2`), `ops-alerts.spec.ts` (`2/2`), `backtests.spec.ts` (`22/22`), `intelligence-worker.spec.ts` (`6/6`), `exp10-monitoring-and-cycle.spec.ts` (`3/3`), `operational.spec.ts` (`9/9`).
- **Limitation:** `runMonitoring()` currently wires live values for `staleSymbolCount`, `missingHeartbeats`, `dbHealthy`, `redisHealthy`, `diskUsedPct`, and `aiDailySpendUsd`/`aiDailyCapUsd`, while passing `0` placeholders for `queueWaitCount`, `stalledJobCount`, `failedJobCount`, `binanceErrorCount`, `cpuPsiAvg60`, `memPsiAvg10`, and `deadLetterCount` (already monitored separately in `checkQueuesAndBacktests`, `checkBinance`, `checkHost`, and `checkNotifications`).
