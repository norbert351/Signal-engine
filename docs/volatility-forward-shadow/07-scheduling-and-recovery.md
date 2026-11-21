# 07 — Continuous Research Scheduling and Recovery

**Runner:** [run_forward_shadow_cycle.mjs](file:///home/deploy/Signal-engine/scripts/run_forward_shadow_cycle.mjs)  
**Detached Runner Infrastructure:** [job_runner.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/job_runner.py)

---

## 1. Operational & Recovery Controls
- **No Auto-Start:** On first invocation, initializes `EXP-08-FORWARD-SHADOW-V1` in `READY` state and exits cleanly without collecting forward data until an explicit operator action transitions it to `RUNNING`.
- **Concurrency & Duplicate Protection:** Lock file (`/tmp/exp08-forward-shadow-v1.lock`) + DB `signal_key` unique constraint (`onConflictDoNothing`) + `lastProcessedCloseMs` checkpoint.
- **Resource Controls:** Sequential per-symbol fetch/evaluation (`4` CPUs, `7.8 GiB` RAM); `job_runner.py` enforces `min_free_swap_mb = 128.0` and `min_available_mem_mb = 768.0`.
- **Pause/Resume & Failure Handling:** Pausing stops new signal generation while preserving checkpoints and open outcomes; config hash mismatch transitions to `DEGRADED` with an audit log entry.
