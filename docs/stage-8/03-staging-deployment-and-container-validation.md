# 03 — Staging Deployment Readiness & Authorization Checkpoint (Phase D)

**Date (UTC):** `2026-11-27T23:37Z`  
**Status:** **STOPPED AT OWNER AUTHORIZATION CHECKPOINT A**

---

## 1. Staging Rebuild Authorization Report (Checkpoint A)

Live staging containers (`signal-engine-staging-*`) were created on `2026-11-19` and do not run `839db01` (or `3966ba6`). Per Stage 8 Section 7 & Section 16 (Checkpoint A), staging rebuild/restart is **halted pending explicit owner authorization**.

1. **Exact Containers Affected:**
   - `signal-engine-staging-api`
   - `signal-engine-staging-worker-ingestion`
   - `signal-engine-staging-worker-scanner`
   - `signal-engine-staging-worker-paper`
   - `signal-engine-staging-worker-notifications`
   - `signal-engine-staging-worker-backtests`
   - `signal-engine-staging-worker-monitor`
   - `signal-engine-staging-research`
   - `signal-engine-staging-migrate` (one-shot)
2. **Exact Images to Be Built (Node.js 24):**
   - `signal-engine-staging-api:local` (`Dockerfile.api`)
   - `signal-engine-staging-worker:local` (`Dockerfile.worker`)
   - `signal-engine-staging-research:local` (`services/research/Dockerfile`)
3. **Exact Services to Be Restarted:** The 8 staging app/worker/research services above (`signal-engine-staging-postgres` and `signal-engine-staging-redis` remain up with `--no-recreate`).
4. **Ports Affected:** `127.0.0.1:4401->4400/tcp` (`signal-engine-staging-api`). **`se-pg-test` on `0.0.0.0:15532` is untouched.**
5. **Databases Affected:** `signal_engine_staging` inside `signal-engine-staging-postgres` (existing staging data preserved).
6. **Volumes Affected:** Existing staging Postgres & Redis volumes preserved (no `-v` removal).
7. **Environment Files Referenced:** `.env.staging` (contents never printed or modified).
8. **Migration Impact:** `packages/database/dist/migrate.js` runs idempotent SQL migrations (`0001`–`0020`); `EXP-08` and `EXP-09` rows preserved.
9. **Backup / Rollback Plan:** Run `scripts/backup-db.sh` against staging Postgres prior to `migrate`, and tag previous `:local` images (`:pre-stage8`) before `docker compose build` so rollback is a `docker tag` + `up -d` without touching production.
10. **Expected Downtime:** ~15–30 seconds on `127.0.0.1:4401` during container recreation.
11. **Production Exclusion:** Production (`signal-engine-*`, `:4400`, `.env`, `signal_engine` DB) is **100% excluded**.
