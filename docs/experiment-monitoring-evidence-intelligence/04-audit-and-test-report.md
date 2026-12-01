# Independent Audit & Test Report

## 1. Independent Audit Findings & Remediations

An independent code and security audit reviewed `packages/core/src/experiment-monitoring.ts`, `packages/database/drizzle/0023_experiment_monitoring_intelligence.sql`, `packages/database/src/experiment-monitoring-repository.ts`, `scripts/run_experiment_monitoring.mjs`, `scripts/run_experiment_monitoring_cron.sh`, `apps/api/src/dashboard.controller.ts`, and `apps/api/src/dashboard.ui.ts`.

| Severity | Finding | Remediation |
| --- | --- | --- |
| Medium | `MISSED` status unreachable when `lastEvaluationAtMs !== null` because `nowMs - prevExpectedMs < profile.cadenceMs` | Updated `assessExperimentMonitoring` to check `lastEvalMs < prevExpectedMs - profile.cadenceMs` for `MISSED`, with unit test verification |
| Medium | Section 14 UI field names mismatched DB/core payload (`compositeScore`, `readinessJson`, `totalAcceptedSignals`, `executedAtUtc`, `alertsJson`, `assessedAtUtc`) | Aligned `apps/api/src/dashboard.ui.ts` with exact Drizzle & core assessment fields (`dimensions`, `statisticalReadiness`, `totalAcceptedSignalsByExperiment`, `createdAt`, `degradationAlerts`, `assessedAt`) |
| Medium | `DashboardController.readLatestMonitoringReportFile()` expected `.report` / `.report.experiments` wrapper instead of top-level `DailyExperimentReportPayload` | Updated `apps/api/src/dashboard.controller.ts` to read top-level `fileReport` and `fileReport.assessments` |
| Low | Non-atomic lockfile creation (`existsSync` + `writeFileSync`) in `scripts/run_experiment_monitoring.mjs` | Replaced with atomic `{ flag: "wx" }` lock creation with dead-PID stale lock recovery |

## 2. Verified Controls (No Defects)

- `Africa/Lagos` (`+01:00`) formatting and same-day observation deduplication verified.
- Append-only transactional DB persistence (`onConflictDoNothing`) and zero mutation of `research_forward_*` tables verified.
- Read-only `@Get` API endpoints guarded by `DashboardGuard`, static routes ordered before `:experimentId`, and XSS escaping via `esc(...)` verified.
