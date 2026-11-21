# 06 — Deployment Candidate Build

## 1. Why Staging Returned `HTTP 404` for Dashboard Routes
- Running `signal-engine-staging-api` container (`127.0.0.1:4401->4400/tcp`) runs image `signal-engine-staging-api:local` (`834ae8c269a1`), built on **`2026-11-19 07:59:47 +0100`** — prior to the addition of `DashboardController` and `dashboard.ui.ts`.

## 2. Candidate Build Metadata
- **Source Branch / Commit**: `ops/operational-readiness-deployment-preparation` @ `b1fc4cb`
- **Dockerfile**: [Dockerfile.api](file:///home/deploy/Signal-engine/Dockerfile.api) (`node:22-alpine` multi-stage build, `pnpm install --frozen-lockfile`, `pnpm --filter @signal-engine/api... build`, non-root `USER node`)
- **Lockfile SHA-256 (`pnpm-lock.yaml`)**: `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`
- **Candidate Image Tag**: `signal-engine-api:candidate-ops`
- **Candidate Image Digest**: `sha256:c914f158bf9f03ec05500bee1bf6b722076552ae66e5e9918e049426cc42b188`
- **Build Duration**: `105.1s` (zero errors, zero secrets embedded in image)
