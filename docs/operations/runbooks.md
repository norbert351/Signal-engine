# Signal Engine — Operational Runbooks

> **Safety Invariant:** All recovery steps preserve `tradingExecution=false`, `bot_runtime_state.telegram_signal_delivery.paused=true`, `TELEGRAM_DELIVERY_ENABLED` unset, `TONUSDT` disabled, and frozen `EXP-08`/`EXP-09`/`EXP-10` configurations.

## 1. API Service Down
- **Detect:** `curl -sf http://127.0.0.1:4401/api/v1/system/health` fails or `signal-engine-staging-api` unhealthy.
- **Diagnose:** `docker ps --filter name=signal-engine-staging-api` and `docker logs --tail 50 signal-engine-staging-api`.
- **Recover:** `cd /home/deploy/Signal-engine-staging && docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --no-deps api`.
- **Verify:** `curl -sf http://127.0.0.1:4401/api/v1/system/health`.
- **Rollback:** `docker tag` previous image and recreate `api`.
- **Owner Auth:** Required before any production deployment or token rotation.

## 2. Worker Service Down
- **Detect:** `worker-heartbeats` alert in `system_alerts` or `/api/v1/system/health` shows stale worker.
- **Diagnose:** `docker logs --tail 50 signal-engine-staging-worker-<role>`.
- **Recover:** `docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --no-deps worker-<role>`.
- **Verify:** `worker:<role>` status returns `ok` in `/api/v1/system/health`.
- **Rollback:** Restore previous worker image tag if regression.
- **Owner Auth:** Not required for staging container restart; required for production.

## 3. Redis Unavailable
- **Detect:** `redis:unavailable` alert or `docker exec signal-engine-staging-redis redis-cli PING` fails.
- **Diagnose:** `docker logs --tail 50 signal-engine-staging-redis`.
- **Recover:** `docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --no-deps redis`.
- **Verify:** `redis-cli PING` returns `PONG` and worker heartbeats recover.
- **Rollback:** N/A (AOF persisted on `staging_redis_data`).
- **Owner Auth:** Required if flushing queues (`FLUSHDB` is prohibited without review).

## 4. PostgreSQL Unavailable
- **Detect:** `database` healthcheck fails or `READ_FAILURE`/`PERSISTENCE_FAILURE` in monitoring.
- **Diagnose:** `docker logs --tail 50 signal-engine-staging-postgres`.
- **Recover:** `docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --no-deps postgres`.
- **Verify:** `pg_isready` succeeds and `/api/v1/system/health` reports `database: ok`.
- **Rollback:** Restore from verified backup via `scripts/restore-db.sh` into isolated DB first.
- **Owner Auth:** Required before any live DB restore (`ALLOW_LIVE_RESTORE=yes`).

## 5. Market Data Provider Unavailable (Binance / Twelve Data)
- **Detect:** `provider:binance_usdm` or `ops:stale_market_data` alert.
- **Diagnose:** Check `worker-ingestion` logs for HTTP `429`/`418`/`5xx` or timeouts.
- **Recover:** Ingestion retries with bounded exponential backoff; scanner automatically skips stale symbols (`NO_TRADE`). Verify network/API status.
- **Verify:** Candle freshness returns `ok` in `/api/v1/dashboard/market-health`.
- **Rollback:** N/A (fail-closed by design).
- **Owner Auth:** Required before switching or adding paid data providers.

## 6. DeepSeek Unavailable
- **Detect:** `aiStatus` shows `deterministic_fallback` or circuit breaker open.
- **Diagnose:** Check API logs for DeepSeek timeout (`12s`) or HTTP `402`/`429`/`5xx`.
- **Recover:** Deterministic signal engine continues unaffected; verify `DEEPSEEK_API_KEY` quota/status if live AI commentary is desired.
- **Verify:** `/api/v1/dashboard/signals/:key` returns `usedFallback: true` with deterministic matrix.
- **Rollback:** Set `AI_PROVIDER=deterministic` if needed.
- **Owner Auth:** Required before increasing `AI_DAILY_COST_CAP_USD` or adding paid balance.

