# 01 — Host CPU and Resource-Pressure Investigation

**Date (UTC):** `2026-11-28T05:54Z`  
**Host Hardware:** 4 vCPU cores (`nproc=4`), `7,941 MiB` RAM, `4,095 MiB` Swap, `96 GiB` root disk (`77 GiB` / `81%` used, `19 GiB` free).

---

## 1. Live Host Metrics

| Metric | Observed Value | Interpretation |
|---|---|---|
| **RAM** | `7,941 MiB` total, `4,928 MiB` used, `1,541 MiB` free, `3,012–3,132 MiB` available | Healthy headroom |
| **Swap** | `4,095 MiB` total, `3,938 MiB` used, `157 MiB` free | Historical swap allocation |
| **Swap I/O (`vmstat 1 3`)** | `si=0, so=0` in steady-state intervals (summary `si=3, so=5`) | **No active swap thrashing** |
| **Memory PSI** | `some avg10=0.00 avg60=0.00 avg300=0.00`, `full avg10=0.00` | **Zero active memory pressure** |
| **IO PSI** | `some avg10=0.06 avg60=0.44 avg300=1.04`, `full avg10=0.01` | Low I/O contention |
| **CPU PSI** | `some avg10=27.17–62.74% avg60=33.83–50.55% avg300=42.17–46.49%`, `full avg10=0.00` | **Active CPU scheduling contention** |
| **Load Average** | `2.97, 3.69, 3.55` (4 cores) | Near/at 4-core saturation |

---

## 2. Ranked Resource Contributors (Grouped)

1. **Docker / Container Runtime (Confirmed Primary Baseline Contributor)**
   - `dockerd` (PID `863`): `5.2%` CPU, `517 MiB` RSS, `2d 03h 49m` cumulative CPU time (`40d` uptime).
   - `containerd` (PID `2053544`): `5.8%` CPU, `128 MiB` RSS, `19h 41m` cumulative CPU time (`14d` uptime), plus 30+ `containerd-shim-runc-v2` processes (`0.3–0.6%` CPU each).
   - *Evidence:* Managing ~38 containers creates continuous cgroup/healthcheck/log-forwarding overhead.
2. **Supabase Stack (`supabase_*`, Unrelated Host Services — Confirmed High Cumulative Contributor)**
   - `supabase_analytics_api` / Logflare `beam.smp` (PID `1125184`): `6.5%` CPU, `208 MiB` RSS (`217.3 MiB` container), `2d 03h 07m` cumulative CPU time (`32d` uptime).
   - `supabase_studio_api` `node` (PID `1125571`): `2.3%` CPU, `80 MiB` RSS (`188.9 MiB` container), `18h 28m` cumulative CPU time.
   - `supabase_realtime_api` `beam.smp` (PID `1124975`): `1.4%` CPU, `43 MiB` RSS, `11h 30m` cumulative CPU time.
   - Plus `supabase_db_api` (`197.8 MiB`), `supabase_pg_meta_api` (`94.8 MiB`), `postgrest` (`27.6 MiB`), `vector` (`20.0 MiB`).
3. **Signal Engine Staging (10 containers — Confirmed Periodic 1-Minute Burst Contributor)**
   - Combined footprint: `~539 MiB` RAM (`restarts=0`, `oom=false`).
   - At 1-minute BullMQ tick boundaries (`:00`–`:06`), `worker-backtests` (`51.05%`), `worker-ingestion` (`44.17%`), `worker-paper` (`25.88%`), `worker-notifications` (`25.68%`), and `worker-scanner` (`20.17%`) transiently burst across the 4 cores before returning to `<1%` idle; `staging-redis` uses `1.11%` CPU (`6.8 MiB`) and `staging-postgres` uses `2.14%` CPU (`141.1 MiB`).
4. **Signal Engine Production (10 containers — Low-to-Moderate Steady-State Contributor)**
   - Combined footprint: `~436 MiB` RAM (`restarts=0`, `oom=false`).
   - `signal-engine-worker-*` (`2.4%` + `1.2%` CPU, `9h 22m` + `4h 54m` cum.), `signal-engine-redis-1` (`1.9–5.86%` CPU, `8h 00m` cum.), `signal-engine-api-1` (`0–21.27%` transient burst, `63 MiB`).
5. **n8n & Alveron Automation / Web Services (Unrelated Host Services — Moderate Contributor)**
   - `alveron-n8n` (PID `610578`): `1.3%` CPU, `267 MiB` RSS (`331.4 MiB` container), `8h 51m` cumulative CPU time; `alveron-n8n-postgres` (`8.79%` burst, `57.5 MiB`).
   - Alveron PM2 (`next-server` PID `2053997`: `1.4%` CPU, `654 MiB` RSS; `node` PID `2053986`: `1.1%` CPU, `108 MiB` RSS; `minio` PID `2053981`: `0.5%` CPU, `94 MiB` RSS).
6. **Interactive CLI (`agy`, PID `1633318`)**: `6.6%` CPU, `331 MiB` RSS during active investigation turns.
7. **Hermes / Chrome / Xvfb / Browser Automation:** `0` running processes at steady state.
8. **EXP-08 / EXP-09 Research Processes:** `0` running processes at steady state (cron runs briefly for ~10–25s at `:02` hourly / 4-hourly).

---

## 3. Root Cause Conclusion

Host CPU PSI (`27.17–62.74%`) is **not** caused by memory thrashing (`memory PSI = 0.00`, `si=0, so=0`) or a single runaway process. It is caused by **multi-service CPU scheduling contention on 4 vCPUs**: continuous baseline load from Docker/containerd and Supabase (`Logflare`/`Studio`/`Realtime`), combined with synchronized 1-minute BullMQ worker bursts across 20 Signal Engine containers (10 production + 10 staging) and Alveron/n8n workloads.
