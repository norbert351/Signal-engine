# 01 — Node.js Runtime Investigation

**Branch:** `ops/final-deployment-signoff` (from `84a05d5`)  
**Date:** 2026-11-22

---

## 1. Root Cause of the Node 22 vs Node 24 Discrepancy

- Staging containers (`signal-engine-staging-api`, `signal-engine-staging-worker-*`) were running `node:24-alpine` (`v24.22.3`).
- However, repository build definitions (`Dockerfile.api`, `Dockerfile.worker`), GitHub Actions (`.github/workflows/ci.yml`), and the VPS host (`v22.23.2`) were still on Node.js 22, and root `package.json` lacked an `engines` constraint, `.nvmrc`, or `.node-version`.
- As a result, `signal-engine-api:candidate-qual` (`sha256:640cba98caa2485a3832527f4313a4744687491368b04b5f7e5fb1516663a563`) was built from `Dockerfile.api` (`FROM node:22-alpine`), reporting `v22.23.5` inside the container (while prior qualification docs recorded the host `v22.23.2`).

## 2. Runtime Inventory

| Component | Configured Runtime (Before) | Required Runtime | Result (After Standardization) |
|---|---|---|---|
| Local development | Host `node v22.23.2`, no `.nvmrc`/`.node-version` | Node.js `24.x` | `.nvmrc` (`24`), `.node-version` (`24`), `package.json` `engines.node: ">=24.0.0 <25.0.0"` (host remains `v22.23.2` with pnpm engine warning) |
| Build environment | `pnpm@10.20.0`, TypeScript `^5.9.0` | Node.js `24.x`, `pnpm@10.20.0` | Docker multi-stage build on `node:24-alpine` (`v24.22.3`), `pnpm@10.20.0` |
| API Docker image | `Dockerfile.api` `node:22-alpine` (`v22.23.5`) | `node:24-alpine` | `Dockerfile.api` updated to `node:24-alpine` (`v24.22.3` verified in container) |
| Worker Docker image | `Dockerfile.worker` `node:22-alpine` (`v22.23.5`) | `node:24-alpine` | `Dockerfile.worker` updated to `node:24-alpine` (`v24.22.3` verified in container) |
| Research integration | `services/research/Dockerfile` (`python:3.12-slim`) | Python `3.12` | Unchanged (`python:3.12-slim`, HTTP/subprocess boundary) |
| CI environment | `.github/workflows/ci.yml` (`node-version: 22`) | `node-version: 24` | Updated all 3 Node jobs (`node-checks`, `integration-checks`, `parity-checks`) to `node-version: 24` |

## 3. Lockfile & Type Definitions Note

- `pnpm-lock.yaml` SHA-256 remains unchanged: `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`.
- `@types/node` (`^22.0.0`) in workspace `devDependencies` was preserved to avoid silently altering `pnpm-lock.yaml`; TypeScript compilation and Node 24 runtime execution succeeded with zero errors.
