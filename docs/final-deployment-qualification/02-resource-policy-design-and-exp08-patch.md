# 02 — Resource Policy Design and Inactive EXP-08 Patch

## 1. Root Cause & Swap Analysis
Co-located host services (`supabase_*`, `next-server`, `alveron-*`, dual Signal Engine stacks) paged out `4.0 GiB` of idle anonymous memory over 3 weeks of uptime, leaving `< 128 MiB` free swap despite `3.2 GiB` available RAM and `0.00` PSI contention. Using `free_swap_mb >= 128` as the sole preflight gate caused `EXP-08` to skip at `21:02Z` (`109 MB`) and `22:02Z` (`12 MB`).

## 2. Multi-Signal Resource Policy (`packages/core/src/resource-policy.ts`, `91bda56`)
Implemented `evaluateResourcePreflight(snapshot)` checking:
- `availMemMb` (required `>= 0`: `< 256` -> `CRITICAL_ABORT`, `< 512` -> `DEFER`, `512..768` -> warning)
- `psiSomeAvg10` (`>= 25` -> `CRITICAL_ABORT`, `>= 10` -> `DEFER`)
- `swapInPagesPerSec` / `swapOutPagesPerSec` (`>= 500` -> `DEFER`)
- `containerOomCount` (`> 0` -> `CRITICAL_ABORT`)
- `loadPerCpu` (`>= 3.0` -> `CRITICAL_ABORT`, `>= 2.0` -> `DEFER`)
- `diskFreeGb` (`< 1.0` -> `CRITICAL_ABORT`, `< 2.0` -> `DEFER`)
- `criticalContainersHealthy` (`false` -> `CRITICAL_ABORT`)
- `activeHeavyJobs >= maxHeavyJobs` (`DEFER`)
- `freeSwapMb < 128` -> advisory warning only (`low_free_swap_advisory_mb`), never blocking when RAM/PSI/swap-IO are healthy. Missing or invalid metrics fail closed (`CRITICAL_ABORT`).

## 3. Before-and-After Decision Matrix (Live VPS: `availMem=3200MB, freeSwap=0MB, psi=0.00`)
| Scenario | Old (`free_swap >= 128`) | New (`evaluateResourcePreflight`) |
|---|---|---|
| Live VPS (`3.2 GiB` avail RAM, `0` PSI, `0` free swap) | **SKIP** | **EXECUTE** (`low_free_swap_advisory_mb:0`) |
| Low RAM (`400 MB`) + low free swap | SKIP | **DEFER** (`low_avail_mem_mb:400`) |
| High PSI (`15`) or swap thrashing (`si=600`) | Allow if swap free | **DEFER** |
| Missing/invalid metrics (`availMemMb: undefined`) | Silent `0` / SKIP | **CRITICAL_ABORT** (fail closed) |

## 4. Proposed EXP-08 Replacement Patch (INACTIVE)
Exact diff saved at [exp08-preflight.patch](file:///home/deploy/Signal-engine/docs/final-deployment-qualification/exp08-preflight.patch). **This patch is NOT activated** (`scripts/run_forward_shadow_cron.sh` remains untouched pending separate owner authorization). Rollback if ever applied: `git checkout -- scripts/run_forward_shadow_cron.sh`.
