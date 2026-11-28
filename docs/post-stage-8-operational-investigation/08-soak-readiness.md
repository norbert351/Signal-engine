# 08 — Next-Soak Readiness Assessment

**Date (UTC):** `2026-11-28T05:56Z`  
**Note:** No new soak test was executed during this read-only investigation.

---

## 1. Baseline Evidence

- Prior 1-hour live staging soak (`2026-11-27T23:52:52Z`–`00:54:27Z`, 60 samples at 60s) passed `60/60` with `0` errors and `0` restarts at ~`1 req/min` across 3 read endpoints (`/health`, `/market-health`, `/overview`), while host `max_load1` reached `7.65` and free swap was `10–49 MiB`.
- Current staging uptime is ~6 hours (`uptimeSeconds: 21396`, `restarts=0`, `oom=false`), with host `MemAvailable: 3,012–3,132 MiB`, `SwapFree: 156–157 MiB` (`si=0, so=0`), `memory PSI = 0.00%`, and `CPU PSI some avg10=27.17–62.74%`.

---

## 2. Duration-by-Duration Verdicts

| Duration | Verdict | Safe Request Rate | Required Conditions & Monitoring | Stop Conditions |
|---|---|---|---|---|
| **1-Hour Soak** | **READY WITH LIMITATIONS** | `<= 3–60 req/min` (low-rate read probes, e.g., 1–3 endpoints/min; derived from prior `60/60` 1h soak without error) | Monitor `MemAvailable`, `CPU PSI`, `free -m`, container restarts every 60s. Unrelated background jobs do not need pausing for low-rate 1h probe. | `errors > 0`, any container restart/OOM, `MemAvailable < 1,500 MiB`, or `load1 > 8.0` sustained. |
| **6-Hour Soak** | **NOT READY** | Deferred (`<= 30 req/min` once CPU PSI < 20%) | Requires Checkpoint B host remediation (reducing unrelated `supabase`/`alveron` CPU contention or pausing non-essential background jobs with owner authorization). | Any container restart/OOM, `CPU PSI avg60 > 60%` sustained, `MemAvailable < 1,500 MiB`, or active swap thrashing (`si/so > 0` sustained). |
| **24-Hour Soak** | **NOT READY** | Deferred | Requires Checkpoint B host remediation + 6-hour soak pass + full 19-symbol staging ingestion stability verified first. | Same as 6-hour soak plus any BullMQ queue backlog (`wait > 10`) or DB latency `> 250ms`. |
