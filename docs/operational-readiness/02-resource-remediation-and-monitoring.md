# 02 — Resource Remediation and Monitoring

## 1. Existing Controls Verified
- [docker-compose.yml](file:///home/deploy/Signal-engine/docker-compose.yml): Enforces `PG_POOL_MAX=4`, `PG_STATEMENT_TIMEOUT_MS=60000`, `mem_limit` on all containers (`postgres: 384m`, `redis: 384m` with `--maxmemory 256mb --maxmemory-policy noeviction`, `research: 512m`, `api: 256m`, workers `128m`–`256m`), log rotation (`10m` × `3`), `init: true`, and `stop_grace_period: 30s`.
- [job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py): Enforces `ResourceLimits` (`min_available_mem_mb=768`, `min_free_swap_mb=128`, `min_free_disk_gb=2.0`, `max_concurrent_heavy_jobs=1`), `fcntl` exclusive locking, `DuplicateExperimentError`, `ConfigMismatchError`, and `ResourcePressureError`.

## 2. Implemented Resource Observability (`b1fc4cb`)
- Added `GET /api/v1/system/resources` in [system.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/system.controller.ts) reporting:
  - `pressureState`: `HEALTHY` | `SWAP_CONSTRAINED` (`freeSwapMb < 128`) | `MEMORY_PRESSURE` (`availMemMb < 512`)
  - Host `/proc/meminfo` (`memTotalMb`, `availMemMb`, `swapTotalMb`, `freeSwapMb`), `/proc/pressure/memory` (`psiSomeAvg10`), `loadAvg`, and disk (`diskFreeGb`, `diskTotalGb`)
  - API process `rssMb`, `heapUsedMb`, `heapTotalMb`, `uptimeSeconds`
- Integrated `/system/resources` into the Overview card in [dashboard.ui.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.ui.ts) and verified in [platform-acceptance.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/platform-acceptance.spec.ts) and the isolated candidate container (`HTTP 200` in `7.4 ms`).

## 3. Swap Headroom Constraint
Per non-interference rules, unrelated host services (`supabase_*`, `next-server`, `alveron-*`) and `EXP-08`'s cron wrapper (`scripts/run_forward_shadow_cron.sh`) were not modified. Owner authorization is recommended either to reclaim host swap (`swapoff -a && swapon -a` during maintenance) or to align `EXP-08`'s preflight check with `AVAIL_MEM_MB >= 512` (matching `EXP-09`).
