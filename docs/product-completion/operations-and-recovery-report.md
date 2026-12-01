# Operational Documentation, Alerting & Recovery Report

## 1. Structured Documentation Created
- `docs/architecture/README.md` — End-to-end data flow, service topology, and signal lifecycle states.
- `docs/operations/runbooks.md` — All 12 operational runbooks (API down, Worker down, Redis unavailable, PostgreSQL unavailable, Market data outage, DeepSeek outage, Monitoring cron failure, Staging dashboard unavailable, Disk low, Failed migration, Failed deployment, Secret rotation).
- `docs/security/README.md` — `DashboardGuard`, `AdminGuard`, `signal_monitor` role, `MONITORING_DATABASE_URL`, Telegram pause, and environment variable reference (without values).
- `docs/monitoring/README.md` — Worker ops monitoring, `ops-alerts.ts`, and `15 */2 * * *` experiment monitoring cron.
- `docs/research/README.md` — Protected `EXP-08`/`EXP-09`/`EXP-10` hashes and authoritative qualification gates.
- `docs/deployment/README.md` — Backup/restore procedures (`backup-db.sh`, `restore-db.sh`, `test-backup-restore-drill.sh`), staging deployment steps, and production checklist.

## 2. Backup & Recovery Notes
- Automated backup integrity verification (`gzip -t`, footer check, `.sha256`, 14-day retention) and safe restore guards (`CONFIRM_RESTORE=yes`, blocking live primary overwrite) are implemented in `scripts/backup-db.sh` and `scripts/restore-db.sh`.
- Scheduling `scripts/backup-db.sh` via cron/systemd remains an operational deployment task.
