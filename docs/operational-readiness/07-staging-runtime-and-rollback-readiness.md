# 07 — Staging Runtime and Rollback Readiness

## 1. Isolated Runtime Verification (`se-api-candidate-ops`)
Candidate image `signal-engine-api:candidate-ops` was started in an isolated container on `127.0.0.1:14402` connected to `se-pg-test` (`127.0.0.1:15532`) with `DASHBOARD_ACCESS_TOKEN` enabled, then stopped cleanly after verification:
- `GET /api/v1/health`: `HTTP 200` (`5.4 ms`)
- `GET /api/v1/system/resources`: `HTTP 200` (`7.4 ms`)
- `GET /api/v1/dashboard`: `HTTP 200` (`4.6 ms`)
- `GET /api/v1/dashboard/overview` (no token): `HTTP 401`
- `GET /api/v1/dashboard/overview` (wrong token): `HTTP 401`
- `GET /api/v1/dashboard/overview` (valid `x-dashboard-token`): `HTTP 200` (`173.8 ms`)
- `GET /api/v1/dashboard/signals?limit=10&sortBy=rr_desc`: `HTTP 200` (`23.1 ms`)
- `GET /api/v1/dashboard/strategies`: `HTTP 200` (`26.6 ms`)
- `GET /api/v1/dashboard/live-markets`: `HTTP 200` (`34.2 ms`)
- `GET /api/v1/dashboard/market-intelligence?symbol=BTCUSDT`: `HTTP 200` (`64.0 ms`)
- `GET /api/v1/dashboard/market-intelligence?symbol=TONUSDT`: `HTTP 400` (`5.0 ms`)
- `GET /api/v1/analytics/performance`: `HTTP 200` (`30.2 ms`)
- `GET /api/v1/analytics/risk`: `HTTP 200` (`22.2 ms`)
- `GET /api/v1/notifications`: `HTTP 200` (`26.2 ms`)

## 2. Rollback Plan
- **Previous Staging API Image**: `signal-engine-staging-api:local` (`834ae8c269a1`, built `2026-11-19`)
- **Candidate API Image**: `signal-engine-api:candidate-ops` (`sha256:c914f158bf9f03ec05500bee1bf6b722076552ae66e5e9918e049426cc42b188`)
- **Database Compatibility**: No new DB migrations were introduced by the dashboard/API/resource changes; schema remains 100% backwards-compatible.
- **Rollback Procedure** (when authorized to deploy to staging):
  1. Re-tag `signal-engine-staging-api:previous` before cutover (`docker tag signal-engine-staging-api:local signal-engine-staging-api:previous`).
  2. To roll back: `docker tag signal-engine-staging-api:previous signal-engine-staging-api:local && docker compose -f docker-compose.staging.yml up -d --no-deps api`.
  3. Verify `curl -sf http://127.0.0.1:4401/api/v1/health`.
- **Production Deployment**: **Not performed.**
