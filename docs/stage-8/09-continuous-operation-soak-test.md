# 09 — Controlled Soak Test (Phase J — Live Staging 1-Hour Soak)

**Date (UTC):** `2026-11-28T00:54Z`  
**Status:** **1-Hour Live Staging Soak PASSED (`60/60` samples, `0` errors, `0` restarts); Not Extended to 6h Due to Host Swap/CPU Pressure**

---

## 1. Soak Execution Summary
- **Window:** `2026-11-27T23:52:52Z` to `2026-11-28T00:54:27Z` (~61.5 minutes, 60 samples at 60s intervals)
- **Target:** Live staging `http://127.0.0.1:4401` (`/api/v1/health`, `/api/v1/dashboard/market-health`, `/api/v1/dashboard/overview`) + all 10 `signal-engine-staging-*` containers.
- **Outcome:** **`SOAK_COMPLETE samples=60 errors=0 restarts=0`**
- **Observed Host Bounds During Soak:**
  - `avail_mem_mb`: `2,745` – `3,038 MiB`
  - `free_swap_mb`: `10` – `49 MiB`
  - `max_load1`: `7.65` (4 cores)
- **Post-Soak State:** All 10 staging containers `healthy`, `uptimeSeconds: 3913`, all 6 `worker:*` and `provider:binance_usdm` heartbeats fresh (`00:54:00Z`–`00:54:46Z`).
- **6-Hour Extension Decision:** **Not extended** because host swap (`10–49 MiB` free) and load (`max_load1=7.65`) remain constrained under Checkpoint B.
