# 07 — Dashboard and Live Browser Acceptance (Phase H)

**Date (UTC):** `2026-11-27T23:39Z`  
**Status:** **Passed on Isolated Ephemeral API (`839db01`); Live Staging Blocked on Checkpoint A**

---

## 1. Execution Scope

- **Target:** Isolated ephemeral API (`node apps/api/dist/main.js`) bound to `127.0.0.1:14402` backed by `se-pg-test` (`15532`), running `PLAYWRIGHT_DOCKER_IMAGE=mcr.microsoft.com/playwright:v1.50.0-noble` (`Chromium 133.0.6943.16`) via `tests/browser/run-browser-acceptance.sh`.
- **Live Staging (`:4401`):** Not rebuilt/restarted (gated on **Owner Authorization Checkpoint A**).

---

## 2. Browser Acceptance Results

- **Authentication & Secret Safety:**
  - Unauthenticated `/api/v1/dashboard/overview`: `401`
  - Wrong `x-dashboard-token`: `401`
  - Valid token unlock: `true`
  - Token leaked in HTML: `false`
- **Views Verified (`passed: true`):**
  - `overview`, `signals`, `strategies`, `intelligence`, `analytics`, `research`, `experiments`, `notifications`, `settings`
  - Note: `10. Market Scanner` view was added in `3966ba6` and is verified via `dashboard.controller.spec.ts` (`marketHealth()`), though `tests/browser/dashboard.spec.mjs` does not yet include a dedicated click-through for `data-view="scanner"`.
- **Responsive Viewports (Zero Horizontal Overflow):**
  - `1440x900`: `horizontalOverflowOverview: false`, `horizontalOverflowSignals: false`
  - `1366x768`: `horizontalOverflowOverview: false`, `horizontalOverflowSignals: false`
  - `768x1024`: `horizontalOverflowOverview: false`, `horizontalOverflowSignals: false`
  - `390x844`: `horizontalOverflowOverview: false`, `horizontalOverflowSignals: false`
- **Errors:** `pageErrors: []`, `failedRequests: []` (6 expected 404 resource logs in empty test DB; 0 HTTP 500s).
