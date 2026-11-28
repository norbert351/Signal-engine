# 07 — Dashboard and Live Browser Acceptance (Phase H — Live Staging `:4401`)

**Date (UTC):** `2026-11-28T00:54Z`  
**Status:** **PASSED (10/10 Views, 4/4 Viewports on Live Staging `http://127.0.0.1:4401`)**

---

## 1. Execution Scope
- **Target:** Live rebuilt staging API (`http://127.0.0.1:4401`, `nodeVersion: v24.22.3`).
- **Runner:** `PLAYWRIGHT_DOCKER_IMAGE=mcr.microsoft.com/playwright:v1.50.0-noble` (`Chromium 133.0.6943.16`) via `tests/browser/run-browser-acceptance.sh` (updated to include View 10 `Market Scanner`).

---

## 2. Results
- **Auth & Secret Safety:** `tokenInHtml: false` (`DASHBOARD_ACCESS_TOKEN` unset in staging env; `AdminGuard` routes protected).
- **10/10 Views Passed:**
  - `overview`: `true`
  - `signals`: `true` (`inspectedDetail: true`)
  - `strategies`: `true`
  - `intelligence`: `true` (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `XRPUSDT` -> `ANALYZED`; `EUR_USD`, `GBP_USD`, `USD_JPY`, `XAU_USD` -> `UNAVAILABLE_HONEST`)
  - `analytics`: `true` (`resolvedTrades: 5`)
  - `research`: `true`
  - `experiments`: `true` (`seededExperimentsPresent: true`)
  - `notifications`: `true`
  - `settings`: `true`
  - `scanner` (**View 10 Market Scanner**): `true`
- **4/4 Viewports (Zero Horizontal Overflow):**
  - `1440x900`, `1366x768`, `768x1024`, `390x844` — all `horizontalOverflowOverview: false`, `horizontalOverflowSignals: false`, `horizontalOverflowScanner: false`.
- **Errors:** `consoleErrors: []`, `pageErrors: []`, `failedRequests: []`.
