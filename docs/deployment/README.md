# Signal Engine — Backup, Recovery & Deployment

## 1. Database Backup & Restoration
- **Backup (`scripts/backup-db.sh`):** Runs `pg_dump`, compresses with `gzip`, verifies archive integrity (`gzip -t` + PostgreSQL footer check), writes `.sha256` checksum, and prunes backups older than 14 days.
- **Restore (`scripts/restore-db.sh`):** Requires `CONFIRM_RESTORE=yes`, validates checksum and dump integrity, and blocks live primary restore while `api`/`worker-*` containers run unless `ALLOW_LIVE_RESTORE=yes`.
- **Verification Drill (`scripts/test-backup-restore-drill.sh`):** Executes an isolated backup-and-restore drill against temporary databases without touching staging/production data.

## 2. Staging Deployment Procedure
1. Build and verify tests locally (`pnpm -r build` + `core`/`api`/`worker`/Python tests).
2. Ensure `/home/deploy/Signal-engine-staging/.env.staging` (`0600`) contains `ADMIN_API_KEY` and `DASHBOARD_ACCESS_TOKEN`.
3. Rebuild target service (`docker build -f /home/deploy/Signal-engine-staging/Dockerfile.api.staging -t signal-engine-staging-api:local /home/deploy/Signal-engine`).
4. Recreate only the updated service (`docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --no-deps --no-build --wait api`).
5. Run post-deployment smoke tests (`GET /api/v1/system/health`, `401` unauthenticated check, `200` authenticated check on `/api/v1/monitoring/experiments/overview` and `/api/v1/dashboard`).

## 3. Production Deployment Checklist
- Requires explicit owner authorization. Never merge to `main`, unpause Telegram, or enable live trading without separate sign-off.
