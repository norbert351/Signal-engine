# 06 — EXP-08 Resource Policy Independent Review

**Target:** `packages/core/src/resource-policy.ts` (`evaluateResourcePreflight`)  
**Tests:** `packages/core/src/resource-policy.spec.ts` (`6/6` passing)  
**Date:** 2026-11-22

---

## 1. Policy Design Review

- **Required Metrics (Fail-Closed):** `availMemMb`, `diskFreeGb`, and `loadPerCpu` must be finite non-negative numbers (`CRITICAL_ABORT` if missing, `null`, `NaN`, `Infinity`, or `< 0`).
- **Optional Metric Validation (Fail-Closed):** If provided, `psiSomeAvg10`, `swapInPagesPerSec`, and `swapOutPagesPerSec` must also be finite non-negative numbers (`CRITICAL_ABORT` otherwise).
- **Thresholds:**
  - `availMemMb`: `< 256` -> `CRITICAL_ABORT`; `< 512` -> `DEFER`; `< 768` -> warning.
  - `diskFreeGb`: `< 1.0` -> `CRITICAL_ABORT`; `< 2.0` -> `DEFER`.
  - `loadPerCpu`: `>= 3.0` -> `CRITICAL_ABORT`; `>= 2.0` -> `DEFER`.
  - `psiSomeAvg10`: `>= 25` -> `CRITICAL_ABORT`; `>= 10` -> `DEFER`; `>= 2` -> warning.
  - `swapInPagesPerSec` / `swapOutPagesPerSec`: `>= 500` -> `DEFER`.
  - `containerOomCount > 0` or `criticalContainersHealthy === false` -> `CRITICAL_ABORT`.
  - `activeHeavyJobs >= maxHeavyJobs` (default `1`) -> `DEFER`.
  - `freeSwapMb < 128`: Advisory warning `low_free_swap_advisory_mb:<n>` only; does not block execution when RAM, PSI, swap I/O, CPU, and disk are healthy.

## 2. Independent Scenario Verification (`6/6` Vitest + Live Host Check)

1. Normal healthy resources (`freeSwapMb: 2048`): `EXECUTE`, `safeToExecute: true`, `warnings: []`.
2. High available RAM (`3200 MB`), nearly full swap (`12 MB` free), zero PSI: `EXECUTE`, `safeToExecute: true`, `warnings: ["low_free_swap_advisory_mb:12"]`.
3. Low available RAM (`400 MB`) + nearly full swap (`8 MB` free): `DEFER`.
4. Elevated/critical memory PSI (`15` -> `DEFER`, `25` -> `CRITICAL_ABORT`).
5. Active swap-in (`600/s`) / swap-out (`500/s`): `DEFER`.
6. OOM events (`1`), unhealthy containers (`false`), critical disk (`0.5 GB`), critical RAM (`180 MB`): `CRITICAL_ABORT`.
7. High CPU load (`2.2` -> `DEFER`, `3.0` -> `CRITICAL_ABORT`), low disk (`1.5 GB` -> `DEFER`), heavy job concurrency (`1` -> `DEFER`).
8. Missing/invalid metrics (`undefined`, `null`, `-10`, `NaN`, `Infinity`): `CRITICAL_ABORT` (fail-closed).
9. **Live Host Check (2026-11-22):** `availMemMb: 3197`, `freeSwapMb: 0` -> `EXECUTE`, `safeToExecute: true`, `warnings: ["low_free_swap_advisory_mb:0"]`.
