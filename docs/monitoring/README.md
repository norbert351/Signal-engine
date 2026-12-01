# Signal Engine — Monitoring & Alerting

## 1. Platform & Ops Monitoring (`apps/worker/src/monitoring.ts`, `ops-alerts.ts`)
- Checks PostgreSQL, Redis, Research service, Binance USD-M, Twelve Data quota, Candle freshness, Host CPU/RAM/Swap/Disk, Worker heartbeats, BullMQ queue depth, Backfill status, and `EXP-10` forward health.
- Wired `syncOpsAlertsAndNotify` into `runMonitoring()` for `ops:stale_market_data` (auto-pausing `telegram_signal_delivery`), `ops:worker_heartbeat_missing`, `ops:disk_usage_high`, and `ops:ai_cost_cap_reached`. Operational notifications use `TELEGRAM_OPS_CHAT_ID` only (isolated from signal delivery).

## 2. Experiment Monitoring Cron (`15 */2 * * *`)
- Script: `scripts/run_experiment_monitoring_cron.sh` -> `scripts/run_experiment_monitoring.mjs`.
- Produces explicit machine-readable statuses: `PERSISTED`, `IDEMPOTENT_DUPLICATE`, `READ_FAILURE`, `PERSISTENCE_FAILURE`, `CONFIGURATION_ERROR`.
- Cron schedule (host local CET / UTC+1):
  - `EXP-08`: `2 * * * *`
  - `EXP-09`: `2 */4 * * *`
  - `EXP-10`: `8 0 * * *`
  - `Monitoring`: `15 */2 * * *`
