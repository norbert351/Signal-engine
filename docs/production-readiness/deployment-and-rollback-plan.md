# Production Deployment & Rollback Plan (Document Only — NOT AUTHORIZED)

> **Authorization Gate:** Do **NOT** execute without explicit owner command containing `"AUTHORIZE PRODUCTION DEPLOYMENT"`.

## 1. Pre-Deployment Steps
1. Take a verified `pg_dump -Fc` backup of the production database (`signal-engine-postgres-1`) and store under `backups/`.
2. Confirm `EXP-08` (`b62f70677f206c08`) and `EXP-09` (`f97254aabcaeb0b8`) hashes and `tradingExecution=false`.
3. Apply additive migration `packages/database/drizzle/0021_phase3_signal_outbox_and_lifecycle.sql` to production Postgres.
4. Build production images from the approved commit tag and deploy via `docker compose up -d`.
5. Run post-deploy smoke checks (`/api/v1/health`, `/api/v1/system/health`, `/api/v1/dashboard/market-health`, `/api/v1/dashboard/track-record`).

## 2. Rollback Plan
1. Stop updated `api` and `worker-*` containers.
2. Restore previous `candidate-signoff` Docker images (`signal-engine-api:candidate-signoff`, `signal-engine-worker:candidate-signoff`) and restart via `docker compose up -d`.
3. Since migration `0021` is strictly additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`), previous application code remains 100% schema-compatible without destructive DB rollback.
4. If DB restore is required, restore from the pre-deploy `pg_dump -Fc` archive using `CONFIRM_RESTORE=yes bash scripts/restore-db.sh <archive>`.