## 7. Monitoring Cron Failure
- **Detect:** `/tmp/se-experiment-monitoring.log` shows `READ_FAILURE`, `PERSISTENCE_FAILURE`, or `CONFIGURATION_ERROR`.
- **Diagnose:** Inspect `/tmp/se-experiment-monitoring.log` and verify `/home/deploy/.config/signal-engine/monitoring.env` (`0600`).
- **Recover:** Fix DB connectivity or `monitoring.env`, then run `bash scripts/run_experiment_monitoring_cron.sh`.
- **Verify:** JSON output shows `persistenceStatus: "PERSISTED"` or `"IDEMPOTENT_DUPLICATE"` and `exit 0`.
- **Rollback:** Revert `scripts/run_experiment_monitoring.mjs` if regression.
- **Owner Auth:** Required before altering `signal_monitor` DB grants.

## 8. Staging Dashboard Unavailable
- **Detect:** `http://127.0.0.1:4401/api/v1/dashboard` returns `5xx` or connection refused; `401` indicates missing/wrong `x-dashboard-token`.
- **Diagnose:** Check `signal-engine-staging-api` logs and `DASHBOARD_ACCESS_TOKEN` in `.env.staging`.
- **Recover:** Restart `api` service (Runbook 1).
- **Verify:** `GET /api/v1/dashboard` with `x-dashboard-token` returns `200` and Section 14.
- **Rollback:** Revert API image.
- **Owner Auth:** Required to share or rotate `DASHBOARD_ACCESS_TOKEN`.

## 9. Disk Space Critically Low
- **Detect:** `df -h` >= 85% or `ops:disk_usage_high` alert.
- **Diagnose:** `du -sh /home/deploy/Signal-engine-staging/backups/* /var/lib/docker/*`.
- **Recover:** Prune old backups (`>14d`, handled by `backup-db.sh`) and unused Docker build cache (`docker builder prune -f`). Never delete `research/` archives or DB volumes.
- **Verify:** `df -h` below 80%.
- **Rollback:** N/A.
- **Owner Auth:** Required before deleting any research archive or historical snapshot.

## 10. Failed Migration
- **Detect:** `signal-engine-staging-migrate` exits non-zero.
- **Diagnose:** `docker logs signal-engine-staging-migrate`.
- **Recover:** Inspect failed SQL in `packages/database/drizzle/`, restore pre-migration backup on isolated DB to test fix, then re-run forward migration.
- **Verify:** `drizzle.__drizzle_migrations` matches expected count and tables exist.
- **Rollback:** Restore pre-migration `pg_dump` backup (DDL changes are not auto-reversed).
- **Owner Auth:** Required before any destructive schema rollback on staging/prod.

## 11. Failed Deployment
- **Detect:** Container healthcheck fails after image rebuild/restart.
- **Diagnose:** `docker logs --tail 100 <container>`.
- **Recover:** Re-tag previous known-good image and run `docker compose up -d --no-deps <service>`.
- **Verify:** `docker ps` shows `healthy` and `/api/v1/system/health` passes.
- **Rollback:** Checkout previous Git commit and rebuild.
- **Owner Auth:** Required for production deployments.

## 12. Secret Rotation
- **Detect:** Scheduled rotation or suspected credential exposure.
- **Diagnose:** Audit `.env.staging`, `/home/deploy/.config/signal-engine/monitoring.env`, and `signal_monitor` role.
- **Recover:** Generate new random token/password (`openssl rand -hex 32`), update `.env.staging` (`0600`) or `monitoring.env` (`0600`) + `provision_monitoring_role.sql`, and recreate affected service (`api` or monitoring test).
- **Verify:** Old token returns `401`; new token returns `200`; `signal_monitor` cron succeeds.
- **Rollback:** Restore previous secret in `.env` and restart.
- **Owner Auth:** Required for production secret rotation.
