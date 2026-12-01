# Signal Engine — Security & Environment Reference

## 1. Authentication & Authorization
- **Dashboard (`DashboardGuard`, `apps/api/src/dashboard.guard.ts`)**: Fail-closed. Denies all requests when `DASHBOARD_ACCESS_TOKEN` is missing, empty, or `<16` chars, and compares supplied `x-dashboard-token` / `Authorization: Bearer` via SHA-256 + `timingSafeEqual`.
- **Admin (`AdminGuard`, `apps/api/src/admin.guard.ts`)**: Fail-closed on `ADMIN_API_KEY` (`>=16` chars).
- **Database Isolation (`signal_monitor`)**: Provisioned via `scripts/provision_monitoring_role.sql` (`NOSUPERUSER NOCREATEDB NOCREATEROLE LOGIN`). Granted `SELECT` only on `research_forward_*`, `bot_runtime_state`, `instruments`; `SELECT, INSERT` on `research_monitoring_runs`, `research_experiment_assessments`; `SELECT, INSERT, UPDATE` on `research_monitoring_daily_reports` (no `DELETE`).
- **Connection Isolation**: `scripts/run_experiment_monitoring.mjs` requires `MONITORING_DATABASE_URL` and never falls back to `DATABASE_URL`.
- **Telegram Delivery Safety**: `bot_runtime_state.telegram_signal_delivery.paused = true` and `TELEGRAM_DELIVERY_ENABLED` unset.

## 2. Environment Variables (By Purpose — Values Excluded)
| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Primary application PostgreSQL connection (`api`, `worker`, `migrate`) |
| `MONITORING_DATABASE_URL` | Isolated `signal_monitor` PostgreSQL connection for experiment monitoring |
| `REDIS_URL` | BullMQ queue and worker coordination |
| `DASHBOARD_ACCESS_TOKEN` | Fail-closed authentication token for Dashboard UI & APIs |
| `ADMIN_API_KEY` | Fail-closed authentication key for Admin endpoints |
| `DEEPSEEK_API_KEY`, `AI_PROVIDER`, `AI_DAILY_COST_CAP_USD` | Optional AI analysis & daily spend cap |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_OPS_CHAT_ID`, `TELEGRAM_DELIVERY_ENABLED` | Controlled Telegram ops/signal gating (signal delivery paused) |
