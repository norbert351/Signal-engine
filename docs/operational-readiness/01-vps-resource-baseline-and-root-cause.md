# 01 — VPS Resource Baseline and Root Cause

**Branch:** `ops/operational-readiness-deployment-preparation` (from `2dcac95`)  
**Host:** Linux VPS (4 CPUs, 7.8 GiB RAM, 4.0 GiB Swap, `/dev/sda1` 96G / 28G free)

## 1. Resource Baseline (Before & During Milestone)
- **Physical RAM (`free -h`)**: `7.8 GiB` total, `4.6 GiB`–`4.9 GiB` used, `2.8 GiB`–`3.2 GiB` available.
- **Swap (`free -h`)**: `4.0 GiB` total, `4.0 GiB` used, `952 KiB`–`13 MiB` free.
- **Swap Activity (`vmstat 1 3`)**: `si=0..3`, `so=0..6` (virtually zero active swap thrashing).
- **Kernel Memory Pressure (`/proc/pressure/memory`)**: `some avg10=0.00 avg60=0.00 avg300=0.00`, `full avg10=0.00 avg60=0.00 avg300=0.00`.
- **Container Restarts & OOMs (`docker inspect`)**: `restarts=0`, `oom=false` across all 21 Signal Engine (`signal-engine-*`, `signal-engine-staging-*`) and `se-pg-test` containers.
- **Top Host Consumers (`ps`, `docker stats`)**:
  - `next-server` processes (`528.9 MiB` RSS + `168.7 MiB` + `91.2 MiB` + `89.0 MiB`)
  - `dockerd` (`453.9 MiB` RSS)
  - 12 `supabase_*` containers (Up 3 weeks; e.g., `supabase_analytics_api` `212.8 MiB`, `supabase_db_api` `186.5 MiB`, `supabase_studio_api` `179.5 MiB`, `supabase_pg_meta_api` `101.3 MiB`)
  - 3 `alveron-*` containers (`alveron-n8n`, `alveron-library-postgres`, `alveron-n8n-postgres`)
  - Dual Signal Engine stacks: 10 `signal-engine-*` containers + 10 `signal-engine-staging-*` containers (each bounded to `128m`–`512m` in `docker-compose.yml`, using `18.9 MiB`–`108.9 MiB`).

## 2. Root Cause of `EXP-08` Scheduled Skips
- `scripts/run_forward_shadow_cron.sh` (`EXP-08`) checks `FREE_SWAP_MB >= 128` (`free -m | awk '/^Swap:/ {print $4}'`). Because idle anonymous pages from long-running multi-stack services (`supabase_*`, `next-server`, `alveron-*`, dual Signal Engine stacks) accumulated in swap over 3 weeks (`4.0 GiB` used, `13 MiB` free), `EXP-08` skipped at `21:02Z` (`free_swap_mb=109`) and `22:02Z` (`free_swap_mb=12`) **despite `3.2 GiB` available RAM and `0.00` PSI memory pressure**.
- By contrast, `scripts/run_exp09_forward_shadow_cron.sh` (`EXP-09`) checks `AVAIL_MEM_MB >= 512`, which is satisfied (`2.8–3.2 GiB` available).
