# 10 — Final Integrated Validation (Phase K)

**Date (UTC):** `2026-11-28T00:54Z`  
**Verified Branch:** `ops/final-deployment-signoff`

---

## 1. Complete Verification Matrix

| Suite | Command | Result |
|---|---|---|
| **Build** | `pnpm build` | **5/5 tasks passed** |
| **Typecheck** | `pnpm typecheck` | **8/8 tasks passed** |
| **Monorepo Unit & DB Integration** | `TEST_DATABASE_URL="postgresql://test:test@127.0.0.1:15532/signal_test" pnpm test -- --run` | **8/8 tasks passed** (`api` 38/38, `worker` 47/47, `core` 130/130, `market-data` 46 passed / 4 live skipped, `database` 14/14 integration) |
| **Python Research** | `services/research/.venv/bin/pytest services/research/tests -q` | **71/71 passed** |
| **TS/Python Parity** | `node tests/parity/compare.mjs` | **6/6 strategies `PARITY_OK`** (96 fixtures, 0 material differences) |
| **Backup & Restore Drill** | `DRILL_ADMIN_DATABASE_URL=... postgres:16-alpine bash scripts/test-backup-restore-drill.sh` | **`DRILL_SUCCESS`** (`20\|24\|6\|0\|2\|1\|1`, backup `2ms`, restore `7ms`) |
| **Live Staging Browser Acceptance** | `PLAYWRIGHT_DOCKER_IMAGE=mcr.microsoft.com/playwright:v1.50.0-noble DASHBOARD_BASE_URL=http://127.0.0.1:4401 bash tests/browser/run-browser-acceptance.sh` | **10/10 views passed** (incl. View 10 `Market Scanner`), **4/4 viewports** (`0` overflow, `0` console/page/request errors) |
| **Live Staging 1h Soak** | 60 samples over `23:52:52Z`–`00:54:27Z` | **`60/60` passed**, `0` errors, `0` restarts |

## 2. Skipped / Unverified
- Live Twelve Data Forex/metals ingestion (`4` skipped tests; Checkpoint D closed).
- 6-hour staging soak (not extended due to host swap/CPU pressure; Checkpoint B closed).
- Staging `CRYPTO_SYMBOLS` expansion from 4 to 19 symbols in `.env.staging` (`.env.staging` preserved untouched).
