# 03 — Browser Test Environment

**Date:** 2026-11-22

---

## 1. Architecture & Isolation

- **Host Constraint:** Native VPS Chromium (`/home/deploy/.cache/ms-playwright/chromium-1140`) lacks `libatk-1.0.so.0`, and `deploy` has no passwordless `sudo`. No GUI/ATK packages were added to the VPS OS or production Dockerfiles.
- **Execution Environment:** Transient Playwright container (`mcr.microsoft.com/playwright:v1.50.0-noble`, Chromium `133.0.6943.16`, Linux) connected over `--network host` to the isolated candidate `se-api-candidate-signoff` bound strictly to `127.0.0.1:14402` (backed by `se-pg-test` on `127.0.0.1:15532`).
- **Cleanup:** Container and `tests/browser/node_modules` were removed after test execution; `mcr.microsoft.com/playwright:v1.50.0-noble` image was removed via `docker rmi` so no heavyweight browser infrastructure remains on the VPS.

## 2. Reproducible Test Suite

- **Files:** `tests/browser/package.json`, `tests/browser/dashboard.spec.mjs`, `tests/browser/run-browser-acceptance.sh`.
- **Command (local or via transient container):**
  ```sh
  PLAYWRIGHT_DOCKER_IMAGE=mcr.microsoft.com/playwright:v1.50.0-noble \
  DASHBOARD_BASE_URL=http://127.0.0.1:14402 \
  DASHBOARD_ACCESS_TOKEN=<token> \
  SCREENSHOT_DIR=/tmp/signal-engine-browser-screenshots \
  bash tests/browser/run-browser-acceptance.sh
  ```
- **Credentials:** Passed via `DASHBOARD_ACCESS_TOKEN` environment variable; never committed to Git or embedded in HTML/bundles.
