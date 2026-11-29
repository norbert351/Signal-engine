# 05 — Host CPU Contention & Market-Health Latency Investigation

**Date (UTC):** `2026-11-29T21:04Z`  
**Host:** 4 vCPU cores, `7,941 MiB` RAM (`3,484 MiB` available), `4,095 MiB` Swap (`memory PSI = 0.00%`).

---

## 1. Measured Contention & Per-Container Breakdown

| Contributor | Measured CPU % | Root Cause |
|---|---|---|
| `signal-engine-staging-worker-monitor` | `61.36%` (burst every 60s) | Scans ~1M `market_candles` rows for `candleFreshness()` every `MONITOR_INTERVAL_MS=60000`. |
| `signal-engine-staging-worker-ingestion` | `31.79%–57.30%` (every 60s) | Fetches 19 symbols x 1m (+ higher TFs when due) and writes to Postgres. |
| `signal-engine-staging-postgres` | `9.43%–28.75%` | Serves `marketDataCoverageSummary()` (~3.3s uncached), `candleFreshness()`, and ingestion upserts. |
| `signal-engine-staging-redis` | `7.55%–11.38%` | BullMQ polling across 16 queues. |
| Unrelated Supabase (`realtime_api`, `storage_api`, `pg_meta_api`, `auth_api`, `vector_api`) | `~26%` combined | Co-located stack sharing the same 4 vCPUs (`supabase_analytics_api` & `supabase_studio_api` already stopped under A3). |
| Production Signal Engine (10 containers) | `~14%` combined | Co-located on the same 4 vCPUs. |

**Host CPU PSI:** `some avg10=65.50%`, `avg60=50.24%`, `avg300=42.67%`, `loadavg=6.24` (required `< 20%` for 6h/24h soaks).

---

## 2. Reversible Staging Optimization Implemented
1. **`/api/v1/dashboard/market-health` 15s TTL Cache ([dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts)):**
   - **Before:** Every `market-health` call scanned ~1M `market_candles` rows (`3.31s` steady-state, up to `9.16s` under CPU bursts).
   - **After:** Cached for `15s` in memory, cutting repeated poll latency to `< 10ms` and eliminating API-triggered Postgres CPU spikes during dashboard/soak polling.
2. **Notification Worker Restart Note:** `signal-engine-staging-worker-notifications` exited cleanly (`exit 0`) during the Phase 4 `SIGTERM` chaos test because `docker-compose.staging.yml` uses `restart: unless-stopped`; restarted manually (`docker start`).

---

## 3. Expected Impact & Extended Soak Verdict
- **6h / 24h Soak Preflight:** **NOT READY** (`CPU PSI avg60 = 50.24% > 20%`). Even with `market-health` cached and `supabase_analytics_api` + `supabase_studio_api` stopped, ~35 containers on 4 vCPUs keep baseline `CPU PSI avg60` at `40–55%`.
- **Smallest Further Reversible Remediation (Requires Owner Authorization):** Lengthen `MONITOR_INTERVAL_MS` (`60000 -> 180000`) and `SCAN_INTERVAL_MS` (`120000 -> 300000`) in `.env.staging`, or move staging/research to a dedicated 4-vCPU host before running 6h/24h soaks.
