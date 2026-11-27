# 09 — Read-Only Host Resource Investigation

**Date (UTC):** `2026-11-27T18:00Z`  
**Branch:** `ops/final-deployment-signoff`

---

## 1. Host Memory, Swap & Pressure Snapshot

- **RAM (`free -m`):** `7,941 MB` total, `5,341 MB` used, `417 MB` free, `3,076 MB` buff/cache, `2,599 MB` available.
- **Swap (`free -m`):** `4,095 MB` total, `3,748 MB` used, `347 MB` free (recovered from `796 KB` free in prior run, but still ~91.5% allocated).
- **Memory Pressure (`/proc/pressure/memory`):** `some avg10=0.00 avg60=0.00 avg300=0.00`, `full avg10=0.00 avg60=0.00 avg300=0.00` (no active thrashing).
- **Swap I/O (`vmstat 1 3`):** `si=3, 0, 0`, `so=5, 0, 0` (minimal active paging during observation).
- **Disk (`df -h`):** `/dev/sda1` `96G` total, `76G` used, `21G` available (`79%`).

---

## 2. Container & Process Memory Attribution

- **Signal Engine Containers (`docker stats --no-stream`):**
  - Staging stack (`10` containers): ~`480 MiB` total combined (`postgres` 133.1 MiB, `api` 63.01 MiB, `worker-paper` 62.29 MiB, `worker-ingestion` 46.23 MiB, `worker-monitor` 44.43 MiB, `worker-backtests` 37.59 MiB, `worker-scanner` 36.15 MiB, `worker-notifications` 31.3 MiB, `research` 15.91 MiB, `redis` 9.87 MiB).
  - Production stack (`10` containers): ~`419 MiB` total combined (`postgres` 151.2 MiB, `api` 65.62 MiB, others 5.7–42 MiB).
  - `se-pg-test`: `35.07 MiB`.
- **Co-Located Workloads & Top Swap Consumers (`/proc/*/status` `VmSwap`):**
  - `next-server` (PID 3799401): `789.7 MB` swap
  - `node` (PID 3717365): `631.7 MB` swap
  - `beam.smp` (Supabase logflare, PID 1125184): `299.8 MB` swap
  - `next-server` (PID 2053997): `291.4 MB` swap (+ `814 MB` RSS)
  - Additional `next-server` / `node` / `supabase_*` / `alveron-*` processes account for the majority of remaining swap.
- **Research Processes:** Only the two persistent `uvicorn signal_engine_research.api:app` servers (prod & staging) are running; no heavy batch backtest jobs are active.
- **Zombie Processes:** Multiple accumulated `[node] <defunct>` zombie processes (`ps aux` state `Z`) remain on the host from prior runs.

---

## 3. Safe Recommendations (No Disruptive Actions Taken)

1. **No Signal Engine container changes needed** — both Signal Engine stacks are well within their `128m–512m` memory limits (~`900 MiB` combined).
2. **Avoid running concurrent heavy backtests or Playwright suites** while swap remains >90% utilized.
3. **Owner-Gated Host Cleanup:** Review co-located `next-server` / `supabase_analytics_api` (`270 MiB` RSS) / `alveron-n8n` (`343 MiB` RSS) memory budgets and reap parent processes of defunct `[node]` zombies during a scheduled maintenance window.
4. **EXP-08 Preflight:** Remains blocked by `OWNER_AUTHORIZED=yes` restriction; do not activate `scripts/activate-exp08-preflight.sh` without explicit owner sign-off.
