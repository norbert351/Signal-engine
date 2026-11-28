# 03 — Staging Deployment and Container Validation (Phase D — Checkpoint A Executed)

**Date (UTC):** `2026-11-28T00:54Z`  
**Status:** **COMPLETED (Checkpoint A Authorized)**

---

## 1. Pre-Deployment Backup & Rollback Preparation
- Tagged rollback images:
  - `signal-engine-staging-api:pre-stage8`
  - `signal-engine-staging-worker:pre-stage8`
  - `signal-engine-staging-research:pre-stage8`
- Created pre-deployment staging DB backup: `backups/staging_pre_stage8_20261127T234134Z.sql.gz` (`9.7 MiB`, `gzip -t` verified).

## 2. Rebuilt Images & Recreated Containers (from `e77f0cf`, Node.js 24)
- Built `signal-engine-staging-research:local` (`python:3.12-slim`), `signal-engine-staging-api:local` (`node:24-alpine`), and `signal-engine-staging-worker:local` (`node:24-alpine`).
- Executed idempotent `migrate` (`0001`–`0020` verified against `signal_engine_staging`; existing staging data preserved).
- Recreated the 8 staging app/worker/research services (`signal-engine-staging-postgres` and `signal-engine-staging-redis` kept running without recreation).
- **Verified Untouched:** Production (`signal-engine-*`, `:4400`, `uptimeSeconds: 1113788`), `se-pg-test` (`0.0.0.0:15532`), `EXP-08` (`b62f70677f206c08`), `EXP-09` (`f97254aabcaeb0b8`), and `0/6` strategies enabled/approved.

## 3. Post-Deploy Health & Endpoint Verification
- `GET http://127.0.0.1:4401/api/v1/health`: `200 OK` (`nodeVersion: "v24.22.3"`, `database: "ok"`, `tradingExecution: false`)
- `GET http://127.0.0.1:4401/api/v1/dashboard/market-health`: `200 OK` (`total: 36`, `eligibleCount: 4`, `providers: ["binance_usdm", "twelve_data"]`, `TONUSDT` blocked)
- `GET http://127.0.0.1:4401/api/v1/dashboard/live-markets`: `200 OK` (returns non-null `latestCloseTime` timestamps)
- `system_health`: `provider:binance_usdm` (`ok`), `provider:twelve_data` (`degraded`, no key), and all 6 `worker:*` roles (`ok`).
