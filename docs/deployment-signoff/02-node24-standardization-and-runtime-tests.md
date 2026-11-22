# 02 — Node.js 24 Standardization and Runtime Tests

**Commit:** `0d234ec`  
**Date:** 2026-11-22

---

## 1. Standardization Changes

- `package.json`: Added `"engines": { "node": ">=24.0.0 <25.0.0", "pnpm": "10.20.0" }`.
- `.nvmrc` & `.node-version`: Created with `24`.
- `Dockerfile.api` & `Dockerfile.worker`: Standardized both `build` and runtime stages on `node:24-alpine` and added `CI=true pnpm install --prod --frozen-lockfile` after building so development-only dependencies are excluded from the production runtime image.
- `.github/workflows/ci.yml`: Updated `node-version: 24` in `node-checks`, `integration-checks`, and `parity-checks`.
- `docs/development.md`: Documented Node.js `24.x` (`node:24-alpine`) and `pnpm@10.20.0`.
- `apps/api/src/health.controller.ts` & `apps/api/src/system.controller.ts`: Added `nodeVersion: process.version` to `/api/v1/health` and `/api/v1/system/resources` (`process`).

## 2. Candidate Build Record

- **Source Commit:** `0d234ec` (plus browser/EXP-08 prep commits `c06da48`, `0b3c06f`)
- **Node.js Version (in-container):** `v24.22.3`
- **pnpm Version:** `10.20.0`
- **Docker Base Image:** `node:24-alpine`
- **Lockfile SHA-256:** `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`
- **API Image Tag / Digest / Size:** `signal-engine-api:candidate-signoff` / `sha256:9855e43f9290aa90ea55701ff09008d56dccdf77487004e8fc8d209df9019eea` / `617MB`
- **Worker Image Tag / Digest / Size:** `signal-engine-worker:candidate-signoff` / `sha256:5227b3df16effb506b42937af5e7b03bcbe941309bd550fdea60401447bb94de` / `616MB`
- **Previous Candidate (Node 22):** `signal-engine-api:candidate-qual` (`sha256:640cba98caa2485a3832527f4313a4744687491368b04b5f7e5fb1516663a563`, `612MB`, `v22.23.5`)

## 3. Isolated Runtime Regression (Node 24)

- **API Startup & Health (`127.0.0.1:14402` -> `se-pg-test`):** `GET /api/v1/health` returned HTTP `200` with `nodeVersion: "v24.22.3"`, `database: "ok"`, `tradingExecution: false`.
- **Resource Endpoint:** `GET /api/v1/system/resources` returned HTTP `200` with `process.nodeVersion: "v24.22.3"`.
- **Auth & Safety:** Unauthenticated `GET /api/v1/dashboard/overview` returned `401`; `GET /api/v1/dashboard/market-intelligence?symbol=TONUSDT` returned `400`.
- **DB Outage Behavior (`127.0.0.1:15599` closed port):** `GET /api/v1/health` returned HTTP `503` (`{"status":"error","service":"signal-engine-api","database":"unavailable","tradingExecution":false}`).
- **Worker Startup & Graceful Shutdown (`WORKER_ROLE=monitor` -> `se-pg-test` + isolated `se-redis-test` on `16379`):** Logged `Signal Engine workers started for role(s): monitor. Strategy configs remain disabled by default.` and exited cleanly on `SIGTERM` with `ExitCode=0`.
