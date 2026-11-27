# 09 — Controlled Soak Test (Phase J)

**Date (UTC):** `2026-11-27T23:39Z`  
**Status:** **Bounded Isolated Soak Probe Passed; Extended 1h/6h/24h Staging Soak Blocked on Checkpoints A & B**

---

## 1. Resource Abort Thresholds & Constraints
- Host swap is at `9 MiB` free (`4.0 GiB` total) and CPU PSI is `some avg10=47.13%`.
- Per safety policy, a multi-hour full-worker staging soak was **not** launched while live staging containers are frozen (Checkpoint A) and host swap is exhausted (Checkpoint B).

## 2. Isolated Ephemeral API + DB Soak Probe
- **Target:** Isolated ephemeral `node apps/api/dist/main.js` on `127.0.0.1:14402` + `se-pg-test` (`15532`).
- **Workload:** 15 iterations x 5 authenticated endpoints (`/api/v1/health`, `/api/v1/dashboard/overview`, `/api/v1/dashboard/market-health`, `/api/v1/dashboard/live-markets`, `/api/v1/dashboard/signals`) = **75 requests**.
- **Result:** `SOAK_PROBE reqs=75 errors=0 api_rss_kb=125432` (~122.5 MiB RSS, 0 HTTP errors, 0 container restarts).
- **Existing Staging Containers:** Up 8–10 days (`restarts=0`, `oom=false`), demonstrating long-running stability at ~445 MiB total RAM.
