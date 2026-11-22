# 04 — Remaining Work and Owner Decisions

**Date (UTC):** `2026-11-22T03:21Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Items Requiring Explicit Owner Authorization

1. **Activate `EXP-08` Resource Preflight Patch (`CRITICAL` operational stall)**
   - **Issue:** `EXP-08-FORWARD-SHADOW-V1` has skipped 7 consecutive hourly cycles (`2026-11-21T21:02Z`–`2026-11-22T03:02Z`) because `free_swap_mb` (`0–109 MB`) fails the legacy `< 128 MB` swap gate while `availMemMb` is `~3.0–3.2 GiB`.
   - **Prepared Command (DO NOT run without owner sign-off):**
     ```sh
     OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh
     ```
2. **Staging Forex / Metals Ingestion (`TWELVE_DATA_API_KEY` Container Refresh)**
   - **Issue:** `signal-engine-staging-worker-ingestion` has `TWELVE_DATA_API_KEY=""` and `FOREX_SYMBOLS=EUR_USD,GBP_USD` in its running container environment, resulting in `0` Forex/metals candles in staging. Recreating the staging ingestion container with the updated `.env` will initiate live Twelve Data API calls (subject to the 8 req/min and 640/day budget).
3. **Production Deployment & Merge to `main`**
   - Production containers (`signal-engine-api-1`, etc.) remain on `Node v22.23.5` and pre-signoff images pending owner deployment approval.
4. **Strategy Activation / Approval**
   - All `6` strategies remain `enabled=false, approved=false` (`0` qualified strategies).

---

## 2. Remaining Technical Limitations (Non-Blocking)

- **Intelligence Worker Role Wiring:** `apps/worker/src/intelligence-worker.ts` defines BullMQ workers for `ALL_INTELLIGENCE_QUEUES`, but `apps/worker/src/main.ts` does not yet register an `intelligence` role.
- **Host CLI Node Version:** Host `/usr/bin/node` is `v22.23.2` while containers and `package.json` `engines` target Node `24.x` (`v24.22.3` verified inside staging/candidate containers).
- **`ai_providers` DB Table `health_status`:** Seeded rows in `ai_providers` still show `awaiting_credentials` even when `DEEPSEEK_API_KEY` is configured at runtime.
- **Turbo Env Passthrough:** `pnpm test` via Turbo does not pass `TEST_DATABASE_URL` into `@signal-engine/database` unless `TEST_DATABASE_URL` is added to `turbo.json` `passThroughEnv` or `@signal-engine/database` is invoked directly with `pnpm --filter @signal-engine/database test`.
