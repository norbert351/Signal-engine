# 08 — Isolated Runtime and Rollback Rehearsal

## 1. Isolated Candidate Verification (`signal-engine-api:candidate-qual` on `127.0.0.1:14402`)
- `GET /api/v1/health`: `HTTP 200` (`5.57 ms`)
- `GET /api/v1/system/resources`: `HTTP 200` (`6.94 ms`)
- `GET /api/v1/dashboard/overview` (unauthenticated): `HTTP 401`
- `GET /api/v1/dashboard/overview` (authenticated, `DEEPSEEK_API_KEY` configured): `HTTP 200`, `degraded: false`, `databaseAvailable: true`, `aiStatus: { deepseekConfigured: true, mode: "DEEPSEEK_LIVE" }`
- `GET /api/v1/dashboard/market-intelligence?symbol=TONUSDT`: `HTTP 400`
- **DB Outage Test (`127.0.0.1:15599` closed port)**: `/api/v1/health` returned `HTTP 503`; `/api/v1/dashboard/overview` returned `{ degraded: true, databaseAvailable: false }`.

## 2. Controlled Rollback Rehearsal
1. Stopped `signal-engine-api:candidate-qual` container `se-api-candidate-ops`.
2. Started previous candidate `signal-engine-api:candidate-ops` (`sha256:c914f158...`) on `127.0.0.1:14402` -> `se-pg-test`.
3. Verified `GET /api/v1/health` -> `HTTP 200` (`5.15 ms`) and `GET /api/v1/dashboard` -> `HTTP 200` (`7.54 ms`).
4. Stopped `se-api-candidate-ops` cleanly (`0` candidate containers left running). Staging & production containers were never touched.

## 3. Staging / Production Deployment Runbook (Owner Approval Required)
1. **Pre-checks**: Verify `EXP-08`/`EXP-09` not mid-cycle (`ls /tmp/exp*.lock`), take `pg_dump` backup, confirm `.env` has `ADMIN_API_KEY`, `DASHBOARD_ACCESS_TOKEN` (>= 16 chars), `DEEPSEEK_API_KEY`.
2. **Tag previous**: `docker tag signal-engine-staging-api:local signal-engine-staging-api:previous`.
3. **Cutover**: `docker tag signal-engine-api:candidate-qual signal-engine-staging-api:local && docker compose up -d --no-deps api`.
4. **Post-checks**: `curl -sf http://127.0.0.1:4401/api/v1/health`, `curl -sf http://127.0.0.1:4401/api/v1/system/resources`, verify `aiStatus.mode`.
5. **Rollback**: `docker tag signal-engine-staging-api:previous signal-engine-staging-api:local && docker compose up -d --no-deps api`.
