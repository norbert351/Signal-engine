# 01 — VPS Resource and Stability Investigation (Phase B)

**Date (UTC):** `2026-11-27T23:37Z`  
**Host:** 4 vCPU cores, `7.8 GiB` RAM, `4.0 GiB` Swap, `96 GiB` Disk

---

## 1. Live Host Metrics

| Metric | Measured Value | Status | Classification |
|---|---|---|---|
| **RAM** | `7.8 GiB` total, `4.9 GiB` used, `1.6 GiB` free, `2.8 GiB` available | Healthy | Informational |
| **Swap** | `4.0 GiB` total, `4.0 GiB` used, **`9 MiB` free** | **Critical** | **Requires owner authorization (Checkpoint B/C)** |
| **Memory PSI** | `some avg10=0.00 avg60=0.00 avg300=0.00`, `full avg10=0.00` | No active thrashing | Informational |
| **CPU PSI** | `some avg10=47.13 avg60=43.47 avg300=49.05`, `full avg10=0.00` | **Elevated contention** | Advisory |
| **Load Average** | `3.01, 6.37, 7.62` (4 cores) | Elevated | Advisory |
| **Disk & Inodes** | `76 GiB / 96 GiB` (`79%` used, `21 GiB` free); Inodes `14%` (`1.78M / 12.98M`) | Healthy | Informational |
| **Signal Engine Restarts / OOM** | `restarts=0`, `oom=false` across all 20 containers | Healthy | Informational |
| **Staging Redis / PG** | Redis `5.12 MiB / 256 MiB`; PG `12` connections (`1 active, 6 idle, 5 bg`) | Healthy | Informational |

---

## 2. Memory Attribution (`docker stats` & `ps aux`)

- **Signal Engine Staging (10 containers):** `~445 MiB` total (`postgres` 132 MiB, `worker-ingestion` 67 MiB, `api` 46 MiB, `worker-monitor` 42 MiB, `worker-backtests` 35 MiB, `worker-scanner` 34 MiB, `worker-paper` 34 MiB, `worker-notifications` 32 MiB, `research` 14 MiB, `redis` 10 MiB).
- **Signal Engine Production (10 containers):** `~487 MiB` total (`postgres` 165 MiB, `api` 77 MiB, `worker-ingestion` 46 MiB, `worker-monitor` 38 MiB, `worker-backtests` 35 MiB, `worker-notifications` 31 MiB, `worker-paper` 29 MiB, `worker-scanner` 28 MiB, `research` 21 MiB, `redis` 6 MiB).
- **Combined Signal Engine Footprint:** **~932 MiB** (~12% of 7.8 GiB RAM).
- **Primary Host Memory/Swap Consumers (Unrelated Services):** `next-server (v15.5.21)` (719 MiB RSS), `agy` sessions (417 + 242 MiB), `dockerd` (390 MiB), `alveron-n8n` (338 MiB), `supabase_analytics_api` / Logflare (239 MiB), `supabase_db_api` (201 MiB), `supabase_studio_api` (186 MiB), `next-server (v16.3.6)` (170 MiB), `supabase_pg_meta_api` (106 MiB), plus accumulated defunct `[node] <defunct>` zombie processes under PID 1 / containerd.

---

## 3. Findings & Recommendations

1. **Swap Exhaustion (`9 MiB` free) [Requires Owner Authorization]:** Signal Engine itself is not leaking memory (`0` OOMs, `0` restarts, `~932 MiB` total), but historical swap usage from unrelated host workloads leaves `< 128 MiB` free swap, blocking `EXP-08` cron.
2. **CPU Contention (`CPU PSI some avg10=47.13%`) [Advisory]:** Avoid running concurrent heavy backtests or multi-container builds without sequential pacing.
3. **Host Zombie Processes [Informational]:** Defunct `[node] <defunct>` processes consume 0 RAM/CPU but indicate parent reaper lag in non-Signal-Engine processes (`Signal Engine` containers use `init: true`).
