# Phase 8: Dashboard, Monitoring & Operational Improvements

**Dashboard Endpoint:** `@Get("signal-quality/summary")` in [dashboard.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/dashboard.controller.ts)  
**OPS Monitoring:** [monitoring.ts](file:///home/deploy/Signal-engine/apps/worker/src/monitoring.ts)

## Summary
- **Dashboard Separation:** Exposes `intradayCandidates` and `swingCandidates` separately from `research/signal_quality/validation_results.json`, explicitly enumerates `lifecycleTiers` (`RESEARCH_CANDIDATE`, `DISABLED`, `SHADOW`, `EXPERIMENTAL`, `QUALIFIED`), enforces `calibrationPolicy` (`INSUFFICIENT CALIBRATION EVIDENCE unless OOS n >= 30`), and separates `EXP-08`, `EXP-09`, and `EXP-10` (`OWNER_APPROVED`, NOT RUNNING).
- **VPS & Resource Discipline:** Detached sequential runner (`run_signal_quality_research.py`) uses `flock` single-job locking, `nice -n 10 ionice -c2 -n7`, and `check_preflight()` (`MemAvailable >= 1024 MB`, `mem_psi <= 10`, `cpu_psi <= 85`), never relying on free swap alone.
- **Telegram:** Production and staging bots remain silent (`0` messages sent during programme).
