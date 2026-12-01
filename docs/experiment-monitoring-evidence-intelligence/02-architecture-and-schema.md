# Experiment Monitoring & Evidence Quality Intelligence — Architecture & Schema

## 1. Design Principles

- **Strictly Read-Only Monitoring**: The monitoring subsystem observes `EXP-08-FORWARD-SHADOW-V1`, `EXP-09-HTF-A2-BFG-SHADOW-V1`, and `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` without altering strategy logic, frozen configuration hashes, execution schedules, or existing `research_forward_*` tables.
- **Safety Invariants**: `tradingExecution = false`, `autoApproveAllowed = false`, `autoPromotionAllowed = false`, `autoRetrainAllowed = false`, `TONUSDT` remains disabled (`enabled = false`, `available = false`), and `bot_runtime_state.telegram_signal_delivery.paused` remains `true`.
- **Append-Only Persistence**: Monitoring runs and per-experiment assessments are stored in dedicated append-only tables (`research_monitoring_runs`, `research_experiment_assessments`) keyed by `run_key` and `(run_id, experiment_id)`.

## 2. Database Schema (`0023_experiment_monitoring_intelligence.sql`)

| Table | Purpose | Idempotency / Indexes |
| --- | --- | --- |
| `research_monitoring_runs` | Records each monitoring sweep (`run_key`, `monitoring_version`, `trigger_source`, `overall_status`, counts, `summary`, `created_at`) | Unique `run_key`; index `rmr_created_idx` on `created_at` |
| `research_experiment_assessments` | Stores per-experiment assessments linked via `run_id -> research_monitoring_runs(id)` (`operational_status`, `evidence_quality_status`, `unique_observation_days`, `dimensions`, `findings`, `warning_codes`, `assessed_at`) | Unique `(run_id, experiment_id)` (`rea_run_exp_uq`); index `rea_exp_assessed_idx` on `(experiment_id, assessed_at)` |
| `research_monitoring_daily_reports` | Stores daily formatted intelligence report text & structured JSON payload (`report_date_utc`, `overall_status`, `report_text`, `report_payload`) | Unique `report_date_utc`; index `rmdr_created_idx` on `created_at` |

## 3. Repository Layer

Implemented in `packages/database/src/experiment-monitoring-repository.ts`:
- `insertMonitoringRunIdempotentDb(...)`: Transactional `onConflictDoNothing` insert for `research_monitoring_runs` and child `research_experiment_assessments`.
- `upsertMonitoringDailyReportDb(...)`: Idempotent daily report upsert keyed on `report_date_utc`.
- `listMonitoringRunsDb(limit)`, `listExperimentAssessmentsDb(experimentId, limit)`, `listMonitoringDailyReportsDb(limit)`: Read-only query helpers for API endpoints and runner degradation comparisons.

## 4. API & Dashboard Integration

- **Read-Only Endpoints** (`apps/api/src/dashboard.controller.ts`, guarded by `DashboardGuard`):
  - `GET /api/v1/monitoring/experiments/overview`
  - `GET /api/v1/monitoring/experiments/daily-report`
  - `GET /api/v1/monitoring/experiments/:experimentId`
- **Dashboard UI** (`apps/api/src/dashboard.ui.ts`): Section `14. Experiment Monitoring` displaying overall health, portfolio signal/outcome totals, per-experiment execution & evidence quality statuses, composite 5-dimension scores, EXP-10's frozen historical baseline kept separate from forward evidence, and an interactive per-experiment detail/timeline inspector.
