# 01. Implementation Plan: Experiment Monitoring & Evidence Quality Intelligence

## 1. Verified Baseline

- **Branch**: `feat/experiment-monitoring-evidence-intelligence` (from `1c670ef2bc4ab56114459c73dc76e2bd95cb5403`)
- **Monitored Experiments**:
  - `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, hash `b62f70677f206c08`, cron `2 * * * *`, `4` accepted / `13` rejected)
  - `EXP-09-HTF-A2-BFG-SHADOW-V1` (`RUNNING`, hash `f97254aabcaeb0b8`, cron `2 */4 * * *`, `16` accepted / `177` rejected)
  - `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`RUNNING`, hash `6c454019d7daddf2`, cron `8 0 * * *`, `1` daily snapshot `2026-12-01`, `0` signals)
- **Safety State**: `tradingExecution=false`, `autoPromotionAllowed=false`, `autoRetrainAllowed=false`, `bot_runtime_state.telegram_signal_delivery.paused=true`.

## 2. Architecture & Deliverables

1. **Core Engine (`packages/core/src/experiment-monitoring.ts`)**:
   - Registry-based experiment profiles, UTC & `Africa/Lagos` schedule/cadence evaluation, unique forward observation-day deduplication (never inflating same-day repeated invocations), 5-dimension evidence quality scoring, chronological forward timeline, trend/degradation detection, authoritative statistical readiness gates, and deterministic daily report formatter.
2. **Database (`0023_experiment_monitoring_intelligence.sql`, `schema.ts`, `experiment-monitoring-repository.ts`)**:
   - Append-only `research_monitoring_runs`, `research_experiment_assessments`, and idempotent `research_monitoring_daily_reports` with unique/indexed constraints and zero mutations to existing `research_forward_*` evidence.
3. **API & Dashboard (`apps/api/src/dashboard.controller.ts`, `dashboard.ui.ts`)**:
   - Read-only endpoints (`monitoring/experiments/overview`, `monitoring/experiments/:experimentId`, `monitoring/experiments/daily-report`) + Dashboard Section `14. Experiment Monitoring`.
4. **Lightweight Scheduled Runner (`scripts/run_experiment_monitoring.mjs`, `scripts/run_experiment_monitoring_cron.sh`)**:
   - Independent `:15 */2 * * *` cron, lockfile + memory preflight, zero heavy backtests, zero Telegram dispatches.
5. **Testing & Independent Audit**:
   - Comprehensive unit/integration tests + independent subagent audit + full monorepo regression + GitHub push.
